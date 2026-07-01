import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk/qa";
mkdirSync(OUT, { recursive: true });
const D = [1440, 900], M = [390, 844];
const JOBS = [
  { p: "/services/creators", n: "creators-d", w: D[0], h: D[1], full: true },
  { p: "/services/creators", n: "creators-m", w: M[0], h: M[1], full: true },
  { p: "/services/growth", n: "growth-d", w: D[0], h: D[1], full: true },
  { p: "/services/community", n: "community-d", w: D[0], h: D[1], full: true },
  { p: "/about", n: "about-d", w: D[0], h: D[1], full: true },
  { p: "/about", n: "about-m", w: M[0], h: M[1], full: true },
  { p: "/contact", n: "contact-d", w: D[0], h: D[1], full: true },
  { p: "/contact", n: "contact-m", w: M[0], h: M[1], full: true },
  { p: "/settings", n: "settings-d", w: D[0], h: D[1] },
  { p: "/logs", n: "logs-d", w: D[0], h: D[1] },
  { p: "/audio", n: "audio-d", w: D[0], h: D[1] },
  { p: "/top10", n: "top10-d", w: D[0], h: D[1] },
  { p: "/research", n: "research-d", w: D[0], h: D[1] },
  { p: "/rewriter", n: "rewriter-d", w: D[0], h: D[1] },
  { p: "/novel", n: "novel-d", w: D[0], h: D[1] },
  { p: "/youtube", n: "youtube-d", w: D[0], h: D[1] },
  { p: "/youtube", n: "youtube-m", w: M[0], h: M[1] },
  { p: "/novel", n: "novel-m", w: M[0], h: M[1] },
];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"] });
for (const j of JOBS) {
  const page = await browser.newPage();
  await page.setViewport({ width: j.w, height: j.h, deviceScaleFactor: 1 });
  const sep = j.p.includes("?") ? "&" : "?";
  try {
    await page.goto(`http://localhost:3000${j.p}${sep}skipIntro=1`, { waitUntil: "load", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 1100));
    await page.screenshot({ path: `${OUT}/${j.n}.png`, fullPage: Boolean(j.full) });
    console.log("✓", j.n);
  } catch (e) { console.log("✗", j.n, String(e).split("\n")[0]); }
  await page.close();
}
await browser.close();
console.log("done", OUT);
