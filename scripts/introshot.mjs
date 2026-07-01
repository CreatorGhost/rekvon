// Capture the FIRST-VISIT intro/loading screen (no skipIntro, fresh session).
import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-first-run", "--hide-scrollbars", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
// NOTE: no ?skipIntro, no prior sessionStorage → first-visit intro must show.
await p.goto("http://localhost:3000/", { waitUntil: "domcontentloaded", timeout: 30000 });
await new Promise((r) => setTimeout(r, 900));
const during = await p.evaluate(() => ({
  hasDialog: !!document.querySelector('[role="dialog"][aria-label="Intro"]'),
  hasIntroVideo: !!document.querySelector('video[src="/intro.mp4"]'),
  hasSkip: !!Array.from(document.querySelectorAll("button")).find((b) => /skip/i.test(b.textContent || "")),
  bodyText: (document.body.innerText || "").slice(0, 40),
}));
console.log("during intro:", JSON.stringify(during));
await p.screenshot({ path: "/tmp/rk/intro-1.png" });
// wait past the intro (intro.mp4 ~3.7s, onEnded dismisses; 7s safety timeout)
await new Promise((r) => setTimeout(r, 7000));
const after = await p.evaluate(() => ({
  hasDialog: !!document.querySelector('[role="dialog"][aria-label="Intro"]'),
  hasHeroCanvas: !!document.querySelector("section canvas"),
  headline: (document.querySelector("h1")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40),
}));
console.log("after intro:", JSON.stringify(after));
await p.screenshot({ path: "/tmp/rk/intro-after.png" });
await b.close();
console.log("done");
