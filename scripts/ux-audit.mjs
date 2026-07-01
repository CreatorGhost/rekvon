// Senior UX audit capture: pages × viewports screenshots + runtime probes.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk-audit";
mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:3000";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--mute-audio", "--use-angle=metal"],
});

const probes = {};

async function probe(page, name) {
  return page.evaluate(() => {
    const h1s = [...document.querySelectorAll("h1")].map((h) => h.innerText.replace(/\s+/g, " ").trim().slice(0, 50));
    const skip = [...document.querySelectorAll("a")].some((a) => /skip/i.test(a.innerText) && a.getAttribute("href")?.startsWith("#"));
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const navTargets = [...document.querySelectorAll("header a, header button")].map((el) => {
      const r = el.getBoundingClientRect();
      return { t: (el.innerText || el.getAttribute("aria-label") || "?").replace(/\s+/g, " ").trim().slice(0, 22), w: Math.round(r.width), h: Math.round(r.height) };
    }).filter((x) => x.w > 0);
    return { title: document.title, h1s, skip, overflowPx: overflow, navTargets };
  });
}

async function focusProbe(page) {
  const seq = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 26),
        outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0,
      };
    });
    if (f) seq.push(f);
  }
  return seq;
}

const shots = [
  // [name, url, viewport, scrollFraction, extra]
  ["home-mob-hero", "/", [375, 812], 0],
  ["home-mob-journey", "/", [375, 812], 0.1],
  ["home-mob-payoff", "/", [375, 812], 0.27],
  ["home-768-hero", "/", [768, 1024], 0],
  ["home-1024-pillars", "/", [1024, 768], 0.45],
  ["home-wide-hero", "/", [1920, 1080], 0],
  ["home-wide-payoff", "/", [1920, 1080], 0.27],
  ["about-desk", "/about", [1440, 900], 0],
  ["about-mob", "/about", [375, 812], 0],
  ["contact-desk", "/contact", [1440, 900], 0],
  ["contact-mob", "/contact", [375, 812], 0.25],
  ["creators-desk", "/services/creators", [1440, 900], 0],
  ["creators-mob", "/services/creators", [375, 812], 0.35],
  ["concepts-desk", "/concepts", [1440, 900], 0],
  ["rewriter-desk", "/rewriter", [1440, 900], 0],
  ["rewriter-mob", "/rewriter", [375, 812], 0],
];

for (const [name, url, [w, h], frac] of shots) {
  const page = await browser.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
  await page.goto(BASE + url, { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2200));
  if (frac > 0) {
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.evaluate((t) => window.scrollTo({ top: t, behavior: "instant" }), Math.round(H * frac));
    await new Promise((r) => setTimeout(r, 1700));
  }
  await page.screenshot({ path: `${OUT}/${name}.png` });
  if (!probes[url] && frac === 0) probes[url] = await probe(page, name);
  if (errs.length) (probes[url] ??= {}).errors = [...new Set(errs)].slice(0, 4);
  await page.close();
  console.log("shot:", name);
}

// keyboard focus walk: home + contact (desktop)
for (const url of ["/", "/contact"]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + url, { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1800));
  probes[url] = { ...(probes[url] || {}), focusWalk: await focusProbe(page) };
  await page.close();
}

// contact: submit empty form -> error state shot
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + "/contact", { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1500));
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button[type=submit]")][0];
    btn?.scrollIntoView({ block: "center" });
    btn?.click();
  });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/contact-errors.png` });
  await page.close();
  console.log("shot: contact-errors");
}

// reduced motion homepage
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: `${OUT}/home-reduced-motion.png` });
  const below = await page.evaluate(() => { window.scrollTo(0, 1000); return document.documentElement.scrollHeight; });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: `${OUT}/home-reduced-motion-strip.png` });
  console.log("shot: reduced-motion, scrollH:", below);
  await page.close();
}

console.log("\nPROBES:\n" + JSON.stringify(probes, null, 1));
await browser.close();
