import { describe, expect, it } from "vitest";
import { addSubscription, applyDeliveryResults, parseSubscription, removeSubscription } from "@/lib/notify/push";
import { freshStore, NOW } from "./helpers";

const key = "B" + "x".repeat(86);
const sub = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/abc${n}`, keys: { p256dh: key, auth: "authsecret123" } });

describe("owner notifications (Web Push)", () => {
  it("accepts only real push-service endpoints with well-formed keys", () => {
    expect(parseSubscription(sub(1)).endpoint).toContain("fcm.googleapis.com");
    expect(parseSubscription({ endpoint: "https://web.push.apple.com/QK1", keys: { p256dh: key, auth: "authsecret123" } }).endpoint).toContain("apple");
    expect(() => parseSubscription({ endpoint: "https://evil.test/push", keys: sub(1).keys })).toThrow(/not supported/);
    expect(() => parseSubscription({ endpoint: "http://fcm.googleapis.com/x", keys: sub(1).keys })).toThrow(/not supported/);
    expect(() => parseSubscription({ endpoint: sub(1).endpoint, keys: { p256dh: "<script>", auth: "x" } })).toThrow(/not supported/);
  });

  it("one row per device, at most 10 per admin, removable by its owner only", async () => {
    const store = freshStore();
    await store.tx((s) => { for (let i = 0; i < 10; i++) addSubscription(s, "owner@x", parseSubscription(sub(i)), "UA", NOW); });
    await store.tx((s) => addSubscription(s, "owner@x", parseSubscription(sub(3)), "UA", NOW)); // same device again: updated, not added
    await expect(store.tx((s) => addSubscription(s, "owner@x", parseSubscription(sub(99)), "UA", NOW))).rejects.toThrow(/10 devices/);
    await store.tx((s) => removeSubscription(s, "someone@else", sub(1).endpoint));
    await store.tx((s) => removeSubscription(s, "owner@x", sub(2).endpoint));
    store.read((s) => { expect(s.pushSubscriptions!.length).toBe(9); });
  });

  it("expired devices are dropped; others count failures and recover", async () => {
    const store = freshStore();
    await store.tx((s) => { for (let i = 0; i < 3; i++) addSubscription(s, "owner@x", parseSubscription(sub(i)), "UA", NOW); });
    const ids = store.read((s) => s.pushSubscriptions!.map((x) => x.id));
    await store.tx((s) => applyDeliveryResults(s, [{ id: ids[0], ok: true }, { id: ids[1], ok: false, gone: true }, { id: ids[2], ok: false }], NOW.toISOString()));
    store.read((s) => {
      expect(s.pushSubscriptions!.map((x) => x.id)).toEqual([ids[0], ids[2]]);
      expect(s.pushSubscriptions![1].failures).toBe(1);
      expect(s.pushSubscriptions![0].lastSuccessAt).toBe(NOW.toISOString());
    });
  });
});
