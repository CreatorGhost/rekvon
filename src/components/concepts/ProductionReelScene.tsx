"use client";

/* ============================================================================
   ProductionReelScene — concept 03 "The Reel".
   A zoetrope-style film reel (horizontal axis) carrying 11 procedural frames:
   the seven Studio tools + the four service disciplines. Scroll velocity and
   horizontal pointer drag spin it with momentum; on release it snap-eases to
   the nearest frame (critically damped), which "locks": its texture ignites
   with vermillion edges, it scales up, and the host page's dossier panel
   updates via onFrameChange. Left/right arrow keys step frames (a11y), and
   after 4s without input the reel auto-rotates very slowly.

   Discipline (mirrors LumenGrid): SSR-safe (all browser access in useEffect),
   DPR capped at 2, loop paused while document.hidden or offscreen, resize
   aware, full disposal of geometries/materials/textures/renderer on unmount.
   Under reduced motion: ONE static composed frame (locked on frame 1) — no
   rAF loop, no pointer/scroll listeners; arrows + the page's step buttons
   still work by snapping a static re-render.
   ========================================================================== */

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { STUDIO_TOOLS, SERVICES } from "@/lib/site-nav";

/* ── Reel content: 7 tools + 4 pillars, from the real nav data ── */
export type ReelFrame = {
  kind: "Studio tool" | "Service";
  title: string;
  flow: string;
  blurb: string;
  href: string;
};

export const REEL_FRAMES: ReelFrame[] = [
  ...STUDIO_TOOLS.map(
    (t): ReelFrame => ({
      kind: "Studio tool",
      title: t.title,
      flow: t.flow,
      blurb: t.blurb,
      href: t.href,
    }),
  ),
  {
    kind: "Service",
    title: SERVICES[0].title, // Creator Services
    flow: SERVICES[0].items.join(" · "),
    blurb: SERVICES[0].blurb,
    href: SERVICES[0].href,
  },
  {
    kind: "Service",
    title: "AI Studio",
    flow: "Chapter → Episode",
    blurb:
      "A production line in software — reads panels, writes narration, renders anime stills, and voices whole episodes.",
    href: "#tools",
  },
  {
    kind: "Service",
    title: SERVICES[1].title, // Growth & Marketing
    flow: SERVICES[1].items.join(" · "),
    blurb: SERVICES[1].blurb,
    href: SERVICES[1].href,
  },
  {
    kind: "Service",
    title: SERVICES[2].title, // Community & Tech
    flow: SERVICES[2].items.join(" · "),
    blurb: SERVICES[2].blurb,
    href: SERVICES[2].href,
  },
];

/* ── Procedural frame textures (canvas → CanvasTexture) ── */

type Fonts = { display: string; mono: string };

/** Set a canvas font with a safe fallback first (invalid strings are ignored). */
function setFont(
  ctx: CanvasRenderingContext2D,
  weight: string,
  sizePx: number,
  family: string,
  fallback: string,
) {
  ctx.font = `${weight} ${Math.round(sizePx)}px ${fallback}`;
  if (family) ctx.font = `${weight} ${Math.round(sizePx)}px ${family}, ${fallback}`;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

/** Greedy word wrap capped at 2 lines. */
function wrapTwo(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) {
    const rest = lines.slice(1).join(" ");
    return [lines[0], ellipsize(ctx, rest, maxW)];
  }
  return lines;
}

function paintFrame(
  canvas: HTMLCanvasElement,
  frame: ReelFrame,
  index: number,
  total: number,
  active: boolean,
  fonts: Fonts,
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Base: warm near-black with a faint vertical lift.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0e0c0a");
  bg.addColorStop(0.5, "#14100c");
  bg.addColorStop(1, "#0c0a08");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sprocket-hole strips, top + bottom.
  const band = Math.round(h * 0.135);
  ctx.fillStyle = "#060505";
  ctx.fillRect(0, 0, w, band);
  ctx.fillRect(0, h - band, w, band);
  ctx.fillStyle = active ? "rgba(226,54,43,0.55)" : "rgba(236,228,214,0.16)";
  ctx.fillRect(0, band, w, 2);
  ctx.fillRect(0, h - band - 2, w, 2);

  const holes = 9;
  const hw = Math.round(w * 0.05);
  const hh = Math.round(band * 0.5);
  ctx.lineWidth = 2;
  for (let i = 0; i < holes; i++) {
    const cx = ((i + 0.5) / holes) * w - hw / 2;
    for (const cy of [(band - hh) / 2, h - band + (band - hh) / 2]) {
      roundedRect(ctx, cx, cy, hw, hh, 4);
      ctx.fillStyle = "#020202";
      ctx.fill();
      ctx.strokeStyle = active ? "rgba(226,54,43,0.45)" : "rgba(236,228,214,0.2)";
      ctx.stroke();
    }
  }

  // Ghost index numeral, lower right.
  setFont(ctx, "700", h * 0.56, fonts.mono, "ui-monospace, Menlo, monospace");
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = active ? "rgba(226,54,43,0.16)" : "rgba(236,228,214,0.07)";
  ctx.fillText(String(index + 1).padStart(2, "0"), w * 0.965, h - band - h * 0.07);

  // Mono annotation row.
  setFont(ctx, "500", h * 0.046, fonts.mono, "ui-monospace, Menlo, monospace");
  ctx.textAlign = "left";
  ctx.fillStyle = active ? "#e2362b" : "rgba(168,157,140,0.9)";
  ctx.fillText(
    active ? `● NOW SHOWING — ${frame.kind.toUpperCase()}` : frame.kind.toUpperCase(),
    w * 0.045,
    h * 0.235,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(138,129,117,0.95)";
  ctx.fillText(
    `FR ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`,
    w * 0.955,
    h * 0.235,
  );

  // Title in display caps (max 2 lines).
  ctx.textAlign = "left";
  const maxW = w * 0.76;
  let size = h * 0.15;
  setFont(ctx, "800", size, fonts.display, '"Arial Black", Arial, sans-serif');
  let lines = wrapTwo(ctx, frame.title.toUpperCase(), maxW);
  if (lines.length > 1 && lines.some((l) => ctx.measureText(l).width > maxW)) {
    size = h * 0.125;
    setFont(ctx, "800", size, fonts.display, '"Arial Black", Arial, sans-serif');
    lines = wrapTwo(ctx, frame.title.toUpperCase(), maxW);
  }
  ctx.fillStyle = active ? "#f3ece0" : "rgba(236,228,214,0.82)";
  const lh = size * 1.06;
  const baseY = lines.length === 1 ? h * 0.5 : h * 0.435;
  lines.forEach((line, i) => ctx.fillText(line, w * 0.045, baseY + i * lh));

  // Flow line, mono.
  setFont(ctx, "500", h * 0.048, fonts.mono, "ui-monospace, Menlo, monospace");
  ctx.fillStyle = active ? "rgba(226,54,43,0.95)" : "rgba(168,157,140,0.8)";
  ctx.fillText(ellipsize(ctx, frame.flow.toUpperCase(), w * 0.9), w * 0.045, h * 0.745);

  // Faint scanlines over everything.
  ctx.fillStyle = "rgba(4,3,3,0.16)";
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);

  // Edges: bone hairline at rest; vermillion ignition when active.
  if (active) {
    ctx.strokeStyle = "rgba(226,54,43,0.3)";
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = "#e2362b";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else {
    ctx.strokeStyle = "rgba(236,228,214,0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }
}

/** Small radial-gradient glow texture (vermillion family only). */
function makeGlowCanvas(alpha: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, `rgba(226,54,43,${alpha})`);
    g.addColorStop(0.45, `rgba(226,54,43,${alpha * 0.38})`);
    g.addColorStop(1, "rgba(226,54,43,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  return c;
}

/* ── Component ── */

export default function ProductionReelScene({
  reduced,
  onFrameChange,
  onLockChange,
  stepRef,
}: {
  reduced: boolean;
  onFrameChange?: (index: number) => void;
  onLockChange?: (locked: boolean) => void;
  /** Imperative hook for the page's prev/next buttons. */
  stepRef?: { current: ((dir: 1 | -1) => void) | null };
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keep callbacks fresh without re-running the effect.
  const cbFrame = useRef(onFrameChange);
  const cbLock = useRef(onLockChange);
  cbFrame.current = onFrameChange;
  cbLock.current = onLockChange;

  useEffect(() => {
    const mount = mountRef.current;
    const canvas = canvasRef.current;
    if (!mount || !canvas) return;

    let disposed = false;
    const mobile = window.innerWidth < 768;

    /* — Constants — */
    const N = REEL_FRAMES.length; // 11
    const STEPA = (Math.PI * 2) / N;
    const R = 3.05;
    const FRAME_W = 2.95;
    const FRAME_H = 1.58;
    const GROUP_Y = -0.1;
    const FLOOR_Y = GROUP_Y - (R + 0.16) - 0.14;

    /* — Renderer / scene / camera — */
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x0a0908, 1);
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0a0908, 11.5, 19);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);

    /* — Frame textures (normal + ignited variants per frame) — */
    const TEX_W = mobile ? 512 : 768;
    const TEX_H = mobile ? 275 : 412;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const resolveFonts = (): Fonts => {
      const css = getComputedStyle(document.documentElement);
      return {
        display: css.getPropertyValue("--font-bricolage").trim(),
        mono: css.getPropertyValue("--font-geist-mono").trim(),
      };
    };
    const makeTex = (frame: ReelFrame, i: number, active: boolean, fonts: Fonts) => {
      const c = document.createElement("canvas");
      c.width = TEX_W;
      c.height = TEX_H;
      paintFrame(c, frame, i, N, active, fonts);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      return tex;
    };
    let texN: THREE.CanvasTexture[] = [];
    let texA: THREE.CanvasTexture[] = [];
    const buildTextures = () => {
      texN.forEach((t) => t.dispose());
      texA.forEach((t) => t.dispose());
      const fonts = resolveFonts();
      texN = REEL_FRAMES.map((f, i) => makeTex(f, i, false, fonts));
      texA = REEL_FRAMES.map((f, i) => makeTex(f, i, true, fonts));
    };
    buildTextures();

    /* — Reel: 11 frame planes around a horizontal (X) axis — */
    const reel = new THREE.Group();
    reel.position.y = GROUP_Y;
    scene.add(reel);

    const frameGeo = new THREE.PlaneGeometry(FRAME_W, FRAME_H);
    const frameMats: THREE.MeshBasicMaterial[] = [];
    const frameMeshes: THREE.Mesh[] = [];

    // Cheap floor reflection: a mirrored low-opacity clone of the frame planes.
    const mirrorParent = new THREE.Group();
    mirrorParent.position.y = 2 * FLOOR_Y;
    mirrorParent.scale.y = -1;
    scene.add(mirrorParent);
    const mirrorReel = new THREE.Group();
    mirrorReel.position.y = GROUP_Y;
    mirrorParent.add(mirrorReel);
    const mirrorMats: THREE.MeshBasicMaterial[] = [];
    const mirrorMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < N; i++) {
      const a = i * STEPA;
      const mat = new THREE.MeshBasicMaterial({ map: texN[i], side: THREE.DoubleSide });
      mat.color.setScalar(0.58);
      const mesh = new THREE.Mesh(frameGeo, mat);
      mesh.position.set(0, -Math.sin(a) * R, Math.cos(a) * R);
      mesh.rotation.x = a;
      reel.add(mesh);
      frameMats.push(mat);
      frameMeshes.push(mesh);

      const mmat = new THREE.MeshBasicMaterial({
        map: texN[i],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
      });
      const mmesh = new THREE.Mesh(frameGeo, mmat);
      mmesh.position.copy(mesh.position);
      mmesh.rotation.x = a;
      mirrorReel.add(mmesh);
      mirrorMats.push(mmat);
      mirrorMeshes.push(mmesh);
    }

    /* — Drum structure: rims, hub, axle, spokes (lit metal) — */
    const metal = new THREE.MeshStandardMaterial({
      color: 0x18130f,
      metalness: 0.5,
      roughness: 0.45,
    });
    const rimGeo = new THREE.TorusGeometry(R + 0.16, 0.05, 10, mobile ? 48 : 72);
    rimGeo.rotateY(Math.PI / 2);
    const sideX = FRAME_W / 2 + 0.24;
    const rimL = new THREE.Mesh(rimGeo, metal);
    rimL.position.x = -sideX;
    const rimR = new THREE.Mesh(rimGeo, metal);
    rimR.position.x = sideX;
    reel.add(rimL, rimR);

    const hubGeo = new THREE.CylinderGeometry(0.42, 0.42, FRAME_W + 0.9, 24);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, metal);
    reel.add(hub);

    const axleGeo = new THREE.CylinderGeometry(0.07, 0.07, FRAME_W + 2.6, 10);
    axleGeo.rotateZ(Math.PI / 2);
    const axle = new THREE.Mesh(axleGeo, metal);
    axle.position.y = GROUP_Y;
    scene.add(axle);

    const spokeGeo = new THREE.BoxGeometry(0.055, R + 0.1, 0.055);
    const spokes = new THREE.InstancedMesh(spokeGeo, metal, N * 2);
    {
      const dummy = new THREE.Object3D();
      const xAxis = new THREE.Vector3(1, 0, 0);
      let k = 0;
      for (let i = 0; i < N; i++) {
        const a = i * STEPA;
        for (const sx of [-sideX, sideX]) {
          dummy.position.set(sx, -Math.sin(a) * (R * 0.5 + 0.05), Math.cos(a) * (R * 0.5 + 0.05));
          dummy.quaternion.setFromAxisAngle(xAxis, a + Math.PI / 2);
          dummy.updateMatrix();
          spokes.setMatrixAt(k++, dummy.matrix);
        }
      }
      spokes.instanceMatrix.needsUpdate = true;
    }
    reel.add(spokes);

    /* — Staging: warm key spot above, vermillion rim from behind-below — */
    const ambient = new THREE.AmbientLight(0x4a3c30, 1.1);
    scene.add(ambient);
    const key = new THREE.SpotLight(0xffe3c2, 170, 0, 0.6, 0.65, 1.8);
    key.position.set(3.2, 7.6, 5.2);
    key.target.position.set(0, GROUP_Y, 0);
    scene.add(key, key.target);
    const rimLight = new THREE.PointLight(0xe2362b, 80, 0, 1.9);
    rimLight.position.set(0, -4.6, -4.2);
    scene.add(rimLight);

    // Vermillion glow planes: one behind-below (silhouettes the drum), one
    // lying on the floor as the light pool the reflection sits in.
    const glowCanvasA = makeGlowCanvas(0.55);
    const glowTexA = new THREE.CanvasTexture(glowCanvasA);
    glowTexA.colorSpace = THREE.SRGBColorSpace;
    const glowCanvasB = makeGlowCanvas(0.4);
    const glowTexB = new THREE.CanvasTexture(glowCanvasB);
    glowTexB.colorSpace = THREE.SRGBColorSpace;

    const rearGlowGeo = new THREE.PlaneGeometry(11.5, 7);
    const rearGlowMat = new THREE.MeshBasicMaterial({
      map: glowTexA,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.6,
    });
    const rearGlow = new THREE.Mesh(rearGlowGeo, rearGlowMat);
    rearGlow.position.set(0, -2.7, -3.5);
    scene.add(rearGlow);

    const poolGeo = new THREE.PlaneGeometry(10, 5.5);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTexB,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.42,
    });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(0, FLOOR_Y + 0.02, 0.8);
    scene.add(pool);

    /* — Dust: static bone particles in the void — */
    const dustCount = mobile ? 320 : 800;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() * 2 - 1) * 7.5;
      dustPos[i * 3 + 1] = -4 + Math.random() * 8.6;
      dustPos[i * 3 + 2] = -5 + Math.random() * 6.5;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xd6cab8,
      size: 0.025,
      transparent: true,
      opacity: 0.4,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    /* — Interaction state — */
    let rot = 0;
    let rotVel = 0;
    let snapT: number | null = 0; // start locked on frame 1
    let dragging = false;
    let idle = false;
    let lastInputAt = performance.now();
    let activeIdx = -1;
    let locked = false;
    let prevScrollY = window.scrollY;
    let inView = true;
    let raf = 0;
    let tPrev = 0;
    let lastX = 0;
    let lastMoveT = 0;

    const scales = new Float32Array(N).fill(1);
    const tints = new Float32Array(N).fill(0.58);

    const modN = (v: number) => ((v % N) + N) % N;
    const idxFromRot = () => modN(Math.round(-rot / STEPA));

    const setActive = (idx: number) => {
      if (idx === activeIdx) return;
      if (activeIdx >= 0) {
        frameMats[activeIdx].map = texN[activeIdx];
        mirrorMats[activeIdx].map = texN[activeIdx];
      }
      frameMats[idx].map = texA[idx];
      mirrorMats[idx].map = texA[idx];
      activeIdx = idx;
      cbFrame.current?.(idx);
    };
    const setLocked = (v: boolean) => {
      if (v === locked) return;
      locked = v;
      cbLock.current?.(v);
    };

    /* — Static compose (reduced motion + initial paint) — */
    const renderStatic = () => {
      reel.rotation.x = rot;
      mirrorReel.rotation.x = rot;
      const idx = idxFromRot();
      setActive(idx);
      for (let i = 0; i < N; i++) {
        const a = i === idx;
        scales[i] = a ? 1.075 : 1;
        tints[i] = a ? 1 : 0.58;
        frameMeshes[i].scale.set(scales[i], scales[i], 1);
        mirrorMeshes[i].scale.set(scales[i], scales[i], 1);
        frameMats[i].color.setScalar(tints[i]);
      }
      setLocked(true);
      renderer.render(scene, camera);
    };

    /* — Animated loop — */
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, tPrev ? (t - tPrev) / 1000 : 0.016);
      tPrev = t;

      // Scroll velocity input (polled — no listener needed). Gentle deltas
      // never dislodge a locked frame; deliberate scrolling spins the reel.
      const sy = window.scrollY;
      const sd = sy - prevScrollY;
      prevScrollY = sy;
      if (sd !== 0 && inView && (snapT === null || Math.abs(sd) > 1.5)) {
        rotVel = THREE.MathUtils.clamp(rotVel - sd * 0.0048, -5, 5);
        snapT = null;
        idle = false;
        lastInputAt = t;
      }

      if (!dragging) {
        if (idle) {
          rot -= 0.11 * dt; // very slow forward drift
        } else if (snapT !== null) {
          // Critically damped settle onto the nearest frame.
          rot += (snapT - rot) * (1 - Math.exp(-9 * dt));
          if (Math.abs(snapT - rot) < 0.0004) rot = snapT;
          if (t - lastInputAt > 4000) {
            idle = true;
            snapT = null;
          }
        } else {
          // Free spin with friction, then hand off to the snap.
          rot += rotVel * dt;
          rotVel *= Math.exp(-1.9 * dt);
          if (Math.abs(rotVel) < 0.28) {
            rotVel = 0;
            snapT = Math.round(rot / STEPA) * STEPA;
          }
        }
      }

      reel.rotation.x = rot;
      mirrorReel.rotation.x = rot;

      const idx = idxFromRot();
      setActive(idx);
      setLocked(!dragging && !idle && snapT !== null && Math.abs(snapT - rot) < 0.03);

      // Eased scale/tint per frame — the locked frame ignites and steps forward.
      const e = 1 - Math.exp(-9 * dt);
      for (let i = 0; i < N; i++) {
        const a = i === idx;
        const ts = a ? (locked ? 1.075 : 1.02) : 1;
        const tt = a ? 1 : 0.58;
        scales[i] += (ts - scales[i]) * e;
        tints[i] += (tt - tints[i]) * e;
        frameMeshes[i].scale.set(scales[i], scales[i], 1);
        mirrorMeshes[i].scale.set(scales[i], scales[i], 1);
        frameMats[i].color.setScalar(tints[i]);
      }

      renderer.render(scene, camera);
    };

    const syncLoop = () => {
      cancelAnimationFrame(raf);
      if (!disposed && !document.hidden && inView) {
        tPrev = 0;
        prevScrollY = window.scrollY;
        raf = requestAnimationFrame(tick);
      }
    };

    /* — Inputs — */
    const step = (dir: 1 | -1) => {
      lastInputAt = performance.now();
      idle = false;
      rotVel = 0;
      const target = -(Math.round(-rot / STEPA) + dir) * STEPA;
      if (reduced) {
        rot = target;
        renderStatic();
      } else {
        snapT = target;
      }
    };
    if (stepRef) stepRef.current = step;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      }
    };
    mount.addEventListener("keydown", onKeyDown);

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true;
      idle = false;
      snapT = null;
      rotVel = 0;
      lastX = e.clientX;
      lastMoveT = performance.now();
      lastInputAt = lastMoveT;
      mount.setPointerCapture(e.pointerId);
      mount.style.cursor = "grabbing";
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      const dtm = Math.max(8, now - lastMoveT);
      lastMoveT = now;
      const dr = dx * 0.0052;
      rot += dr;
      rotVel = rotVel * 0.6 + (dr / (dtm / 1000)) * 0.4;
      lastInputAt = now;
    };
    const endDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      lastInputAt = performance.now();
      if (mount.hasPointerCapture(e.pointerId)) mount.releasePointerCapture(e.pointerId);
      mount.style.cursor = "grab";
      rotVel = THREE.MathUtils.clamp(rotVel, -5, 5);
      if (Math.abs(rotVel) < 0.4) {
        rotVel = 0;
        snapT = Math.round(rot / STEPA) * STEPA;
      }
    };

    const onResize = () => {
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Pull back on narrow stages so the active frame always fits with margin.
      const half = THREE.MathUtils.degToRad(camera.fov / 2);
      const needZ = 3.6 / (2 * Math.tan(half) * camera.aspect) + R;
      camera.position.set(0, 1.35, Math.max(10.4, needZ));
      camera.lookAt(0, -0.55, 0);
      camera.updateProjectionMatrix();
      if (reduced) renderStatic();
    };

    const onVisibility = () => syncLoop();

    /* — Init — */
    onResize();
    window.addEventListener("resize", onResize);
    renderStatic(); // first composed paint (also the only paint when reduced)

    // Re-rasterize frame text once the real site fonts are ready.
    let fontsDone = false;
    document.fonts?.ready.then(() => {
      if (disposed || fontsDone) return;
      fontsDone = true;
      buildTextures();
      for (let i = 0; i < N; i++) {
        const tex = i === activeIdx ? texA[i] : texN[i];
        frameMats[i].map = tex;
        mirrorMats[i].map = tex;
      }
      if (reduced) renderStatic();
    });

    let io: IntersectionObserver | null = null;
    if (!reduced) {
      mount.style.cursor = "grab";
      mount.addEventListener("pointerdown", onPointerDown);
      mount.addEventListener("pointermove", onPointerMove);
      mount.addEventListener("pointerup", endDrag);
      mount.addEventListener("pointercancel", endDrag);
      document.addEventListener("visibilitychange", onVisibility);
      io = new IntersectionObserver(
        ([entry]) => {
          inView = entry.isIntersecting;
          syncLoop();
        },
        { threshold: 0.02 },
      );
      io.observe(mount);
      syncLoop();
    }

    /* — Cleanup — */
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      mount.removeEventListener("keydown", onKeyDown);
      mount.removeEventListener("pointerdown", onPointerDown);
      mount.removeEventListener("pointermove", onPointerMove);
      mount.removeEventListener("pointerup", endDrag);
      mount.removeEventListener("pointercancel", endDrag);
      mount.style.cursor = "";
      if (stepRef) stepRef.current = null;

      frameGeo.dispose();
      rimGeo.dispose();
      hubGeo.dispose();
      axleGeo.dispose();
      spokeGeo.dispose();
      spokes.dispose();
      dustGeo.dispose();
      rearGlowGeo.dispose();
      poolGeo.dispose();
      frameMats.forEach((m) => m.dispose());
      mirrorMats.forEach((m) => m.dispose());
      metal.dispose();
      dustMat.dispose();
      rearGlowMat.dispose();
      poolMat.dispose();
      texN.forEach((t) => t.dispose());
      texA.forEach((t) => t.dispose());
      glowTexA.dispose();
      glowTexB.dispose();
      key.dispose();
      rimLight.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return (
    <div
      ref={mountRef}
      tabIndex={0}
      role="application"
      aria-label="Production reel. Use the left and right arrow keys to change frames."
      className="absolute inset-0 touch-pan-y select-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
    </div>
  );
}
