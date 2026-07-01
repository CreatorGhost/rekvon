"use client";

/* ============================================================================
   InkParticlesScene — concept 02 "Ink & Light".

   ONE THREE.Points cloud (~50k desktop / ~16k mobile) that morphs through the
   four states of REKVON's production pipeline as the chapters scroll past:

     A. OPEN BOOK   (source)   — two slanted text-row pages around a spine seam
     B. WAVEFORM    (voice)    — layered sine harmonics with amplitude clusters
     C. FILM FRAME  (frame)    — 16:9 outline, sprocket holes, scanline rows
     D. PLAY MARK   (premiere) — filled play triangle with radiating emphasis

   All four targets are seeded procedural Float32 attributes (A lives in the
   built-in `position`; B/C/D are extra vec3 attributes). A scroll-driven
   uniform blends A→B→C→D in the vertex shader with a cubic ease per segment;
   a transition-energy uniform adds curl-ish drift and heats particles
   bone → vermillion → ember, settling back to calm bone at rest. The pointer
   adds a gentle repulsion within a small radius. Single draw call, additive
   blending, soft round sprites via smoothstep alpha — no textures, no assets.

   Scroll mapping: the morph target derives from `chaptersRef` (four stacked
   full-viewport chapters); the whole canvas fades out as `hostRef` (hero +
   chapters region) scrolls past, and rendering is skipped while invisible.

   Lifecycle matches LumenGrid's discipline: SSR-safe (all browser/THREE work
   inside useEffect), DPR capped at 2, loop paused while document.hidden,
   every listener removed and geometry/material/renderer disposed on unmount.
   Reduced motion renders ONE static composed frame of target A and keeps only
   a resize listener.
   ========================================================================== */

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";

/* ── Seeded RNG (mulberry32) — every shape is reproducible, no assets ── */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── A. OPEN BOOK — two slanted pages of particle text-rows + spine seam ── */
function genBook(out: Float32Array, count: number, seed: number, ox: number, s: number) {
  const rnd = mulberry32(seed);
  const ROWS = 24;
  const pageW = 4.5;
  const pageH = 6.2;
  const lineGap = (pageH - 1.0) / ROWS;
  // Seeded per-row line lengths → paragraph rhythm (some rows end short).
  const rowLen: number[][] = [[], []];
  for (let sd = 0; sd < 2; sd++) {
    for (let r = 0; r < ROWS; r++) {
      rowLen[sd].push(rnd() < 0.14 ? 0.3 + rnd() * 0.3 : 0.62 + rnd() * 0.38);
    }
  }
  // Slight tilt around x so the book reads dimensional, not flat.
  const cosT = Math.cos(-0.16);
  const sinT = Math.sin(-0.16);
  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number;
    if (rnd() < 0.055) {
      // Spine seam.
      x = (rnd() - 0.5) * 0.1;
      y = (rnd() - 0.5) * pageH;
      z = -1.15 + (rnd() - 0.5) * 0.1;
    } else {
      const sd = rnd() < 0.5 ? 0 : 1;
      const row = Math.floor(rnd() * ROWS);
      const u = rnd() * rowLen[sd][row];
      const px = 0.5 + u * (pageW - 0.7);
      x = (sd === 0 ? -1 : 1) * px;
      y = pageH / 2 - 0.6 - row * lineGap + (rnd() - 0.5) * 0.06;
      // Pages open toward the viewer (shallow V): outer edges lift in z and
      // droop slightly in y.
      const edge = px / pageW;
      z = -1.15 + Math.pow(edge, 0.85) * 2.2 + (rnd() - 0.5) * 0.1;
      y -= edge * 0.55;
    }
    const ty = y * cosT - z * sinT;
    const tz = y * sinT + z * cosT;
    out[i * 3] = x * s + ox;
    out[i * 3 + 1] = ty * s;
    out[i * 3 + 2] = tz * s;
  }
}

/* ── B. WAVEFORM — layered sine harmonics, amplitude clusters, z-extruded ── */
function genWave(out: Float32Array, count: number, seed: number, ox: number, s: number) {
  const rnd = mulberry32(seed);
  const W = 8.4;
  const k = [0.55 + rnd() * 0.25, 1.25 + rnd() * 0.4, 2.5 + rnd() * 0.7];
  const ph = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283];
  // Amplitude clusters — gaussian bumps along x (the "loud" passages).
  const NB = 4;
  const bc: number[] = [];
  const bw: number[] = [];
  const ba: number[] = [];
  for (let b = 0; b < NB; b++) {
    bc.push(-W * 0.8 + ((b + 0.5) / NB) * W * 1.6 + (rnd() - 0.5) * 1.6);
    bw.push(1.1 + rnd() * 1.5);
    ba.push(1.0 + rnd() * 1.5);
  }
  const LAYERS = 6;
  const env = (x: number, l: number) => {
    let a = 0.3;
    for (let b = 0; b < NB; b++) {
      const d = (x - bc[b]) / bw[b];
      a += ba[b] * Math.exp(-d * d);
    }
    const harm =
      0.6 * Math.sin(k[0] * x + ph[0] + l * 0.45) +
      0.3 * Math.sin(k[1] * x + ph[1] + l * 0.3) +
      0.18 * Math.sin(k[2] * x + ph[2]);
    return Math.min(3.6, a * (0.55 + 0.45 * Math.abs(harm)));
  };
  for (let i = 0; i < count; i++) {
    const l = Math.floor(rnd() * LAYERS);
    const x = -W + rnd() * 2 * W;
    const e = env(x, l);
    let y: number;
    if (rnd() < 0.07) {
      y = (rnd() - 0.5) * 0.08; // faint centerline
    } else {
      const u = 2 * rnd() - 1;
      y = e * Math.sign(u) * Math.pow(Math.abs(u), 0.62); // edge-biased fill
    }
    const z = (l - (LAYERS - 1) / 2) * 0.55 + (rnd() - 0.5) * 0.3;
    out[i * 3] = x * s + ox;
    out[i * 3 + 1] = y * s;
    out[i * 3 + 2] = z * s;
  }
}

/* ── C. FILM FRAME — 16:9 double-rail outline, sprocket holes, scanlines ── */
function genFrame(out: Float32Array, count: number, seed: number, ox: number, s: number) {
  const rnd = mulberry32(seed);
  const HW = 6.6;
  const HH = (HW * 9) / 16;
  const perim = 4 * HW + 4 * HH;
  const HOLES = 8;
  for (let i = 0; i < count; i++) {
    let x: number;
    let y: number;
    let z = (rnd() - 0.5) * 0.16;
    const r = rnd();
    if (r < 0.5) {
      // Frame outline, two rails for weight.
      const rail = rnd() < 0.5 ? 0 : 0.16;
      const t = rnd() * perim;
      const wseg = 2 * HW;
      const hseg = 2 * HH;
      if (t < wseg) {
        x = -HW + t;
        y = HH + rail;
      } else if (t < wseg + hseg) {
        x = HW + rail;
        y = HH - (t - wseg);
      } else if (t < 2 * wseg + hseg) {
        x = HW - (t - wseg - hseg);
        y = -HH - rail;
      } else {
        x = -HW - rail;
        y = -HH + (t - 2 * wseg - hseg);
      }
      x += (rnd() - 0.5) * 0.05;
      y += (rnd() - 0.5) * 0.05;
    } else if (r < 0.72) {
      // Sprocket-hole clusters along top/bottom edges.
      const top = rnd() < 0.5;
      const idx = Math.floor(rnd() * HOLES);
      const cx = -HW + (idx + 0.5) * ((2 * HW) / HOLES);
      const cy = (top ? 1 : -1) * (HH + 0.62);
      const ang = rnd() * Math.PI * 2;
      const rad = 0.17 + rnd() * 0.09;
      x = cx + Math.cos(ang) * rad * 1.25;
      y = cy + Math.sin(ang) * rad;
    } else {
      // Scanline rows inside the frame.
      const ROWS = 11;
      const row = Math.floor(rnd() * ROWS);
      y = -HH + 0.55 + row * ((2 * HH - 1.1) / (ROWS - 1)) + (rnd() - 0.5) * 0.04;
      x = -HW + 0.5 + rnd() * (2 * HW - 1.0);
      z = -0.18 + (rnd() - 0.5) * 0.1;
    }
    out[i * 3] = x * s + ox;
    out[i * 3 + 1] = y * s;
    out[i * 3 + 2] = z * s;
  }
}

/* ── D. PLAY MARK — bold filled triangle + radiating emphasis particles ── */
function genPlay(out: Float32Array, count: number, seed: number, ox: number, s: number) {
  const rnd = mulberry32(seed);
  const Ax = -3.1, Ay = 4.0;
  const Bx = -3.1, By = -4.0;
  const Cx = 4.9, Cy = 0;
  const RAYS = 22;
  for (let i = 0; i < count; i++) {
    const r = rnd();
    let x: number;
    let y: number;
    let z = (rnd() - 0.5) * 0.7;
    if (r < 0.7) {
      // Uniform fill via barycentric sampling.
      const r1 = Math.sqrt(rnd());
      const r2 = rnd();
      x = (1 - r1) * Ax + r1 * (1 - r2) * Bx + r1 * r2 * Cx;
      y = (1 - r1) * Ay + r1 * (1 - r2) * By + r1 * r2 * Cy;
    } else if (r < 0.86) {
      // Edge emphasis — crisp silhouette.
      const e = Math.floor(rnd() * 3);
      const t = rnd();
      if (e === 0) {
        x = Ax + (Bx - Ax) * t;
        y = Ay + (By - Ay) * t;
      } else if (e === 1) {
        x = Bx + (Cx - Bx) * t;
        y = By + (Cy - By) * t;
      } else {
        x = Cx + (Ax - Cx) * t;
        y = Cy + (Ay - Cy) * t;
      }
      x += (rnd() - 0.5) * 0.08;
      y += (rnd() - 0.5) * 0.08;
    } else {
      // Radiating rays — the premiere flare (density falls with radius).
      const ray = Math.floor(rnd() * RAYS);
      const ang = (ray / RAYS) * Math.PI * 2 + 0.07;
      const rad = 5.2 + Math.pow(rnd(), 1.7) * 4.6;
      x = Math.cos(ang) * rad * 1.06 + 0.4;
      y = Math.sin(ang) * rad;
      z = (rnd() - 0.5) * 0.5;
    }
    out[i * 3] = x * s + ox;
    out[i * 3 + 1] = y * s;
    out[i * 3 + 2] = z * s;
  }
}

/* ── Shaders ── */
const VERT = /* glsl */ `
  uniform float uMorph;          // 0..3 across A→B→C→D (eased on CPU)
  uniform float uEnergy;         // transition energy 0..1 (drives drift + heat)
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3  uPointer;        // pointer projected to the z=0 plane
  uniform float uPointerStrength;
  uniform vec3  uBone;
  uniform vec3  uVerm;
  uniform vec3  uEmber;

  attribute vec3 positionB;
  attribute vec3 positionC;
  attribute vec3 positionD;
  attribute float aSeed;
  attribute float aSize;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // Per-particle morph stagger — only during transitions, so the cloud
    // tears apart organically yet always settles exactly on target.
    float stagger = (aSeed - 0.5) * 0.55 * smoothstep(0.0, 0.3, uEnergy);
    float seg = clamp(uMorph + stagger, 0.0, 3.0);

    // Sequential cubic blends A→B→C→D (branch-free).
    vec3 p = position;
    p = mix(p, positionB, smoothstep(0.0, 1.0, seg));
    p = mix(p, positionC, smoothstep(1.0, 2.0, seg));
    p = mix(p, positionD, smoothstep(2.0, 3.0, seg));

    // Perpetual low-amplitude breathing — the cloud never freezes.
    float s1 = aSeed * 43.7;
    p += vec3(
      sin(uTime * 0.62 + s1),
      cos(uTime * 0.51 + s1 * 1.7),
      sin(uTime * 0.73 + s1 * 2.3)
    ) * 0.045;

    // Curl-ish drift while morphing (cheap trig field, divergence-poor).
    vec3 drift = vec3(
      sin(p.y * 0.85 + uTime * 1.6 + s1) + sin(p.z * 1.2 + uTime * 1.2 + s1 * 0.5),
      sin(p.z * 0.95 + uTime * 1.8 + s1 * 1.3) + sin(p.x * 0.65 + uTime * 1.1),
      sin(p.x * 1.05 + uTime * 1.4 + s1 * 2.1) + sin(p.y * 0.9 + uTime * 1.5)
    );
    p += drift * uEnergy * 0.9;

    // Pointer: gentle repulsion within a small radius.
    vec3 toP = p - uPointer;
    float pd = length(toP);
    float infl = (1.0 - smoothstep(0.0, 3.4, pd)) * uPointerStrength;
    p += (toP / max(pd, 0.001)) * infl * 1.1;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(
      aSize * uSize * uPixelRatio * (34.0 / -mv.z) * (1.0 + uEnergy * 0.6),
      1.0
    );

    // Heat: calm bone at rest → vermillion → ember at transition peaks.
    float heat = uEnergy * (0.4 + 0.6 * fract(aSeed * 7.31)) + infl * 0.5;
    vec3 col = mix(uBone, uVerm, smoothstep(0.06, 0.55, heat));
    col = mix(col, uEmber, smoothstep(0.55, 0.95, heat));
    vColor = col;
    vAlpha = 0.3 + 0.45 * fract(aSeed * 13.77);
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // Soft round sprite — smoothstep falloff, squared for a tender core.
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.04, d);
    a *= a;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;

export default function InkParticlesScene({
  reduced,
  hostRef,
  chaptersRef,
}: {
  reduced: boolean;
  /** The hero + chapters region — the canvas fades out as it scrolls past. */
  hostRef: RefObject<HTMLDivElement | null>;
  /** The four stacked full-viewport chapters — drives the morph (0..3). */
  chaptersRef: RefObject<HTMLDivElement | null>;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const host = hostRef.current;
    const chapters = chaptersRef.current;
    if (!canvas || !wrap || !host || !chapters) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // No WebGL — the page is fully legible without the scene.
      return;
    }

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 1, 120);
    camera.position.set(0, 0, 30);
    camera.updateMatrixWorld();

    // Particle budget — fixed at mount (16k under ~768px, 50k otherwise).
    const isMobile = w < 768;
    const COUNT = isMobile ? 16000 : 50000;

    // Shape scale + editorial x-offset, derived from the visible frustum width
    // so no target ever clips. Offsets alternate sides per chapter (copy left →
    // shape right, and vice versa); centered on small screens.
    const layout = () => {
      const halfW = Math.tan(THREE.MathUtils.degToRad(22.5)) * 30 * (w / h);
      const desktop = w >= 1024;
      const scale = desktop
        ? Math.min(1.35, (halfW - 1) / 11.2)
        : Math.min(1.3, (halfW - 0.8) / 8.6);
      return { scale, ox: desktop ? 2.6 * scale : 0 };
    };
    let L = layout();

    const posA = new Float32Array(COUNT * 3);
    const posB = new Float32Array(COUNT * 3);
    const posC = new Float32Array(COUNT * 3);
    const posD = new Float32Array(COUNT * 3);
    const buildTargets = () => {
      genBook(posA, COUNT, 101, L.ox, L.scale); //  A — copy left  → shape right
      genWave(posB, COUNT, 202, -L.ox, L.scale); // B — copy right → shape left
      genFrame(posC, COUNT, 303, L.ox, L.scale); // C — copy left  → shape right
      genPlay(posD, COUNT, 404, -L.ox, L.scale); // D — copy right → shape left
    };
    buildTargets();

    const seeds = new Float32Array(COUNT);
    const sizes = new Float32Array(COUNT);
    const rnd = mulberry32(777);
    for (let i = 0; i < COUNT; i++) {
      seeds[i] = rnd();
      // ~2% oversized emphasis particles for sparkle.
      sizes[i] = rnd() < 0.02 ? 2.2 + rnd() * 1.4 : 0.6 + rnd() * 1.1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posA, 3));
    geo.setAttribute("positionB", new THREE.BufferAttribute(posB, 3));
    geo.setAttribute("positionC", new THREE.BufferAttribute(posC, 3));
    geo.setAttribute("positionD", new THREE.BufferAttribute(posD, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 60);

    const uniforms = {
      uMorph: { value: 0 },
      uEnergy: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: isMobile ? 1.45 : 1.1 },
      uPixelRatio: { value: dpr },
      uPointer: { value: new THREE.Vector3(0, 0, 50) },
      uPointerStrength: { value: 0 },
      uBone: { value: new THREE.Color("#ece4d6") },
      uVerm: { value: new THREE.Color("#e2362b") },
      uEmber: { value: new THREE.Color("#ff6a3d") },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);

    /* ── Animation state (lerped toward scroll-derived targets — never raw) ── */
    let raf = 0;
    let last = 0;
    let time = 0;
    let morph = 0;
    let energy = 0;
    let fade = 1;
    let lastFadeSet = -1;
    let px = w / 2;
    let py = h / 2;
    let lastPointerAt = -1e9;
    let pStrength = 0;

    // Preallocated scratch — zero per-frame allocations in the loop.
    const ndc = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const pTarget = new THREE.Vector3(0, 0, 0);

    const sstep = (e0: number, e1: number, x: number) => {
      const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };

    const renderStatic = () => {
      uniforms.uMorph.value = 0;
      uniforms.uEnergy.value = 0;
      uniforms.uTime.value = 2.0;
      uniforms.uPointerStrength.value = 0;
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
    };

    const tick = (tNow: number) => {
      raf = requestAnimationFrame(tick);
      const dt = last === 0 ? 0.016 : Math.min(0.05, (tNow - last) / 1000);
      last = tNow;
      time += dt;

      // Scroll-derived targets (plateau at each chapter, transition mid-scroll).
      const chRect = chapters.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      const chH = Math.max(1, chRect.height / 4);
      const rawM = THREE.MathUtils.clamp(-chRect.top / chH, 0, 3);
      const fl = Math.floor(rawM);
      const mTarget = Math.min(3, fl + sstep(0.14, 0.86, rawM - fl));
      const fadeT = THREE.MathUtils.clamp((hostRect.bottom - h * 0.38) / (h * 0.42), 0, 1);

      // Eased interpolation (exponential damping, frame-rate independent).
      const kM = 1 - Math.exp(-dt * 3.2);
      const prevMorph = morph;
      morph += (mTarget - morph) * kM;

      // Transition energy = morph velocity — fast attack, slow cool-down.
      const vel = Math.abs(morph - prevMorph) / Math.max(dt, 1e-4);
      const eTarget = Math.min(1, vel * 1.4);
      energy += (eTarget - energy) * (1 - Math.exp(-dt * (eTarget > energy ? 10 : 2.4)));

      fade += (fadeT - fade) * (1 - Math.exp(-dt * 7));
      if (Math.abs(fade - lastFadeSet) > 0.004) {
        wrap.style.opacity = fade.toFixed(3);
        lastFadeSet = fade;
      }

      // Pointer → world point on the z=0 plane (gentle, decays when idle).
      const freshPointer = tNow - lastPointerAt < 2600;
      pStrength += ((freshPointer ? 1 : 0) - pStrength) * (1 - Math.exp(-dt * 5));
      if (freshPointer) {
        ndc.set((px / w) * 2 - 1, -((py / h) * 2 - 1), 0.5);
        dir.copy(ndc).unproject(camera).sub(camera.position).normalize();
        const tPlane = -camera.position.z / Math.min(dir.z, -1e-4);
        pTarget.copy(camera.position).addScaledVector(dir, tPlane);
      }
      uniforms.uPointer.value.lerp(pTarget, 1 - Math.exp(-dt * 8));
      uniforms.uPointerStrength.value = pStrength;

      // Tiny parallax tilt toward the pointer.
      const rx = freshPointer ? -(py / h - 0.5) * 0.06 : 0;
      const ry = freshPointer ? (px / w - 0.5) * 0.08 : 0;
      points.rotation.x += (rx - points.rotation.x) * kM;
      points.rotation.y += (ry - points.rotation.y) * kM;

      uniforms.uMorph.value = morph;
      uniforms.uEnergy.value = energy;
      uniforms.uTime.value = time;

      // Skip GPU work entirely while the canvas is faded out below the story.
      if (fade > 0.015) renderer.render(scene, camera);
    };

    const onPointerMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      lastPointerAt = performance.now();
    };

    const onResize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      uniforms.uPixelRatio.value = dpr;
      // Re-bake targets only when composition meaningfully changes
      // (orientation flip / breakpoint cross) — particle count stays fixed.
      const L2 = layout();
      if (Math.abs(L2.scale - L.scale) / L.scale > 0.12 || Math.abs(L2.ox - L.ox) > 0.5) {
        L = L2;
        buildTargets();
        geo.getAttribute("position").needsUpdate = true;
        geo.getAttribute("positionB").needsUpdate = true;
        geo.getAttribute("positionC").needsUpdate = true;
        geo.getAttribute("positionD").needsUpdate = true;
      }
      if (reduced) renderStatic();
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = 0; // avoid a dt spike after a hidden stretch
        raf = requestAnimationFrame(tick);
      }
    };

    if (reduced) {
      // One static composed frame of target A — no loop, no extra listeners.
      renderStatic();
      window.addEventListener("resize", onResize);
      return () => {
        window.removeEventListener("resize", onResize);
        geo.dispose();
        mat.dispose();
        renderer.dispose();
      };
    }

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    };
  }, [reduced, hostRef, chaptersRef]);

  return (
    <div ref={wrapRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden>
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden />
    </div>
  );
}
