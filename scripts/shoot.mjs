// Verify + screenshot each hero variant. Presses the number key (a real event,
// reliable under headless) and reads back the ACTIVE toggle label so we know
// each screenshot is truly that variant. Saves /tmp/rk/fin-<v>.png.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "/tmp/rk";
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"],
});
for (const v of [1, 2, 3, 4, 5]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:3000/hero-lab?v=${v}&skipIntro=1`, { waitUntil: "load", timeout: 30000 });
  await page.waitForSelector('button[aria-pressed]', { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 350));
  await page.keyboard.press(String(v)); // belt-and-suspenders switch
  await new Promise((r) => setTimeout(r, 2000)); // let the variant settle/animate
  const info = await page.evaluate(() => {
    const b = document.querySelector('button[aria-pressed="true"]');
    const c = document.querySelector("canvas");
    return {
      active: b ? b.innerText.replace(/\s+/g, " ").trim().slice(0, 40) : "NONE",
      canvas: c ? `${c.width}x${c.height}` : "none",
    };
  });
  await page.screenshot({ path: `${OUT}/fin-${v}.png` });
  console.log(`v${v}: active="${info.active}"  canvas=${info.canvas}`);
  await page.close();
}
await browser.close();
console.log("done");
