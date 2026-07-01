// QA the corridor homepage: screenshots at key scroll depths + console errors.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk-home";
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--mute-audio", "--use-angle=metal"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto("http://localhost:3000/", { waitUntil: "networkidle2", timeout: 60000 });
await new Promise((r) => setTimeout(r, 3000));

const H = await page.evaluate(() => document.documentElement.scrollHeight);
console.log("scrollHeight:", H);

// named depths: journey start/mid/payoff, then each business section
const shots = [
  ["1-hero", 0],
  ["2-corridor-early", 0.06],
  ["3-corridor-mid", 0.13],
  ["4-payoff", 0.205],
  ["5-positioning", 0.27],
  ["6-pillars", 0.45],
  ["7-studio", 0.72],
  ["8-closer", 0.97],
];
for (const [name, f] of shots) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), Math.round(H * f));
  await new Promise((r) => setTimeout(r, 1800));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot:", name);
}
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join("\n")}` : "✓ no console errors");
await browser.close();
