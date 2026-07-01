// Batch screenshot runner for the UX audit — one Chrome launch, many captures.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk/a";
mkdirSync(OUT, { recursive: true });

// jobs: { path, name, w, h, full?, frac?:[0..1] scroll fractions }
const D = [1440, 900];
const M = [390, 844];
const JOBS = [
  { path: "/", name: "home-d", w: D[0], h: D[1], frac: [0, 0.1, 0.26, 0.42, 0.62, 0.82, 0.97] },
  { path: "/", name: "home-m", w: M[0], h: M[1], frac: [0, 0.3, 0.55, 0.8, 0.97] },
  { path: "/services/creators", name: "creators-d", w: D[0], h: D[1], full: true },
  { path: "/services/creators", name: "creators-m", w: M[0], h: M[1], full: true },
  { path: "/about", name: "about-d", w: D[0], h: D[1], full: true },
  { path: "/contact", name: "contact-d", w: D[0], h: D[1], full: true },
  { path: "/contact", name: "contact-m", w: M[0], h: M[1], full: true },
  { path: "/youtube", name: "youtube-d", w: D[0], h: D[1], frac: [0] },
  { path: "/youtube", name: "youtube-m", w: M[0], h: M[1], frac: [0] },
  { path: "/settings", name: "settings-d", w: D[0], h: D[1], frac: [0] },
  { path: "/rewriter", name: "rewriter-d", w: D[0], h: D[1], frac: [0] },
  { path: "/audio", name: "audio-d", w: D[0], h: D[1], frac: [0] },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"],
});

for (const j of JOBS) {
  const page = await browser.newPage();
  await page.setViewport({ width: j.w, height: j.h, deviceScaleFactor: 1 });
  const sep = j.path.includes("?") ? "&" : "?";
  try {
    await page.goto(`http://localhost:3000${j.path}${sep}skipIntro=1`, { waitUntil: "load", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 1200));
    if (j.full) {
      await page.screenshot({ path: `${OUT}/${j.name}.png`, fullPage: true });
      console.log("✓", `${j.name}.png (full)`);
    } else {
      for (let i = 0; i < j.frac.length; i++) {
        await page.evaluate((f) => {
          const max = document.body.scrollHeight - window.innerHeight;
          window.scrollTo(0, Math.round(max * f));
        }, j.frac[i]);
        await new Promise((r) => setTimeout(r, 650));
        await page.screenshot({ path: `${OUT}/${j.name}-${i}.png` });
        console.log("✓", `${j.name}-${i}.png`);
      }
    }
  } catch (e) {
    console.log("✗", j.name, String(e).split("\n")[0]);
  }
  await page.close();
}
await browser.close();
console.log("done ->", OUT);
