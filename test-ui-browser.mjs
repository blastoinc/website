// Optional Playwright checks. Fulfill requests from the local build only.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { localizedPage } from "./i18n/site.mjs";
import { root } from "./paths.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const origin = "https://blasto.dev";
const assets = join(root, "public");
const read = path => readFileSync(join(assets, path), "utf8");
const policy = read("_headers").match(/Content-Security-Policy: (.+)/)[1];
const pages = readdirSync(assets, { recursive: true }).filter(file => file.endsWith(".html"));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ colorScheme: "dark", reducedMotion: "reduce", serviceWorkers: "block" });
  const errors = [];
  context.on("weberror", event => errors.push(event.error().message));
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith("/api/")) return route.abort();
    const spanish = url.pathname.startsWith("/es/");
    const path = spanish ? url.pathname.slice(3) : url.pathname;
    const file = path.slice(1) + (path.endsWith("/") ? "index.html" : "");
    if (!pages.includes(file)) return route.fulfill({ path: join(assets, file) });
    return route.fulfill({
      body: localizedPage(read(file), path, spanish ? "es" : "en"),
      contentType: "text/html", headers: { "Content-Security-Policy": policy },
    });
  });
  const page = await context.newPage();
  const theme = value => page.locator('[data-blasto-theme-value="' + value + '"]');
  const preference = () => page.locator("html").getAttribute("data-theme");
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  const resize = width => page.setViewportSize({ width, height: 800 });
  await page.goto(origin);
  assert.equal(await preference(), "system");
  assert.equal(await scheme(), "dark");
  await theme("light").click();
  assert.equal(await scheme(), "light");
  assert.equal(await page.evaluate(() => localStorage.getItem("blasto.theme_preference")), "light");
  const cookie = (await context.cookies("https://core.blasto.dev")).find(c => c.name === "blasto_theme_preference");
  assert.equal(cookie.domain, ".blasto.dev");
  assert.equal(cookie.value, "light");
  assert.ok(cookie.secure);

  // Simulate a cross-product change and check the preference before deferred scripts run.
  await context.addCookies([{ ...cookie, value: "dark" }]);
  await page.addInitScript(() => {
    document.addEventListener("readystatechange", () => {
      if (document.readyState === "interactive") window.earlyTheme = document.documentElement.dataset.theme;
    });
  });
  await page.reload();
  assert.equal(await page.evaluate(() => window.earlyTheme), "dark");
  assert.equal(await theme("dark").getAttribute("aria-pressed"), "true");
  await page.emulateMedia({ colorScheme: "light" });
  assert.equal(await scheme(), "dark");
  await theme("system").click();
  assert.equal(await scheme(), "light");
  await page.emulateMedia({ colorScheme: "dark" });
  assert.equal(await scheme(), "dark");

  await resize(320);
  const trigger = page.locator(".menu-trigger");
  const products = page.locator(".nav-products button");
  await trigger.click();
  await products.press("ArrowDown");
  assert.ok(await page.locator('#nav-products a[href="/blasto/guide/"]').isVisible());
  await page.keyboard.press("Escape");
  assert.equal(await products.getAttribute("aria-expanded"), "false");
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.ok(await trigger.evaluate(el => el === document.activeElement));
  await trigger.click();
  await theme("light").click();
  await resize(1280);
  await page.locator("header #site-menu").waitFor();
  assert.equal(await page.locator("#site-menu nav > *").count(), 5);
  assert.equal(await preference(), "light");
  await theme("system").click();

  // Submit twice while the first request is in flight. No real form data leaves the browser.
  await page.goto(origin + "/es/contact/");
  await resize(320);
  const form = page.locator("#waitlist form");
  const submit = form.locator("button");
  await form.locator("[name=name]").fill("Ana");
  await form.locator("[name=email]").fill("ana@example.test");
  await submit.click();
  assert.equal(await submit.getAttribute("data-state"), "error");
  assert.ok(await form.locator('[data-state="challenge"]').isVisible());
  await form.evaluate(element => {
    const token = document.createElement("input");
    token.name = "cf-turnstile-response";
    token.type = "hidden";
    token.value = "test-only";
    element.append(token);
  });
  let calls = 0;
  const hold = Promise.withResolvers();
  await page.route("**/api/v1/waitlist", async route => {
    calls++;
    assert.equal(route.request().postDataJSON().language, "es");
    await hold.promise;
    await route.fulfill({ json: { ok: true, data: { request: { status: "pending" } } } });
  });
  await submit.click();
  await form.evaluate(element => element.requestSubmit());
  assert.ok(await submit.isDisabled());
  assert.equal(await submit.getAttribute("aria-busy"), "true");
  hold.resolve();
  await form.locator('[role=status] [data-state="success"]').waitFor();
  assert.ok(await submit.isDisabled());
  assert.equal(calls, 1);

  for (const [lang, prefix, colorScheme] of [["en", "", "light"], ["es", "/es", "dark"]]) {
    await page.emulateMedia({ colorScheme });
    for (const file of pages) {
      const path = prefix + "/" + file.replace(/index\.html$/, "");
      await page.goto(origin + path);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await scheme(), colorScheme, path);
      for (const width of [320, 390, 768, 1080, 1201, 1440]) {
        await resize(width);
        await page.waitForFunction(() => document.querySelector(".menu-trigger").hidden === (innerWidth >= 1080));
        const problems = await page.evaluate(() => {
          const issues = BlastoUI.checkOverflow().map(el => el.outerHTML.slice(0, 100));
          if (document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth) issues.push("page");
          for (const item of document.querySelectorAll("header nav > a, .nav-products button")) {
            if (item.offsetHeight > 44 || item.scrollWidth > item.clientWidth) issues.push(item.textContent);
          }
          return issues;
        });
        assert.deepEqual(problems, [], path + " at " + width + "px: " + problems.join(", "));
      }
    }
    console.log(lang, pages.length, "pages checked at six widths.");
  }
  assert.deepEqual(errors, []);
  console.log("Checked theme persistence, responsive navigation, feedback and overflow.");
} finally {
  await browser.close();
}
