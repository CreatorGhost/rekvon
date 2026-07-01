"use client";

/* ============================================================================
   LumenGrid — REKVON's signature hero background.
   A precise grid of hairline "filings". The pointer is a magnet: nearby filings
   align tangentially around it, scale up, and warm from bone into vermillion,
   easing back to rest as it leaves, with a vermillion/ember lumen glow trailing
   the cursor. Tracked at the WINDOW level (mapped into canvas space) so the grid
   reacts even while the cursor is over the foreground headline/buttons. With no
   pointer (touch / reduced motion) a gentle autonomous wander keeps it alive.

   SSR-safe: all window/canvas access lives inside useEffect. DPR-capped, resize
   aware, paused while the tab is hidden, full cleanup on unmount. When `reduced`
   is true it paints ONE static composed frame (no rAF / no listener).

   This is the macro scale of the site-wide "lumen" system; see `.lumen-lattice`
   (texture) and `.lumen-card` / <LumenCard> (the same interaction, localized).
   ========================================================================== */

import { useEffect, useRef } from "react";

export default function LumenGrid({
  reduced,
  className = "",
}: {
  reduced: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Palette (single accent: warm near-black + vermillion).
    const RED = "226,54,43"; // --red #e2362b
    const EMBER = "255,106,61"; // --ember #ff6a3d
    // Rest filings read as a warm bone-ash so the lattice is clearly visible
    // against the near-black base (brighter than pure ash to clear the field).
    const REST = "208,196,178";

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;

    // Grid geometry — rebuilt on resize. Cell counts are capped for perf.
    const GAP = 34; // target px spacing between filings
    type Cell = { x: number; y: number; ar: number; sc: number };
    let cells: Cell[] = [];
    let cols = 0;
    let rows = 0;

    // Focus point (the "magnet"). `tx,ty` is the target (real pointer or the
    // autonomous wander); `fx,fy` is the eased position actually drawn.
    let fx = 0;
    let fy = 0;
    let tx = 0;
    let ty = 0;
    let hasPointer = false;
    let lastPointerAt = -1e9;
    let t0 = 0; // animation clock origin
    const RADIUS = 280; // influence radius of the magnet (px)

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const buildGrid = () => {
      // Center the grid with a half-gap inset margin.
      cols = Math.max(1, Math.floor(w / GAP));
      rows = Math.max(1, Math.floor(h / GAP));
      // Cap total filings (perf): thin out the grid if a huge viewport.
      while (cols * rows > 1300 && cols > 6 && rows > 6) {
        cols = Math.floor(cols * 0.9);
        rows = Math.floor(rows * 0.9);
      }
      const stepX = w / (cols + 1);
      const stepY = h / (rows + 1);
      cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          cells.push({
            x: stepX * (c + 1),
            y: stepY * (r + 1),
            ar: 0, // current eased rotation
            sc: 0, // current eased "energy" 0..1
          });
        }
      }
    };

    // Vertical legibility weight: keep richest detail in the upper/center, and
    // let the lower band recede under the host's dark ink scrim. Stays near 1
    // through the top 65%, then ramps down (but never fully out) so the grid
    // structure still reads faintly at the bottom.
    const bandWeight = (y: number) => {
      const v = y / h;
      if (v < 0.65) return 1;
      return Math.max(0.32, 1 - ((v - 0.65) / 0.35) * 0.68);
    };

    // The bright vermillion/ember lumen glow that follows the magnet. Layered:
    // a wide red wash + a tight ember core, additively composited so it lifts
    // the near-black base into clearly-vermillion territory.
    const paintLumen = (cx: number, cy: number) => {
      const R = RADIUS * 1.5;
      const wash = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      wash.addColorStop(0, `rgba(${RED},0.5)`);
      wash.addColorStop(0.45, `rgba(${RED},0.2)`);
      wash.addColorStop(1, `rgba(${RED},0)`);
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      const Rc = RADIUS * 0.55;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rc);
      core.addColorStop(0, `rgba(${EMBER},0.62)`);
      core.addColorStop(0.5, `rgba(${EMBER},0.3)`);
      core.addColorStop(1, `rgba(${EMBER},0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, Rc, 0, Math.PI * 2);
      ctx.fill();
    };

    // Draw a single filing (a short line segment) given its resolved energy
    // `e` (0..1) and orientation `ang`. Painted additively over the base.
    const paintCell = (cell: Cell, e: number, ang: number, weight: number) => {
      // Length & width grow with energy; rest filings are short hairlines.
      const len = 8 + e * 16;
      const lw = 1.2 + e * 2.2;

      // Color: warm bone at rest -> vermillion -> ember at the hot core.
      // Red kicks in early (low threshold) so the cluster is obviously red.
      let col: string;
      let alpha: number;
      if (e < 0.22) {
        // Rest / faint: warm bone-ash, brightening slightly with a little energy.
        const k = e / 0.22;
        col = `rgba(${REST},${(0.32 + 0.22 * k) * weight})`;
        alpha = 1;
      } else if (e < 0.55) {
        // Bone -> vermillion.
        const k = (e - 0.22) / 0.33;
        const rr = Math.round(208 + (226 - 208) * k);
        const gg = Math.round(196 + (54 - 196) * k);
        const bb = Math.round(178 + (43 - 178) * k);
        col = `rgba(${rr},${gg},${bb},${(0.62 + 0.28 * k) * weight})`;
        alpha = 1;
      } else {
        // Vermillion -> ember at the core, fully saturated and bright.
        const k = (e - 0.55) / 0.45;
        const rr = Math.round(226 + (255 - 226) * k);
        const gg = Math.round(54 + (106 - 54) * k);
        const bb = Math.round(43 + (61 - 43) * k);
        col = `rgba(${rr},${gg},${bb},${(0.9 + 0.1 * k) * weight})`;
        alpha = 1;
      }

      const dx = Math.cos(ang) * len * 0.5;
      const dy = Math.sin(ang) * len * 0.5;

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cell.x - dx, cell.y - dy);
      ctx.lineTo(cell.x + dx, cell.y + dy);
      ctx.stroke();

      // Hot filings get a bright ember node at their head for sparkle.
      if (e > 0.5) {
        const k = (e - 0.5) / 0.5;
        ctx.globalAlpha = k * weight;
        ctx.fillStyle = `rgba(${EMBER},1)`;
        ctx.beginPath();
        ctx.arc(cell.x + dx, cell.y + dy, lw * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Resolve a cell's target energy/orientation from the magnet, then paint.
    // `lerpAmt` controls easing toward rest/active (>=1 = snap, for static).
    const renderCell = (cell: Cell, lerpAmt: number) => {
      const dx = cell.x - fx;
      const dy = cell.y - fy;
      const dist = Math.hypot(dx, dy);
      const weight = bandWeight(cell.y);

      // Falloff 1 at the magnet -> 0 at RADIUS. Square-root-ish front (eased
      // toward 1) so a generous ring of filings reaches high energy / red.
      let target = 0;
      if (dist < RADIUS) {
        const u = 1 - dist / RADIUS;
        target = Math.pow(u, 0.65);
      }

      // Rest orientation is a calm diagonal lattice; active orientation points
      // tangentially around the magnet (iron-filings-around-a-pole feel).
      const restAng = Math.PI * 0.25;
      const radial = Math.atan2(dy, dx);
      const activeAng = radial + Math.PI / 2; // tangent
      // Shortest-path blend of angles.
      let da = activeAng - restAng;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const aimAng = restAng + da * target;

      if (lerpAmt >= 1) {
        cell.sc = target;
        cell.ar = aimAng;
      } else {
        cell.sc += (target - cell.sc) * lerpAmt;
        // Ease rotation along shortest path too.
        let dr = aimAng - cell.ar;
        dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        cell.ar += dr * lerpAmt;
      }

      paintCell(cell, cell.sc, cell.ar, weight);
    };

    // Autonomous wander: a slow, small-amplitude drift PARKED in the
    // upper-center so it photographs well with no real pointer. At t≈0 the
    // focus sits at (0.5, 0.36) — exactly where a headless screenshot wants it.
    const wander = (tMs: number) => {
      const s = (tMs - t0) / 1000;
      const nx = 0.5 + 0.14 * Math.sin(s * 0.23);
      const ny = 0.36 + 0.07 * Math.sin(s * 0.17 + 0.6);
      tx = nx * w;
      ty = ny * h;
    };

    const clearBg = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      // Warm near-black base with a faint top-center ink lift.
      ctx.fillStyle = "#0a0908";
      ctx.fillRect(0, 0, w, h);
      const bg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.34,
        0,
        w * 0.5,
        h * 0.34,
        Math.max(w, h) * 0.72,
      );
      bg.addColorStop(0, "rgba(28,22,17,0.6)");
      bg.addColorStop(1, "rgba(10,9,8,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    };

    const draw = (tMs: number) => {
      if (!t0) t0 = tMs;

      // Drive the target: real pointer if recent, else autonomous wander.
      const fresh = tMs - lastPointerAt < 2600;
      if (!hasPointer || !fresh) wander(tMs);

      // Ease the magnet toward its target (snappier when chasing the pointer).
      const follow = hasPointer && fresh ? 0.16 : 0.05;
      fx += (tx - fx) * follow;
      fy += (ty - fy) * follow;

      clearBg();

      // Everything above the base is additive so it lifts the near-black field.
      ctx.globalCompositeOperation = "lighter";

      // Lumen glow sits under the filings.
      paintLumen(fx, fy);

      // Filings ease toward their resolved state each frame.
      for (const cell of cells) renderCell(cell, 0.16);

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      raf = requestAnimationFrame(draw);
    };

    // One frozen, fully-composed frame for reduced-motion. Parks the magnet in
    // the upper-center and resolves every cell to its final state.
    const staticFrame = () => {
      fx = w * 0.5;
      fy = h * 0.36;
      clearBg();
      ctx.globalCompositeOperation = "lighter";
      paintLumen(fx, fy);
      for (const cell of cells) renderCell(cell, 1);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    // Map a window-space event into canvas-local coordinates, so the grid
    // reacts even when the cursor is over the host's foreground content.
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      tx = e.clientX - rect.left;
      ty = e.clientY - rect.top;
      hasPointer = true;
      lastPointerAt = performance.now();
    };

    const onResize = () => {
      resize();
      buildGrid();
      if (reduced) staticFrame();
    };

    const onVisibility = () => {
      if (reduced) return;
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };

    // Init.
    resize();
    buildGrid();
    fx = tx = w * 0.5;
    fy = ty = h * 0.36;

    if (reduced) {
      staticFrame();
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced]);

  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-hidden
      />
    </div>
  );
}
