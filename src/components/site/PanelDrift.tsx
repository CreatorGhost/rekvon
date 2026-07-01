"use client";

/* ============================================================================
   PanelDrift — the corridor's motion language, threaded through every
   marketing page. A light 2D-canvas field of the SAME procedural artifacts
   the homepage dolly flies past (manhwa pages / script pages / waveforms /
   film strips), drifting at the edges of a hero and parallaxing with scroll.
   Each page carries the flavor of its role in the pipeline:

     about → "source"  · contact → "script" · creators → "frame"
     growth → "wave"   · community → "mix"

   Discipline mirrors LumenGrid/EmberCorridorScene: SSR-safe, DPR ≤ 2, loop
   paused while hidden or off-screen, resize-aware, reduced-motion renders one
   static frame with no loop. Sprites avoid the center column so foreground
   copy keeps its measure. Canvas is aria-hidden; pure ambience.
   ========================================================================== */

import { useEffect, useRef } from "react";
import {
  makePanelTexture,
  makeScriptTexture,
  makeWaveTexture,
  makeFrameTexture,
} from "@/components/site/EmberCorridorScene";
import { useReducedMotion } from "@/lib/use-reduced-motion";

export type DriftFlavor = "source" | "script" | "wave" | "frame" | "mix";

const MAKERS: Record<Exclude<DriftFlavor, "mix">, (k: number, a: boolean) => HTMLCanvasElement> = {
  source: makePanelTexture,
  script: makeScriptTexture,
  wave: makeWaveTexture,
  frame: makeFrameTexture,
};

type Sprite = {
  img: HTMLCanvasElement;
  x: number;        // 0..1 of width
  y: number;        // 0..1 of height (at scroll 0)
  w: number;        // px width at draw time (responsive)
  depth: number;    // parallax factor
  rot: number;
  phase: number;
  alpha: number;
};

export default function PanelDrift({
  flavor = "mix",
  className = "",
}: {
  flavor?: DriftFlavor;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    let t0 = -1;
    let sy = 0; // eased scroll

    // deterministic placement — identical on every visit
    let seed = 29 + flavor.length * 17;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const mobile = window.innerWidth < 768;
    const COUNT = mobile ? 4 : 7;

    const makerFor = (i: number) =>
      flavor === "mix"
        ? [makePanelTexture, makeScriptTexture, makeWaveTexture, makeFrameTexture][i % 4]
        : MAKERS[flavor];

    const sprites: Sprite[] = [];
    for (let i = 0; i < COUNT; i++) {
      const accent = i === 1; // exactly one vermillion accent per field
      const img = makerFor(i)(i % 3 === 2 ? i + 2 : i, accent);
      // edge zones only: left third or right third, never the center column
      const left = i % 2 === 0;
      const x = left ? 0.02 + rnd() * 0.2 : 0.78 + rnd() * 0.18;
      sprites.push({
        img,
        x,
        y: 0.05 + rnd() * 0.85,
        w: (mobile ? 64 : 92) + rnd() * (mobile ? 36 : 64),
        depth: 0.05 + rnd() * 0.13,
        rot: (rnd() - 0.5) * 0.22,
        phase: rnd() * Math.PI * 2,
        alpha: 0.14 + rnd() * 0.14 + (accent ? 0.08 : 0),
      });
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth || 1;
      h = canvas.clientHeight || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (timeS: number, scroll: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const s of sprites) {
        const bob = Math.sin(timeS * 0.45 + s.phase) * 5;
        const px = s.x * w;
        const py = s.y * h - scroll * s.depth + bob;
        const sw = s.w;
        const sh = (sw * 336) / 256;
        // cheap vertical wrap so long pages never fully empty the field
        const wy = ((py % (h + sh)) + h + sh) % (h + sh) - sh * 0.5;
        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.translate(px + sw / 2, wy + sh / 2);
        ctx.rotate(s.rot + Math.sin(timeS * 0.3 + s.phase) * 0.015);
        ctx.drawImage(s.img, -sw / 2, -sh / 2, sw, sh);
        ctx.restore();
      }
    };

    const frame = (tMs: number) => {
      if (t0 < 0) t0 = tMs;
      sy += (window.scrollY - sy) * 0.08; // eased, never raw
      draw((tMs - t0) / 1000, sy);
      raf = requestAnimationFrame(frame);
    };

    /* run only while visible AND on screen (same gate as the hero scene) */
    let running = false;
    let onScreen = true;
    const syncLoop = () => {
      const should = !document.hidden && onScreen && !reduced;
      if (should && !running) {
        running = true;
        t0 = -1;
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };
    const onVisibility = () => syncLoop();
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([e]) => {
            onScreen = e.isIntersecting;
            syncLoop();
          });

    const onResize = () => {
      resize();
      if (reduced) draw(0.7, 0);
    };

    resize();
    if (reduced) {
      draw(0.7, 0); // one static composed frame
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    io?.observe(canvas);
    syncLoop();

    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced, flavor]);

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
