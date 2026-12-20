// Critical browser flow against a running server (mock mode).
// Usage: npm run build && npm start   (other terminal)   then:
//   CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe" BASE_URL=http://localhost:3000 npm run e2e
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const password = process.env.ADMIN_DEMO_PASSWORD ?? "demo-owner-pass";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = [];
const nextOpenDay = (days) => {
  const d = new Date(Date.now() + days * 864e5);
  while ([0, 1].includes(d.getDay())) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  // 1. No horizontal overflow on key pages at 390px
  for (const path of ["/", "/menu", "/menu/vanilla-celebration-cake", "/custom", "/policies"]) {
    await p.goto(base + path);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, `overflow on ${path}`);
  }

  // 2. Commerce flow: variant via URL -> add to cart -> checkout -> tracking -> mock card payment -> confirmed
  await p.goto(base + "/menu/vanilla-celebration-cake?size=var_vanilla_8");
  assert.equal(await p.getAttribute('[role=radio][aria-checked=true]', "aria-checked"), "true");
  await p.click("text=Add to cart");
  await p.waitForSelector("text=added to your cart");
  await p.goto(base + "/checkout");
  await p.fill("#requestedDate", nextOpenDay(9));
  await p.fill("#name", "E2E Tester");
  await p.fill("#email", "e2e@example.com");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/track\//);
  await p.click("text=Pay by card");
  await p.waitForURL(/checkout\/mock/);
  await p.click("text=Simulate successful payment");
  await p.waitForURL(/paid=1/);
  assert.equal((await p.textContent("h1"))?.trim(), "Confirmed");

  // 3. Custom request with description only (no photo)
  await p.goto(base + "/custom");
  await p.fill("#description", "Two tier ivory cake with sage leaves");
  await p.fill("#requestedDate", nextOpenDay(40));
  await p.fill("#name", "E2E Two");
  await p.fill("#phone", "403 262 1234");
  await p.click("button[type=submit]");
  await p.waitForURL(/sent=1/);

  // 4. Admin is protected, then reachable after login
  await p.goto(base + "/admin");
  assert.match(p.url(), /\/auth\/login/);
  await p.fill("#password", password);
  await p.click("button[type=submit]");
  await p.waitForURL(base + "/admin");
  for (const path of ["/admin", "/admin/orders", "/admin/catalogue", "/admin/conversations", "/admin/settings"]) {
    await p.goto(base + path);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, `admin overflow on ${path}`);
  }
  await p.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/admin-390.png` : "/tmp/admin-390.png" });

  // 5. Desktop: storefront and admin render with sidebar, screenshots for review
  const desk = await browser.newContext({ viewport: { width: 1366, height: 900 }, storageState: await ctx.storageState() });
  const d = await desk.newPage();
  d.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const [path, name] of [["/", "home"], ["/menu", "menu"], ["/admin", "admin"], ["/admin/settings?tab=ai", "settings-ai"]]) {
    await d.goto(base + path);
    await d.screenshot({ path: `${process.env.SHOTS ?? "/tmp"}/${name}-1366.png` });
  }

  assert.deepEqual(errors, [], "browser console errors");
  console.log("e2e smoke: PASS");
} finally {
  await browser.close();
}
