"use client";

/* ============================================================================
   EmberCorridorScene — REKVON's signature homepage hero.

   A scroll-driven dolly shot from PAGE to PREMIERE. A perspective camera
   travels down a fogged corridor lined with floating procedural manhwa-panel
   planes (halftone fields, speed lines, gutters — no real artwork). In the
   final third the panels fly inward and assemble into one 16:9 screen that
   ignites with a vermillion edge bloom: pages literally become a premiere.

   Discipline mirrors LumenGrid: SSR-safe (all browser/THREE access inside
   useEffect), DPR capped at 2, loop paused while document.hidden, resize
   aware, full disposal on unmount. With `reduced` it composes ONE static
   frame of the assembled, ignited screen — no loop, no listeners beyond
   resize. Scroll progress is read from `trackRef` (the tall scroll section)
   and eased with a lerp; raw scroll values never drive the camera directly.
   ========================================================================== */

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";

type Props = {
  reduced: boolean;
  /** The tall scroll track that drives the dolly. Omit for the static hero. */
  trackRef?: RefObject<HTMLElement | null>;
  /** Eased progress callback (0..1), fired once per rendered frame. */
  onProgress?: (p: number) => void;
  className?: string;
};

/* ── palette (Midnight Reel) ── */
const INK = 0x0a0908;
const VERMILLION = 0xe2362b;
const BONE = "236,228,214";
const RED = "226,54,43";

/* ── shot constants ── */
const CAM_START_Z = 4;
const CAM_END_Z = -78;
const SCREEN_Z = -92;
const CORRIDOR_NEAR = -7;
const CORRIDOR_FAR = -80;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ── procedural manhwa-panel textures (no real artwork) ────────────────── */
export function makePanelTexture(kind: number, accent: boolean): HTMLCanvasElement {
  const W = 256;
  const H = 336;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return cv;

  // warm near-black page
  c.fillStyle = "#0f0d0b";
  c.fillRect(0, 0, W, H);

  const bone = (a: number) => `rgba(${BONE},${a})`;
  const red = (a: number) => `rgba(${RED},${a})`;

  const dots = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    // halftone field — dot radius decays down the block
    for (let y = y0; y < y1; y += 11) {
      const k = (y - y0) / Math.max(1, y1 - y0);
      const r = 2.6 * (1 - k * 0.78);
      for (let x = x0 + ((y / 11) % 2) * 5.5; x < x1; x += 11) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
    }
  };

  const speedLines = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    c.save();
    c.beginPath();
    c.rect(x0, y0, x1 - x0, y1 - y0);
    c.clip();
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      c.strokeStyle = col;
      c.lineWidth = 0.6 + (i % 4) * 0.5;
      c.beginPath();
      c.moveTo(x0 - 40 + t * (x1 - x0) * 1.4, y0 - 20);
      c.lineTo(x0 - 120 + t * (x1 - x0) * 1.4, y1 + 20);
      c.stroke();
    }
    c.restore();
  };

  const focusLines = (cx: number, cy: number, col: string) => {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + (i % 3) * 0.04;
      const r0 = 52 + (i % 5) * 7;
      const r1 = 240;
      c.strokeStyle = col;
      c.lineWidth = 0.7 + (i % 3) * 0.5;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      c.stroke();
    }
  };

  const frame = (x: number, y: number, w: number, h: number, a: number, lw = 1.5) => {
    c.strokeStyle = bone(a);
    c.lineWidth = lw;
    c.strokeRect(x, y, w, h);
  };

  switch (kind % 6) {
    case 0: // full halftone page
      dots(22, 26, W - 22, H - 26, bone(0.4));
      break;
    case 1: // speed-line splash
      speedLines(14, 14, W - 14, H - 14, bone(0.3));
      c.fillStyle = bone(0.08);
      c.fillRect(30, H * 0.42, W - 60, 34);
      break;
    case 2: // classic gutter grid: wide top panel, two below
      frame(18, 18, W - 36, H * 0.5 - 26, 0.42);
      frame(18, H * 0.5 + 4, W * 0.5 - 26, H * 0.5 - 24, 0.42);
      frame(W * 0.5 + 6, H * 0.5 + 4, W * 0.5 - 26, H * 0.5 - 24, 0.42);
      dots(28, 28, W - 28, H * 0.5 - 18, bone(0.26));
      c.fillStyle = bone(0.06);
      c.fillRect(W * 0.5 + 12, H * 0.5 + 10, W * 0.5 - 38, H * 0.5 - 36);
      break;
    case 3: // focus lines burst
      focusLines(W * 0.5, H * 0.46, bone(0.3));
      break;
    case 4: // split page — halftone above a diagonal slash band
      dots(20, 22, W - 20, H * 0.46, bone(0.34));
      c.save();
      c.translate(0, H * 0.62);
      c.rotate(-0.12);
      c.fillStyle = bone(0.1);
      c.fillRect(-20, 0, W + 40, 40);
      c.restore();
      speedLines(14, H * 0.66, W - 14, H - 14, bone(0.22));
      break;
    default: // vertical strips (webtoon scroll feel)
      frame(18, 18, W * 0.34 - 20, H - 36, 0.4);
      frame(W * 0.34 + 8, 18, W * 0.32 - 16, H - 36, 0.4);
      frame(W * 0.66 + 2, 18, W * 0.34 - 20, H - 36, 0.4);
      dots(W * 0.36, 30, W * 0.64, H - 30, bone(0.28));
      break;
  }

  if (accent) {
    // one vermillion element per accent page — the single blade of red
    if (kind % 2 === 0) {
      c.fillStyle = red(0.85);
      c.fillRect(22, H - 60, W * 0.42, 26);
      c.strokeStyle = red(0.9);
      c.lineWidth = 2;
      c.strokeRect(14, 14, W - 28, H - 28);
    } else {
      dots(W * 0.5, 30, W - 24, H * 0.4, red(0.55));
      c.fillStyle = red(0.9);
      c.fillRect(W - 40, 22, 14, 90);
    }
  }

  // hairline page border
  frame(7, 7, W - 14, H - 14, accent ? 0.5 : 0.4, 2);
  return cv;
}

/* SCRIPT pages — screenplay-style: slug line, prose rows, dialogue blocks.
   The corridor's second act: the chapter has been read and rewritten. */
export function makeScriptTexture(kind: number, accent: boolean): HTMLCanvasElement {
  const W = 256;
  const H = 336;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return cv;

  c.fillStyle = "#0f0d0b";
  c.fillRect(0, 0, W, H);
  const bone = (a: number) => `rgba(${BONE},${a})`;
  const red = (a: number) => `rgba(${RED},${a})`;

  const row = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };

  // deterministic per-kind variation
  let s = 13 + kind * 7;
  const rn = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  let y = 30;
  // slug line: a heavy short bar + thin rule (red on accent pages)
  row(26, y, 86 + kind * 14, 7, accent ? red(0.9) : bone(0.55));
  row(26, y + 12, W - 52, 1, bone(0.18));
  y += 30;

  const blocks = kind % 3 === 1 ? 4 : 3;
  for (let b = 0; b < blocks && y < H - 40; b++) {
    const dialogue = kind % 3 === 1 && b % 2 === 1;
    const rows = 3 + Math.floor(rn() * 3);
    for (let r = 0; r < rows && y < H - 36; r++) {
      const indent = dialogue ? 64 : 26;
      const maxW = dialogue ? W - 128 : W - 52;
      const w = maxW * (0.55 + rn() * 0.45) - (r === rows - 1 ? maxW * 0.3 : 0);
      const hot = accent && b === 1 && r === 0;
      row(indent, y, Math.max(28, w), 2.5, hot ? red(0.8) : bone(dialogue ? 0.4 : 0.3));
      y += 9;
    }
    y += 12; // paragraph gap
  }
  // page number
  row(W / 2 - 7, H - 22, 14, 2, bone(0.3));
  // hairline page border
  c.strokeStyle = accent ? red(0.5) : bone(0.4);
  c.lineWidth = 2;
  c.strokeRect(7, 7, W - 14, H - 14);
  return cv;
}

/* VOICE — stacked waveform bands, a narration session in the timeline.
   The corridor's third act: 44 voices give the script breath. */
export function makeWaveTexture(kind: number, accent: boolean): HTMLCanvasElement {
  const W = 256;
  const H = 336;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return cv;

  c.fillStyle = "#0f0d0b";
  c.fillRect(0, 0, W, H);
  const bone = (a: number) => `rgba(${BONE},${a})`;
  const red = (a: number) => `rgba(${RED},${a})`;

  const bands = 3 + (kind % 2);
  const bandH = (H - 60) / bands;
  for (let b = 0; b < bands; b++) {
    const cy = 36 + bandH * b + bandH / 2;
    const hot = accent && b === Math.floor(bands / 2);
    const f1 = 0.045 + 0.02 * ((kind + b) % 3);
    const f2 = 0.013 + 0.007 * (b % 3);
    c.fillStyle = hot ? red(0.85) : bone(0.42);
    for (let x = 22; x < W - 22; x += 4) {
      // layered harmonics under a slow envelope — reads as speech
      const env = 0.35 + 0.65 * Math.abs(Math.sin(x * f2 + b * 1.7 + kind));
      const a = Math.abs(Math.sin(x * f1 + b * 2.3) + 0.5 * Math.sin(x * f1 * 2.7));
      const h = Math.max(1.5, a * env * (bandH * 0.34));
      c.fillRect(x, cy - h, 2.2, h * 2);
    }
    // band baseline
    c.fillStyle = hot ? red(0.35) : bone(0.14);
    c.fillRect(22, cy - 0.5, W - 44, 1);
  }
  // timecode ticks along the bottom
  for (let x = 22; x < W - 22; x += 26) {
    c.fillStyle = bone(0.25);
    c.fillRect(x, H - 26, 1, 6);
  }
  if (accent) {
    c.fillStyle = red(0.9); // recording dot
    c.beginPath();
    c.arc(30, 24, 4, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = accent ? red(0.5) : bone(0.4);
  c.lineWidth = 2;
  c.strokeRect(7, 7, W - 14, H - 14);
  return cv;
}

/* FRAME — a film strip: sprocket holes + stacked 16:9 frames. The final act:
   these are the panels that fly in and tile the premiere screen. */
export function makeFrameTexture(kind: number, accent: boolean): HTMLCanvasElement {
  const W = 256;
  const H = 336;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return cv;

  c.fillStyle = "#0f0d0b";
  c.fillRect(0, 0, W, H);
  const bone = (a: number) => `rgba(${BONE},${a})`;
  const red = (a: number) => `rgba(${RED},${a})`;

  // sprocket perforations down both edges
  for (let y = 16; y < H - 10; y += 24) {
    for (const x of [10, W - 18]) {
      c.fillStyle = bone(0.35);
      c.fillRect(x, y, 8, 11);
      c.fillStyle = "#0f0d0b";
      c.fillRect(x + 1.5, y + 1.5, 5, 8);
    }
  }

  // stacked 16:9 frames between the perforation rails
  const fx = 30;
  const fw = W - 60;
  const fh = (fw * 9) / 16;
  const gap = 14;
  const count = Math.max(2, Math.floor((H - 40) / (fh + gap)));
  let y = 22;
  for (let f = 0; f < count; f++) {
    const hot = accent && f === (kind % count);
    c.strokeStyle = hot ? red(0.9) : bone(0.45);
    c.lineWidth = hot ? 2 : 1.5;
    c.strokeRect(fx, y, fw, fh);
    if (hot) {
      c.fillStyle = red(0.12);
      c.fillRect(fx, y, fw, fh);
    }
    // in-frame content hint, varied by kind
    if ((kind + f) % 3 === 0) {
      // scanlines
      for (let sy = y + 6; sy < y + fh - 6; sy += 7) {
        c.fillStyle = bone(0.12);
        c.fillRect(fx + 6, sy, fw - 12, 1);
      }
    } else if ((kind + f) % 3 === 1) {
      // play triangle
      c.fillStyle = hot ? red(0.85) : bone(0.35);
      const cx = fx + fw / 2;
      const cyy = y + fh / 2;
      c.beginPath();
      c.moveTo(cx - 8, cyy - 11);
      c.lineTo(cx + 12, cyy);
      c.lineTo(cx - 8, cyy + 11);
      c.closePath();
      c.fill();
    } else {
      // horizon line + sun: a composed shot
      c.fillStyle = bone(0.25);
      c.fillRect(fx + 6, y + fh * 0.62, fw - 12, 1.5);
      c.beginPath();
      c.arc(fx + fw * 0.68, y + fh * 0.36, 9, 0, Math.PI * 2);
      c.strokeStyle = hot ? red(0.8) : bone(0.3);
      c.lineWidth = 1.5;
      c.stroke();
    }
    y += fh + gap;
  }

  c.strokeStyle = accent ? red(0.5) : bone(0.4);
  c.lineWidth = 2;
  c.strokeRect(7, 7, W - 14, H - 14);
  return cv;
}

function makeGlowSprite(): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d");
  if (!c) return cv;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,106,61,0.9)");
  g.addColorStop(0.35, `rgba(${RED},0.4)`);
  g.addColorStop(1, `rgba(${RED},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return cv;
}

function makeDustSprite(): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 32;
  const c = cv.getContext("2d");
  if (!c) return cv;
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, `rgba(${BONE},0.9)`);
  g.addColorStop(1, `rgba(${BONE},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 32, 32);
  return cv;
}

/* ── screen ignite shader: rectangular vermillion edge bloom ───────────── */
const IGNITE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const IGNITE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIgnite;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    // signed distance to the inner 16:9 screen rect
    vec2 q = abs(p) - vec2(0.72, 0.64);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float edge = exp(-abs(d) * 6.5);
    float inner = smoothstep(0.0, -0.5, d) * 0.22;
    float pulse = 0.82 + 0.18 * sin(uTime * 2.2);
    vec3 verm = vec3(0.886, 0.212, 0.169);   // #e2362b
    vec3 ember = vec3(1.0, 0.416, 0.239);    // #ff6a3d
    vec3 col = mix(verm, ember, edge * edge);
    float a = (edge * 1.15 + inner) * uIgnite * pulse;
    gl_FragColor = vec4(col * a, a);
  }
`;

export default function EmberCorridorScene({ reduced, trackRef, onProgress, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      return; // WebGL unavailable — the DOM content carries the page
    }

    const mobile = window.innerWidth < 768;
    const PANEL_COUNT = mobile ? 18 : 32;
    const DUST_COUNT = mobile ? 140 : 380;
    const X_SPREAD = mobile ? 4.6 : 8.2;

    renderer.setClearColor(INK, 1);
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(INK, 0.034);

    const camera = new THREE.PerspectiveCamera(mobile ? 72 : 62, 1, 0.1, 200);
    camera.position.set(0, 0, CAM_START_Z);

    /* shared unit plane — every quad is this geometry, scaled per-mesh */
    const unitPlane = new THREE.PlaneGeometry(1, 1);

    /* Stage-mapped materials — the corridor NARRATES the pipeline. Panels
       carry the texture of the production stage the visitor is reading about
       when the camera reaches them: manhwa pages (SOURCE) → screenplay pages
       (SCRIPT) → waveforms (VOICE) → film strips (FRAME → the screen mosaic).
       Each pool: bone variants + vermillion-accent variants. */
    const textures: THREE.Texture[] = [];
    const materials: THREE.MeshBasicMaterial[] = [];
    const matFrom = (cv: HTMLCanvasElement) => {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      textures.push(tex);
      const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      materials.push(m);
      return m;
    };
    const pools = [
      {
        plain: [0, 1, 2, 3, 4, 5].map((k) => matFrom(makePanelTexture(k, false))),
        accent: [2, 4].map((k) => matFrom(makePanelTexture(k, true))),
      },
      {
        plain: [0, 1, 2].map((k) => matFrom(makeScriptTexture(k, false))),
        accent: [0, 1].map((k) => matFrom(makeScriptTexture(k, true))),
      },
      {
        plain: [0, 1, 2].map((k) => matFrom(makeWaveTexture(k, false))),
        accent: [0, 1].map((k) => matFrom(makeWaveTexture(k, true))),
      },
      {
        plain: [0, 1, 2].map((k) => matFrom(makeFrameTexture(k, false))),
        accent: [0, 1].map((k) => matFrom(makeFrameTexture(k, true))),
      },
    ];

    /* A panel's stage is decided by WHEN the dolly reaches it (camera z is
       smoothstepped in progress, so depth alone would misalign with the DOM
       annotations). Invert the camera curve: find the progress at which the
       camera is ~14 units short of the panel — when it fills the view — and
       bucket by the annotation windows (SOURCE/SCRIPT/VOICE/FRAME). */
    const camZat = (p: number) => {
      const j = Math.min(1, p / 0.85);
      const s = j * j * (3 - 2 * j);
      return CAM_START_Z + (CAM_END_Z - CAM_START_Z) * s;
    };
    const stageOf = (hz: number) => {
      let p = 0.85;
      for (let q = 0; q <= 0.851; q += 0.005) {
        if (camZat(q) <= hz + 14) {
          p = q;
          break;
        }
      }
      return p < 0.3 ? 0 : p < 0.54 ? 1 : p < 0.78 ? 2 : 3;
    };

    /* deterministic pseudo-random so the corridor is identical every visit */
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    type Panel = {
      mesh: THREE.Mesh;
      hx: number; hy: number; hz: number;          // home position
      hrx: number; hry: number; hrz: number;       // home rotation
      hsx: number; hsy: number;                    // home scale
      sx: number; sy: number; sz: number;          // slot position (assembled)
      ssx: number; ssy: number;                    // slot scale
      phase: number; amp: number;                  // idle float
      aStart: number;                              // assembly stagger
    };
    const panels: Panel[] = [];

    for (let i = 0; i < PANEL_COUNT; i++) {
      const accent = i % 5 === 0;

      // corridor placement: walls left/right, a few above/below
      const wall = rnd();
      let hx: number, hy: number;
      if (wall < 0.72) {
        const side = rnd() < 0.5 ? -1 : 1;
        hx = side * (X_SPREAD * 0.42 + rnd() * X_SPREAD * 0.58);
        hy = (rnd() - 0.5) * 6.4;
      } else {
        const side = rnd() < 0.5 ? -1 : 1;
        hy = side * (2.8 + rnd() * 2.8);
        hx = (rnd() - 0.5) * X_SPREAD * 1.2;
      }
      const hz = CORRIDOR_NEAR + ((CORRIDOR_FAR - CORRIDOR_NEAR) * i) / PANEL_COUNT + (rnd() - 0.5) * 2.2;

      // texture follows the stage the dolly is narrating at this depth
      const pool = pools[stageOf(hz)];
      const mat = accent ? pool.accent[i % pool.accent.length] : pool.plain[i % pool.plain.length];
      const mesh = new THREE.Mesh(unitPlane, mat);

      const hsx = 2.1 + rnd() * 1.3;
      const hsy = hsx * (1.22 + rnd() * 0.24);
      // angle pages inward like corridor walls, with slight jitter
      const hry = (hx < 0 ? 1 : -1) * (0.18 + rnd() * 0.42);
      const hrx = (hy > 0 ? 1 : -1) * rnd() * 0.16;
      const hrz = (rnd() - 0.5) * 0.14;

      mesh.position.set(hx, hy, hz);
      mesh.rotation.set(hrx, hry, hrz);
      mesh.scale.set(hsx, hsy, 1);
      scene.add(mesh);

      panels.push({
        mesh, hx, hy, hz, hrx, hry, hrz, hsx, hsy,
        sx: 0, sy: 0, sz: SCREEN_Z + (i % 3) * 0.12, ssx: 1, ssy: 1,
        phase: rnd() * Math.PI * 2, amp: 0.1 + rnd() * 0.14,
        aStart: 0.6 + rnd() * 0.16,
      });
    }

    /* the screen: ignite glow plane + hairline frame + center bloom sprite */
    const igniteMat = new THREE.ShaderMaterial({
      vertexShader: IGNITE_VERT,
      fragmentShader: IGNITE_FRAG,
      uniforms: { uTime: { value: 0 }, uIgnite: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowPlane = new THREE.Mesh(unitPlane, igniteMat);
    glowPlane.position.set(0, 0, SCREEN_Z - 0.6);
    scene.add(glowPlane);

    const frameGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5, -0.5, 0),
      new THREE.Vector3(0.5, -0.5, 0),
      new THREE.Vector3(0.5, 0.5, 0),
      new THREE.Vector3(-0.5, 0.5, 0),
    ]);
    const frameMat = new THREE.LineBasicMaterial({ color: VERMILLION, transparent: true, opacity: 0 });
    const screenFrame = new THREE.LineLoop(frameGeo, frameMat);
    screenFrame.position.set(0, 0, SCREEN_Z + 0.05);
    scene.add(screenFrame);

    const bloomTex = new THREE.CanvasTexture(makeGlowSprite());
    bloomTex.colorSpace = THREE.SRGBColorSpace;
    const bloomMat = new THREE.SpriteMaterial({
      map: bloomTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const bloom = new THREE.Sprite(bloomMat);
    bloom.position.set(0, 0, SCREEN_Z + 0.4);
    scene.add(bloom);

    /* drifting dust — one Points cloud, one draw call */
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPos[i * 3] = (rnd() - 0.5) * 18;
      dustPos[i * 3 + 1] = (rnd() - 0.5) * 12;
      dustPos[i * 3 + 2] = CAM_START_Z + 2 - rnd() * 100;
    }
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustTex = new THREE.CanvasTexture(makeDustSprite());
    const dustMat = new THREE.PointsMaterial({
      size: 0.09,
      map: dustTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      sizeAttenuation: true,
      color: 0xece4d6,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    /* ── layout: screen size + assembly slots, derived from viewport ── */
    let screenW = 16;
    let screenH = 9;
    const layoutScreen = () => {
      const dist = Math.abs(SCREEN_Z - CAM_END_Z);
      const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const visW = visH * camera.aspect;
      screenW = Math.min(16, visW * 0.8);
      screenH = (screenW * 9) / 16;
      glowPlane.scale.set(screenW * 1.5, screenH * 1.75, 1);
      screenFrame.scale.set(screenW + 0.24, screenH + 0.24, 1);
      bloom.scale.set(screenW * 1.05, screenW * 1.05, 1);

      // mosaic slots tiling the 16:9 screen
      const cols = mobile ? 6 : 8;
      const rows = Math.ceil(PANEL_COUNT / cols);
      const cw = screenW / cols;
      const ch = screenH / rows;
      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        const cx = i % cols;
        const cy = Math.floor(i / cols);
        p.sx = -screenW / 2 + cw * (cx + 0.5);
        p.sy = screenH / 2 - ch * (cy + 0.5);
        p.ssx = cw * 0.985;
        p.ssy = ch * 0.985;
      }
    };

    /* ── state ── */
    let raf = 0;
    let eased = reduced ? 1 : 0;
    let tiltX = 0, tiltY = 0;       // eased pointer tilt
    let ptX = 0, ptY = 0;           // pointer targets (-1..1)
    let t0 = -1;

    const resize = () => {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      layoutScreen();
    };

    /* compose the world at progress p (no allocations) */
    const apply = (p: number, timeS: number) => {
      const journey = Math.min(1, p / 0.85);
      const j = journey * journey * (3 - 2 * journey); // settle into the premiere
      camera.position.z = CAM_START_Z + (CAM_END_Z - CAM_START_Z) * j;
      camera.position.x = tiltX * 0.7;
      camera.position.y = tiltY * 0.45;
      camera.rotation.x = -tiltY * 0.03;  // ≈ ±1.7°
      camera.rotation.y = -tiltX * 0.035; // ≈ ±2°

      for (let i = 0; i < panels.length; i++) {
        const pn = panels[i];
        const f = smoothstep(pn.aStart, pn.aStart + 0.14, p);
        if (f <= 0) {
          pn.mesh.position.set(
            pn.hx,
            pn.hy + Math.sin(timeS * 0.6 + pn.phase) * pn.amp,
            pn.hz,
          );
          pn.mesh.rotation.set(pn.hrx, pn.hry, pn.hrz + Math.sin(timeS * 0.4 + pn.phase) * 0.012);
          pn.mesh.scale.set(pn.hsx, pn.hsy, 1);
        } else {
          const g = 1 - f;
          const floatY = Math.sin(timeS * 0.6 + pn.phase) * pn.amp * g;
          pn.mesh.position.set(
            pn.hx * g + pn.sx * f,
            (pn.hy + floatY) * g + pn.sy * f,
            pn.hz * g + pn.sz * f,
          );
          pn.mesh.rotation.set(pn.hrx * g, pn.hry * g, pn.hrz * g);
          pn.mesh.scale.set(pn.hsx * g + pn.ssx * f, pn.hsy * g + pn.ssy * f, 1);
        }
      }

      const ignite = smoothstep(0.86, 0.98, p);
      igniteMat.uniforms.uIgnite.value = ignite;
      igniteMat.uniforms.uTime.value = timeS;
      frameMat.opacity = ignite;
      bloomMat.opacity = ignite * 0.42;
      dust.position.z = (timeS * 0.35) % 4;
    };

    const renderFrame = (tMs: number) => {
      if (t0 < 0) t0 = tMs;
      const timeS = (tMs - t0) / 1000;

      // eased scroll progress — never raw
      const track = trackRef?.current;
      if (track) {
        const rect = track.getBoundingClientRect();
        const total = Math.max(1, rect.height - window.innerHeight);
        const raw = Math.min(1, Math.max(0, -rect.top / total));
        eased += (raw - eased) * 0.09;
      }
      tiltX += (ptX - tiltX) * 0.06;
      tiltY += (ptY - tiltY) * 0.06;

      apply(eased, timeS);
      onProgressRef.current?.(eased);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderFrame);
    };

    const onPointerMove = (e: PointerEvent) => {
      ptX = (e.clientX / window.innerWidth) * 2 - 1;
      ptY = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const staticFrame = () => {
      tiltX = tiltY = ptX = ptY = 0;
      eased = 1;
      apply(1, 0.714); // sin(2.2 × 0.714) ≈ 1 → glow at full pulse
      renderer.render(scene, camera);
    };

    const onResize = () => {
      resize();
      if (reduced) staticFrame();
    };

    /* run the loop only while the tab is visible AND the canvas is on
       screen — the corridor sits above several full sections of editorial
       content, so rendering while scrolled past it would burn GPU for
       nothing. Restarting resets the clock so the idle float never jumps. */
    let running = false;
    let onScreen = true;
    const syncLoop = () => {
      const shouldRun = !document.hidden && onScreen;
      if (shouldRun && !running) {
        running = true;
        t0 = -1;
        raf = requestAnimationFrame(renderFrame);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };
    const onVisibility = () => syncLoop();
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            syncLoop();
          });

    resize();

    if (reduced) {
      staticFrame();
      window.addEventListener("resize", onResize);
    } else {
      window.addEventListener("resize", onResize);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("visibilitychange", onVisibility);
      io?.observe(canvas);
      syncLoop();
    }

    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      if (!reduced) {
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("visibilitychange", onVisibility);
      }
      unitPlane.dispose();
      frameGeo.dispose();
      dustGeo.dispose();
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
      igniteMat.dispose();
      frameMat.dispose();
      bloomMat.dispose();
      bloomTex.dispose();
      dustMat.dispose();
      dustTex.dispose();
      renderer.dispose();
    };
  }, [reduced, trackRef]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 h-full w-full ${className}`}
      aria-hidden
    />
  );
}
