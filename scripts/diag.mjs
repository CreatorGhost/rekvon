// Diagnostic: are the hero-lab variant canvases actually painting?
import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"],
});
for (const v of [1, 2, 3, 4, 5]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const errs = [];
  page.on("pageerror", (e) => errs.push("PAGEERR " + String(e).split("\n")[0]));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text().split("\n")[0]); });
  try {
    await page.goto(`http://localhost:3000/hero-lab?v=${v}&skipIntro=1`, { waitUntil: "load", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 1900));
    const info = await page.evaluate(() => {
      const cs = Array.from(document.querySelectorAll("canvas"));
      const out = cs.map((c) => {
        const r = c.getBoundingClientRect();
        let lum = null;
        try {
          // sample the upper-center band of the *rendered* canvas
          const ctx = c.getContext("2d");
          if (ctx) {
            const sx = Math.max(1, Math.floor(c.width * 0.5) - 40);
            const sy = Math.max(1, Math.floor(c.height * 0.35));
            const d = ctx.getImageData(sx, sy, 60, 60).data;
            let max = 0, sum = 0, n = 0, hot = 0;
            for (let i = 0; i < d.length; i += 4) {
              const L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
              max = Math.max(max, L); sum += L; n++;
              if (d[i] > 70 && d[i] > d[i + 2] + 25) hot++; // reddish pixels
            }
            lum = { max: Math.round(max), mean: Math.round(sum / n), hotPct: Math.round((100 * hot) / n) };
          }
        } catch (e) { lum = "readback-blocked:" + String(e).split("\n")[0]; }
        return { cssW: Math.round(r.width), cssH: Math.round(r.height), backW: c.width, backH: c.height, lum };
      });
      return { canvasCount: cs.length, canvases: out };
    });
    console.log(`v${v}:`, JSON.stringify(info), errs.length ? " ERRORS: " + errs.slice(0, 4).join(" | ") : "");
  } catch (e) {
    console.log(`v${v}: FAILED`, String(e).split("\n")[0], errs.slice(0, 4).join(" | "));
  }
  await page.close();
}
await browser.close();
