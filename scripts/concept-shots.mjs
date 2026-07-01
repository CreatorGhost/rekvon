// Screenshot each /concepts/<slug> page at three scroll depths so the 3D
// choreography (not just the hero) can be reviewed. Saves /tmp/rk-concepts/.
// Also captures console errors per page — a broken WebGL scene fails loudly.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk-concepts";
mkdirSync(OUT, { recursive: true });

const SLUGS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["ember-corridor", "ink-particles", "production-reel", "signal-network", "studio-floor"];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--mute-audio", "--use-angle=metal"],
});

for (const slug of SLUGS) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  try {
    await page.goto(`http://localhost:3000/concepts/${slug}`, { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 3500)); // let the scene boot + settle

    const info = await page.evaluate(() => {
      const c = document.querySelector("canvas");
      const gl = c && (c.getContext("webgl2") || c.getContext("webgl"));
      return {
        canvas: c ? `${c.width}x${c.height}` : "NONE",
        webgl: !!gl,
        h1: document.querySelector("h1")?.innerText?.replace(/\s+/g, " ").slice(0, 60) ?? "NONE",
        scrollH: document.documentElement.scrollHeight,
      };
    });

    // hero
    await page.screenshot({ path: `${OUT}/${slug}-1-hero.png` });
    // mid-scroll (40%) — catches the scroll choreography
    await page.evaluate((h) => window.scrollTo({ top: h * 0.4, behavior: "instant" }), info.scrollH);
    await new Promise((r) => setTimeout(r, 2200));
    await page.screenshot({ path: `${OUT}/${slug}-2-mid.png` });
    // deep (75%) — business sections / payoff
    await page.evaluate((h) => window.scrollTo({ top: h * 0.75, behavior: "instant" }), info.scrollH);
    await new Promise((r) => setTimeout(r, 2200));
    await page.screenshot({ path: `${OUT}/${slug}-3-deep.png` });

    console.log(
      `${slug}: canvas=${info.canvas} h1="${info.h1}" scrollH=${info.scrollH}` +
        (errors.length ? `\n  ERRORS:\n  ${[...new Set(errors)].slice(0, 6).join("\n  ")}` : " ✓ no console errors"),
    );
  } catch (e) {
    console.log(`${slug}: FAILED — ${e.message}`);
  }
  await page.close();
}

await browser.close();
console.log("done →", OUT);
