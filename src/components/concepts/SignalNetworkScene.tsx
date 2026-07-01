"use client";

/* ============================================================================
   SignalNetworkScene — Concept 04 "The Signal".
   The studio as a living network: 4 pillar HUBS (wireframe icosahedra with a
   vermillion core glow) + 7 tool SATELLITES (bone octahedra) hand-placed on a
   loose sphere, wired with quadratic-bezier hairlines. Additive vermillion
   pulses travel the curves continuously — the work, visibly flowing. A static
   dust shell + FogExp2 give depth. Camera: slow auto-orbit + pointer parallax,
   and three scroll-eased stages (wide → AI Studio hub → pulse traffic) driven
   by the host page through `progress` (a mutable ref, read per frame — never a
   raw scroll value).

   Discipline (mirrors LumenGrid): SSR-safe (all THREE/window work in
   useEffect), DPR capped at 2, paused while document.hidden OR offscreen,
   resize-aware, full disposal on unmount. Under reduced motion it renders ONE
   static composed frame (wide stage, pulses frozen mid-curve) with only a
   resize listener. Color discipline: bone structure; vermillion ONLY for
   pulses and hub cores.
   ========================================================================== */

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { STUDIO_TOOLS } from "@/lib/site-nav";

/* — Plain data only at module scope (no THREE/window access) — */

const HUBS: { title: string; line: string; pos: [number, number, number] }[] = [
  {
    title: "Creator Services",
    line: "Editing, channel management, strategy, thumbnails — the human studio.",
    pos: [-2.6, 1.15, 0.3],
  },
  {
    title: "AI Studio",
    line: "The production hub. Scripts, voices, and frames — a line in software.",
    pos: [1.6, 0.55, 1.1],
  },
  {
    title: "Growth & Marketing",
    line: "PR, paid promotion, SEO, analytics — distribution that compounds.",
    pos: [2.3, -1.0, -1.6],
  },
  {
    title: "Community & Tech",
    line: "Discord, bots, web development, tech support — the audience layer.",
    pos: [-1.7, -1.35, -1.2],
  },
];

/* One position per STUDIO_TOOLS entry, in order. */
const TOOL_POS: [number, number, number][] = [
  [0.4, 1.95, 1.9], // Panel Script Writer
  [2.95, 1.7, 0.2], // Video Creator
  [3.35, 0.15, 1.9], // YouTube Creator
  [1.1, -0.75, 2.65], // Audio Generator
  [2.45, 1.0, -1.95], // Image Generator
  [0.2, -1.95, 1.6], // Top 10 Generator
  [-0.95, 0.9, 2.35], // Research
];

/* Node indices: hubs 0–3, tools 4–10 (STUDIO_TOOLS order).
   Hubs interconnect; every tool feeds the AI Studio hub (1); a few tools also
   hand off to the service pillar that consumes their output. */
const EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
  [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1],
  [6, 2], // YouTube Creator → Growth
  [9, 2], // Top 10 Generator → Growth
  [7, 0], // Audio Generator → Creator Services (edit bay)
  [10, 0], // Research → Creator Services (strategy)
];

export default function SignalNetworkScene({
  reduced,
  progress,
}: {
  reduced: boolean;
  /** Scroll progress 0..1 across the three stages; read per frame, eased internally. */
  progress: { current: number };
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const cardKindRef = useRef<HTMLParagraphElement | null>(null);
  const cardTitleRef = useRef<HTMLParagraphElement | null>(null);
  const cardLineRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const card = cardRef.current;
    const cardKind = cardKindRef.current;
    const cardTitle = cardTitleRef.current;
    const cardLine = cardLineRef.current;

    const isMobile = window.innerWidth < 768;
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x0a0908, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0908, 0.05);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 80);

    const group = new THREE.Group();
    scene.add(group);

    /* Everything that owns GPU memory is registered here and disposed once. */
    const disposables: { dispose: () => void }[] = [];

    /* — Radial glow textures (canvas-generated; colors baked, fully in the
         red family so ember only ever appears inside a red gradient) — */
    const makeGlow = (stops: [number, string][], size: number) => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [o, col] of stops) grad.addColorStop(o, col);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      const tex = new THREE.CanvasTexture(c);
      disposables.push(tex);
      return tex;
    };
    const hubGlowTex = makeGlow(
      [
        [0, "rgba(255,106,61,0.85)"],
        [0.22, "rgba(226,54,43,0.5)"],
        [0.55, "rgba(226,54,43,0.14)"],
        [1, "rgba(226,54,43,0)"],
      ],
      128,
    );
    const pulseTex = makeGlow(
      [
        [0, "rgba(255,234,222,1)"],
        [0.22, "rgba(255,106,61,0.9)"],
        [0.5, "rgba(226,54,43,0.5)"],
        [1, "rgba(226,54,43,0)"],
      ],
      64,
    );

    /* — Node data (hubs then tools; indices match EDGES) — */
    const nodeInfos = [
      ...HUBS.map((h) => ({ kind: "Pillar", title: h.title, line: h.line })),
      ...STUDIO_TOOLS.map((t) => ({ kind: "Studio tool", title: t.title, line: t.flow })),
    ];
    const nodePositions = [
      ...HUBS.map((h) => new THREE.Vector3(...h.pos)),
      ...TOOL_POS.map((p) => new THREE.Vector3(...p)),
    ];

    /* — Hubs: shared wireframe icosahedron + vermillion core sprite — */
    const hubGeo = new THREE.IcosahedronGeometry(0.55, 1);
    const hubWire = new THREE.WireframeGeometry(hubGeo);
    const hubMat = new THREE.LineBasicMaterial({
      color: 0xd9cfc0,
      transparent: true,
      opacity: 0.42,
    });
    const glowMat = new THREE.SpriteMaterial({
      map: hubGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.9,
    });
    disposables.push(hubGeo, hubWire, hubMat, glowMat);
    const hubMeshes: THREE.LineSegments[] = [];
    for (let i = 0; i < HUBS.length; i++) {
      const m = new THREE.LineSegments(hubWire, hubMat);
      m.position.copy(nodePositions[i]);
      m.rotation.set(i * 0.7, i * 1.3, 0);
      group.add(m);
      hubMeshes.push(m);
      const s = new THREE.Sprite(glowMat);
      s.scale.setScalar(i === 1 ? 2.2 : 1.55); // AI Studio reads as the busiest hub
      s.position.copy(nodePositions[i]);
      group.add(s);
    }

    /* — Satellites: small solid bone octahedra — */
    const satGeo = new THREE.OctahedronGeometry(0.16, 0);
    const satMat = new THREE.MeshBasicMaterial({ color: 0xcfc4b2 });
    disposables.push(satGeo, satMat);
    const satMeshes: THREE.Mesh[] = [];
    for (let i = HUBS.length; i < nodePositions.length; i++) {
      const m = new THREE.Mesh(satGeo, satMat);
      m.position.copy(nodePositions[i]);
      m.rotation.set(i * 0.9, i * 0.5, 0);
      group.add(m);
      satMeshes.push(m);
    }

    /* — Invisible raycast proxies (spheres are reliable hit targets) — */
    const proxyGeo = new THREE.SphereGeometry(1, 8, 8);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    disposables.push(proxyGeo, proxyMat);
    const proxies: THREE.Mesh[] = [];
    nodePositions.forEach((p, i) => {
      const m = new THREE.Mesh(proxyGeo, proxyMat);
      m.scale.setScalar(i < HUBS.length ? 0.78 : 0.38);
      m.position.copy(p);
      m.userData.nodeIndex = i;
      group.add(m);
      proxies.push(m);
    });

    /* — Connections: all 17 bezier curves merged into ONE LineSegments — */
    const SAMPLES = isMobile ? 14 : 24;
    const curves: THREE.QuadraticBezierCurve3[] = [];
    const segPositions: number[] = [];
    for (const [a, b] of EDGES) {
      const pa = nodePositions[a];
      const pb = nodePositions[b];
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const dir = mid.clone();
      if (dir.lengthSq() < 0.09) dir.set(0, 1, 0); // near-center chord: bow upward
      dir.normalize().multiplyScalar(0.7);
      const curve = new THREE.QuadraticBezierCurve3(pa.clone(), mid.add(dir), pb.clone());
      curves.push(curve);
      const pts = curve.getPoints(SAMPLES);
      for (let i = 0; i < pts.length - 1; i++) {
        segPositions.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xece4d6,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    disposables.push(lineGeo, lineMat);
    group.add(new THREE.LineSegments(lineGeo, lineMat));

    /* — Pulses: one Points cloud, positions rewritten in place each frame — */
    const PER_CURVE = isMobile ? 1 : 2;
    const pulses: { curve: number; period: number; offset: number }[] = [];
    for (let c = 0; c < curves.length; c++) {
      for (let k = 0; k < PER_CURVE; k++) {
        pulses.push({ curve: c, period: 4.5 + Math.random() * 4.5, offset: Math.random() * 9 });
      }
    }
    const pulseArr = new Float32Array(pulses.length * 3);
    const pulseGeo = new THREE.BufferGeometry();
    const pulseAttr = new THREE.BufferAttribute(pulseArr, 3);
    pulseAttr.setUsage(THREE.DynamicDrawUsage);
    pulseGeo.setAttribute("position", pulseAttr);
    const pulseMat = new THREE.PointsMaterial({
      map: pulseTex,
      size: isMobile ? 0.13 : 0.16,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    disposables.push(pulseGeo, pulseMat);
    group.add(new THREE.Points(pulseGeo, pulseMat));

    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const tmpPulse = new THREE.Vector3();
    const updatePulses = (tSec: number) => {
      for (let i = 0; i < pulses.length; i++) {
        const p = pulses[i];
        const ph = ((tSec + p.offset) % p.period) / p.period;
        curves[p.curve].getPoint(easeInOut(ph), tmpPulse);
        pulseArr[i * 3] = tmpPulse.x;
        pulseArr[i * 3 + 1] = tmpPulse.y;
        pulseArr[i * 3 + 2] = tmpPulse.z;
      }
      pulseAttr.needsUpdate = true;
    };

    /* — Background dust: static bone points in a loose shell — */
    const DUST = isMobile ? 600 : 1500;
    const dustArr = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      const r = 4.5 + Math.random() * 8.5;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dustArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      dustArr[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      dustArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustArr, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x8a8175,
      size: 0.035,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      sizeAttenuation: true,
    });
    disposables.push(dustGeo, dustMat);
    scene.add(new THREE.Points(dustGeo, dustMat));

    /* — Camera choreography: three keys, scroll lerped, never raw — */
    const K0pos = new THREE.Vector3(0, 0.5, 10.6);
    const K0look = new THREE.Vector3(0, 0, 0);
    const K1off = new THREE.Vector3(2.3, 1.3, 3.4); // offset from the AI hub's world position
    const K2pos = new THREE.Vector3(0.4, 0.15, 4.1);
    const K2look = new THREE.Vector3(0.9, 0.3, 0.4);
    const smooth = (t: number) => t * t * (3 - 2 * t);

    let scrollEased = 0;
    let groupRot = 0;
    const par = { x: 0, y: 0, tx: 0, ty: 0 };
    const aiWorld = new THREE.Vector3();
    const k1pos = new THREE.Vector3();
    const posT = new THREE.Vector3();
    const lookT = new THREE.Vector3();
    const lookCur = new THREE.Vector3();
    const tmpHover = new THREE.Vector3();

    /* — Sizing — */
    let w = 1;
    let h = 1;
    const resize = () => {
      w = wrap.clientWidth || 1;
      h = wrap.clientHeight || 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    /* ───────────────────────── Reduced motion ─────────────────────────
       One static composed frame: wide stage, pulses frozen mid-curve. */
    const cleanupCore = () => {
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
    if (reduced) {
      group.rotation.y = 0.55;
      for (let i = 0; i < pulses.length; i++) {
        curves[pulses[i].curve].getPoint(easeInOut((i * 0.37 + 0.18) % 1), tmpPulse);
        pulseArr[i * 3] = tmpPulse.x;
        pulseArr[i * 3 + 1] = tmpPulse.y;
        pulseArr[i * 3 + 2] = tmpPulse.z;
      }
      pulseAttr.needsUpdate = true;
      camera.position.copy(K0pos);
      camera.lookAt(K0look);
      renderer.render(scene, camera);
      const onResizeStatic = () => {
        resize();
        renderer.render(scene, camera);
      };
      window.addEventListener("resize", onResizeStatic);
      return () => {
        window.removeEventListener("resize", onResizeStatic);
        cleanupCore();
      };
    }

    /* ───────────────────────── Live scene ───────────────────────── */
    updatePulses(0); // valid positions before the first frame

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pointerIn = false;
    let hovered = -1;

    const onPointerMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
      const y = r.height > 0 ? (e.clientY - r.top) / r.height : 0.5;
      pointerIn = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      ndc.set(x * 2 - 1, -(y * 2 - 1));
      par.tx = Math.max(-1, Math.min(1, x * 2 - 1));
      par.ty = Math.max(-1, Math.min(1, y * 2 - 1));
    };

    const setHover = (idx: number) => {
      hovered = idx;
      if (idx >= 0) {
        const info = nodeInfos[idx];
        if (cardKind) cardKind.textContent = info.kind;
        if (cardTitle) cardTitle.textContent = info.title;
        if (cardLine) cardLine.textContent = info.line;
        if (card) card.style.display = "block";
        canvas.style.cursor = "pointer";
      } else {
        if (card) card.style.display = "none";
        canvas.style.cursor = "";
      }
    };

    let raf = 0;
    let running = false;
    let onScreen = true;
    let last = 0;

    const frame = (tMs: number) => {
      const dt = Math.min(0.05, (tMs - last) / 1000) || 0;
      last = tMs;
      const tSec = tMs / 1000;

      // Auto-orbit (~30s/rev), calmed as the camera moves into the traffic.
      scrollEased += (progress.current - scrollEased) * 0.06;
      groupRot += dt * 0.21 * (1 - 0.45 * Math.min(1, scrollEased * 1.4));
      group.rotation.y = groupRot;
      for (const m of hubMeshes) {
        m.rotation.y += dt * 0.1;
        m.rotation.x += dt * 0.04;
      }
      for (const m of satMeshes) m.rotation.y += dt * 0.25;

      // Stage interpolation: K0 → K1 (AI hub, tracked in world space) → K2.
      hubMeshes[1].getWorldPosition(aiWorld);
      k1pos.copy(aiWorld).add(K1off);
      const u = Math.min(2, Math.max(0, scrollEased * 2));
      if (u <= 1) {
        const f = smooth(u);
        posT.lerpVectors(K0pos, k1pos, f);
        lookT.lerpVectors(K0look, aiWorld, f);
      } else {
        const f = smooth(u - 1);
        posT.lerpVectors(k1pos, K2pos, f);
        lookT.lerpVectors(aiWorld, K2look, f);
      }
      // Gentle pointer parallax, eased separately.
      par.x += (par.tx - par.x) * 0.04;
      par.y += (par.ty - par.y) * 0.04;
      posT.x += par.x * 0.55;
      posT.y -= par.y * 0.35;
      camera.position.copy(posT);
      lookCur.lerp(lookT, 0.08);
      camera.lookAt(lookCur);

      updatePulses(tSec);

      // Hover raycast → positioned DOM label card.
      if (finePointer && pointerIn) {
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(proxies, false);
        const idx = hits.length > 0 ? (hits[0].object.userData.nodeIndex as number) : -1;
        if (idx !== hovered) setHover(idx);
        if (hovered >= 0 && card) {
          proxies[hovered].getWorldPosition(tmpHover).project(camera);
          const sx = (tmpHover.x * 0.5 + 0.5) * w;
          const sy = (-tmpHover.y * 0.5 + 0.5) * h;
          const cx = Math.min(w - 264, Math.max(8, sx + 18));
          const cy = Math.min(h - 120, Math.max(8, sy - 14));
          card.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px)`;
        }
      } else if (hovered >= 0) {
        setHover(-1);
      }

      renderer.render(scene, camera);
      if (running) raf = requestAnimationFrame(frame);
    };

    const setRunning = () => {
      const should = !document.hidden && onScreen;
      if (should && !running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };

    const onResize = () => resize();
    const onVisibility = () => setRunning();
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      setRunning();
    });
    io.observe(wrap);

    camera.position.copy(K0pos);
    lookCur.copy(K0look);
    camera.lookAt(lookCur);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    setRunning();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanupCore();
    };
  }, [reduced, progress]);

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
      {/* Hover label card — positioned from the render loop, no React churn */}
      <div
        ref={cardRef}
        className="pointer-events-none absolute left-0 top-0 z-20 w-60 border border-line-2 bg-ink/90 px-4 py-3.5"
        style={{ display: "none" }}
        aria-hidden
      >
        <p ref={cardKindRef} className="kicker !text-[0.5625rem] !text-red" />
        <p ref={cardTitleRef} className="mt-1.5 font-display text-sm font-bold text-bone" />
        <p ref={cardLineRef} className="mt-1 text-xs leading-relaxed text-bone-dim" />
      </div>
    </div>
  );
}
