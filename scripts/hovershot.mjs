// Prove the .lumen-card cursor glow fires: hover a service row + a studio card.
import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--mute-audio"] });

// 1) Service row hover (top of page, simple).
{
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.goto("http://localhost:3000/services/creators?skipIntro=1", { waitUntil: "load", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1200));
  const card = await p.$("main .lumen-card");
  if (card) {
    const box = await card.boundingBox();
    await p.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await new Promise((r) => setTimeout(r, 700));
    await card.screenshot({ path: "/tmp/rk/hover-row.png" });
    console.log("hover-row saved", JSON.stringify(box));
  } else console.log("no service .lumen-card found");
  await p.close();
}

// 2) Studio card hover on the home page (scroll to #studio first).
{
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.goto("http://localhost:3000/?skipIntro=1", { waitUntil: "load", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 800));
  await p.evaluate(() => document.querySelector("#studio")?.scrollIntoView());
  await new Promise((r) => setTimeout(r, 900));
  const cards = await p.$$("#studio .lumen-card");
  if (cards.length) {
    const box = await cards[0].boundingBox();
    await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.4);
    await new Promise((r) => setTimeout(r, 700));
    await p.screenshot({ path: "/tmp/rk/hover-studio.png" });
    console.log(`hover-studio saved (${cards.length} cards)`);
  } else console.log("no studio .lumen-card found");
  await p.close();
}
await b.close();
console.log("done");
