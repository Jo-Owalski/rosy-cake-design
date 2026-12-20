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

  // 0. Locale routing: unprefixed paths redirect to a language; French browsers get /fr
  await p.goto(base + "/menu");
  assert.match(p.url(), /\/en\/menu$/);
  const frCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "fr-CA" });
  const fp = await frCtx.newPage();
  fp.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await fp.goto(base + "/");
  assert.match(fp.url(), /\/fr$/);
  assert.equal(await fp.getAttribute("html", "lang"), "fr-CA");

  // 1. No horizontal overflow on key pages at 390px, in both languages
  for (const lang of ["en", "fr"])
    for (const path of ["", "/menu", "/menu/vanilla-celebration-cake", "/custom", "/policies"]) {
      await p.goto(`${base}/${lang}${path}`);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, `overflow on /${lang}${path}`);
    }

  // 1b. French menu content and the language switcher keep the page and query
  await fp.goto(base + "/fr/menu/vanilla-celebration-cake?size=var_vanilla_8");
  assert.equal((await fp.textContent("h1"))?.trim(), "Gâteau de fête à la vanille");
  await fp.locator('header a[hreflang="en"][data-current]:visible').first().click(); // client switcher (hydrated)
  await fp.waitForURL(/\/en\/menu\/vanilla-celebration-cake\?size=var_vanilla_8/);
  await fp.waitForFunction(() => document.querySelector("h1")?.textContent?.trim() === "Vanilla Celebration Cake", null, { timeout: 10000 });
  assert.equal(await fp.getAttribute("html", "lang"), "en-CA");
  await frCtx.close();

  // 2. Commerce flow: variant via URL -> add to cart -> checkout -> tracking -> mock card payment -> confirmed
  await p.goto(base + "/en/menu/vanilla-celebration-cake?size=var_vanilla_8");
  assert.equal(await p.getAttribute('[role=radio][aria-checked=true]', "aria-checked"), "true");
  await p.click("text=Add to cart");
  await p.waitForSelector("text=added to your cart");
  await p.goto(base + "/en/checkout");
  await p.fill("#requestedDate", nextOpenDay(9));
  await p.fill("#name", "E2E Tester");
  await p.fill("#email", "e2e@example.com");
  await p.fill("#phone", "403 555 0142"); // contact phone is required; WhatsApp = same by default
  await p.click("button[type=submit]");
  await p.waitForURL(/\/track\//);
  await p.click("text=Pay by card");
  await p.waitForURL(/checkout\/mock/);
  await p.click("text=Simulate successful payment");
  await p.waitForURL(/paid=1/);
  assert.equal((await p.textContent("h1"))?.trim(), "Confirmed");

  // 3. Custom request with description only (no photo)
  await p.goto(base + "/en/custom");
  await p.fill("#description", "Two tier ivory cake with sage leaves");
  await p.fill("#requestedDate", nextOpenDay(40));
  await p.fill("#name", "E2E Two");
  await p.fill("#phone", "403 262 1234");
  await p.click("button[type=submit]");
  await p.waitForURL(/sent=1/);

  // 4. Admin is protected, then reachable after login
  await p.goto(base + "/en/admin");
  assert.match(p.url(), /\/en\/auth\/login/);
  await p.fill("#password", password);
  await p.click("button[type=submit]");
  await p.waitForURL(base + "/en/admin");
  for (const path of ["/en/admin", "/en/admin/orders", "/en/admin/catalogue", "/en/admin/conversations", "/en/admin/settings", "/fr/admin", "/fr/admin/orders", "/fr/admin/settings"]) {
    await p.goto(base + path);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, `admin overflow on ${path}`);
  }
  await p.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/admin-390.png` : "/tmp/admin-390.png" });

  // 5. Desktop: storefront and admin render with sidebar, screenshots for review
  const desk = await browser.newContext({ viewport: { width: 1366, height: 900 }, storageState: await ctx.storageState() });
  const d = await desk.newPage();
  d.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const [path, name] of [["/en", "home"], ["/fr", "home-fr"], ["/en/menu", "menu"], ["/fr/menu", "menu-fr"], ["/en/admin", "admin"], ["/fr/admin", "admin-fr"], ["/en/admin/settings?tab=ai", "settings-ai"]]) {
    await d.goto(base + path);
    await d.screenshot({ path: `${process.env.SHOTS ?? "/tmp"}/${name}-1366.png` });
  }

  assert.deepEqual(errors, [], "browser console errors");
  console.log("e2e smoke: PASS");
} finally {
  await browser.close();
}
