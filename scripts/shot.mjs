// Reusable screenshot helper — drives the locally-installed Chrome via
// puppeteer-core (no bundled browser, no MCP/extension bridge).
//
//   node scripts/shot.mjs --path=/ --out=hero --w=1440 --h=900 [--full] [--scroll=1800] [--reduced] [--wait=900]
//
// Captures into /tmp/rk/<out>.png. Bypasses the intro via ?skipIntro=1.

import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v === undefined ? true : v];
  })
);

const path = args.path || "/";
const out = args.out || "shot";
const w = Number(args.w || 1440);
const h = Number(args.h || 900);
const wait = Number(args.wait || 900);
const sep = path.includes("?") ? "&" : "?";
const url = `http://localhost:3000${path}${sep}skipIntro=1`;

mkdirSync("/tmp/rk", { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
if (args.reduced) {
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
}
await page.goto(url, { waitUntil: "load", timeout: 30000 });
await new Promise((r) => setTimeout(r, wait));

if (args.scroll) {
  await page.evaluate((y) => window.scrollTo(0, y), Number(args.scroll));
  await new Promise((r) => setTimeout(r, 700));
}

const file = `/tmp/rk/${out}.png`;
await page.screenshot({ path: file, fullPage: Boolean(args.full) });
console.log("saved", file);
await browser.close();
