import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--force-color-profile=srgb"] });

const ROUTES = ["/","/about","/contact","/services/creators","/services/growth","/services/community","/settings","/logs","/rewriter","/novel","/youtube","/audio","/top10","/research"];
const VPS = { desktop: {width:1440,height:900,dsf:1}, mobile:{width:390,height:844,dsf:2,mobile:true} };

// In-page detector: page-level horizontal overflow + elements clipped or off-canvas.
const DETECT = () => {
  const vw = window.innerWidth;
  const out = { pageScrollW: document.documentElement.scrollWidth, vw, offenders: [] };
  const seen = new Set();
  const desc = (el) => {
    const cls = (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || "";
    const t = (el.textContent || "").trim().replace(/\s+/g," ").slice(0,40);
    return `${el.tagName.toLowerCase()}.${String(cls).split(" ").slice(0,3).join(".")}${t?` "${t}"`:""}`;
  };
  document.querySelectorAll("body *").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const style = getComputedStyle(el);
    // off-canvas to the right (real horizontal overflow contributor)
    const offRight = r.right > vw + 2;
    const offLeft = r.left < -2;
    // clipped text/content: content wider than box AND box clips
    const clips = (style.overflowX === "hidden" || style.overflowX === "clip");
    const clippedContent = el.scrollWidth > el.clientWidth + 2 && clips && el.clientWidth > 0;
    if (offRight || offLeft || clippedContent) {
      const key = desc(el);
      if (seen.has(key)) return; seen.add(key);
      out.offenders.push({
        el: key,
        reason: [offRight && "off-right", offLeft && "off-left", clippedContent && "clipped"].filter(Boolean).join(","),
        right: Math.round(r.right), left: Math.round(r.left), vw,
        scrollW: el.scrollWidth, clientW: el.clientWidth,
      });
    }
  });
  // Proof stats specific check
  out.proof = [...document.querySelectorAll("section")].some(s => /Monthly views/.test(s.textContent||""))
    ? (() => {
        const stat = [...document.querySelectorAll("p")].find(p => (p.textContent||"").trim().startsWith("Millions"));
        if (!stat) return null;
        const r = stat.getBoundingClientRect();
        return { found:true, scrollW: stat.scrollWidth, clientW: stat.clientWidth, right: Math.round(r.right), vw, overflows: stat.scrollWidth > stat.clientWidth + 2 || r.right > vw + 2 };
      })()
    : null;
  return out;
};

for (const route of ROUTES) {
  for (const [vpName, vp] of Object.entries(VPS)) {
    const p = await b.newPage();
    await p.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: vp.dsf, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
    try {
      await p.goto(`http://localhost:3000${route}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(1800);
      // scroll through to trigger reveals + layout
      await p.evaluate(async () => { for (let y=0; y<document.body.scrollHeight; y+=600){ window.scrollTo(0,y); await new Promise(r=>setTimeout(r,40)); } window.scrollTo(0,0); });
      await sleep(400);
      const res = await p.evaluate(DETECT);
      const pageOverflow = res.pageScrollW > res.vw + 2;
      const lines = res.offenders.slice(0, 12).map(o => `      [${o.reason}] ${o.el} (right=${o.right}/vw=${o.vw} sw=${o.scrollW}/cw=${o.clientW})`);
      console.log(`\n${route} @${vpName}: pageScrollW=${res.pageScrollW} vw=${res.vw}${pageOverflow?" ⚠ PAGE OVERFLOW":""}${res.proof?` | Millions overflows=${res.proof.overflows} (sw=${res.proof.scrollW}/cw=${res.proof.clientW})`:""}`);
      if (lines.length) console.log(lines.join("\n")); else console.log("      (no clipped/off-canvas elements)");
    } catch (e) {
      console.log(`\n${route} @${vpName}: ERROR ${e.message.split("\n")[0]}`);
    }
    await p.close();
  }
}
await b.close();
console.log("\nAUDIT DONE");
