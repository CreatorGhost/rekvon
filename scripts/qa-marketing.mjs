import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk/qa";
mkdirSync(OUT, { recursive: true });
const D = [1440, 900], M = [390, 844];
const JOBS = [
  { p: "/services/creators", n: "creators-d", w: D[0], h: D[1] },
  { p: "/services/growth", n: "growth-d", w: D[0], h: D[1] },
  { p: "/services/community", n: "community-d", w: D[0], h: D[1] },
  { p: "/about", n: "about-d", w: D[0], h: D[1] },
  { p: "/contact", n: "contact-d", w: D[0], h: D[1] },
  { p: "/services/creators", n: "creators-m", w: M[0], h: M[1] },
  { p: "/about", n: "about-m", w: M[0], h: M[1] },
  { p: "/contact", n: "contact-m", w: M[0], h: M[1] },
];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"] });
for (const j of JOBS) {
  const page = await browser.newPage();
  await page.setViewport({ width: j.w, height: j.h, deviceScaleFactor: 1 });
  try {
    await page.goto(`http://localhost:3000${j.p}?skipIntro=1`, { waitUntil: "load", timeout: 30000 });
    // scroll through to trigger IntersectionObserver reveals
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.7;
      const max = document.body.scrollHeight;
      for (let y = 0; y <= max; y += step) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 300));
    });
    await new Promise((r) => setTimeout(r, 400));
    await page.screenshot({ path: `${OUT}/${j.n}.png`, fullPage: true });
    console.log("✓", j.n);
  } catch (e) { console.log("✗", j.n, String(e).split("\n")[0]); }
  await page.close();
}
await browser.close();
console.log("done", OUT);
