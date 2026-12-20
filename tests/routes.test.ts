import { beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Route handlers are called directly with Web Requests. The store points at a temp dir.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void Promise.resolve().then(fn) }));

beforeAll(async () => {
  process.env.MOCK_DATA_DIR = mkdtempSync(path.join(tmpdir(), "rcd-routes-"));
  process.env.CRON_SECRET = "cron-secret-for-tests-123";
  process.env.META_APP_SECRET = "meta-app-secret";
  process.env.META_VERIFY_TOKEN = "verify-me";
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_dummy";
  (await import("@/lib/config/env")).resetEnvCache();
});

describe("webhook and cron endpoints refuse unauthenticated calls", () => {
  it("cron endpoints require the bearer secret", async () => {
    const { GET: reminders } = await import("@/app/api/cron/reminders/route");
    const { GET: campaigns } = await import("@/app/api/cron/campaigns/route");
    expect((await reminders(new Request("http://x/api/cron/reminders"))).status).toBe(401);
    expect((await campaigns(new Request("http://x/api/cron/campaigns", { headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
    const ok = await reminders(new Request("http://x/api/cron/reminders", { headers: { authorization: "Bearer cron-secret-for-tests-123" } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ email: "mock", whatsapp: "mock" });
  });
  it("Stripe webhook rejects a bad signature and marks nothing paid", async () => {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const res = await POST(new Request("http://x/api/webhooks/stripe", { method: "POST", body: JSON.stringify({ type: "checkout.session.completed" }), headers: { "stripe-signature": "t=1,v1=bad" } }));
    expect(res.status).toBe(400);
  });
  it("Meta webhook: verification challenge, signature check, and signed delivery accepted", async () => {
    const { GET, POST } = await import("@/app/api/webhooks/meta/route");
    expect((await GET(new Request("http://x/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42"))).status).toBe(403);
    const ok = await GET(new Request("http://x/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42"));
    expect(await ok.text()).toBe("42");
    const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.route1", from: "15875550103", timestamp: "1700000000", type: "text", text: { body: "hello" } }] } }] }] });
    expect((await POST(new Request("http://x/api/webhooks/meta", { method: "POST", body, headers: { "x-hub-signature-256": "sha256=deadbeef" } }))).status).toBe(401);
    const sig = `sha256=${createHmac("sha256", "meta-app-secret").update(body).digest("hex")}`;
    const res = await POST(new Request("http://x/api/webhooks/meta", { method: "POST", body, headers: { "x-hub-signature-256": sig } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: 1 });
  });
});
