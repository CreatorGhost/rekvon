"use client";

/* ============================================================================
   StudioFloorScene — Concept 05 "The Floor".

   An isometric production line on a dark studio floor. Five station machines
   (READ → WRITE → VOICE → RENDER → PUBLISH) sit along a conveyor; a glowing
   story artifact travels the line as the host page scrolls, transforming at
   each station: a tumbling bone "page stack" → vermillion energy at WRITE →
   orbiting ember sparks at VOICE → a crisp framed plane at RENDER → a premiere
   beacon lifting off at PUBLISH. The orthographic camera tracks the artifact
   laterally; the active station brightens while the rest idle dim in fog.

   Lifecycle discipline (matches LumenGrid): SSR-safe (all three/window access
   inside useEffect), DPR capped at 2, loop paused while the tab is hidden or
   the canvas offscreen, every geometry/material/texture and the renderer
   disposed on unmount. Under reduced motion it composes ONE static overview
   frame (all five stations lit) and only listens for resize.

   Driven by `progress` — a mutable ref holding the eased scroll target in
   station space (0 = READ … 4 = PUBLISH). The scene lerps toward it each
   frame, so motion is always eased, never raw scroll.
   ========================================================================== */

import * as THREE from "three";
import { useEffect, useRef } from "react";

const INK = 0x0a0908;
const BONE = 0xece4d6;
const RED = 0xe2362b;
const EMBER = 0xff6a3d;

const SPACING = 8;
const STATION_X = (i: number) => (i - 2) * SPACING;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

type StationUpdate = (t: number, dt: number, a: number) => void;

const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/* Warm dark screen with a vermillion sweep band + faint ember scanlines.
   uActive drives overall glow so idle stations stay near-black. */
const SCREEN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uActive;
varying vec2 vUv;
void main() {
  vec3 base  = vec3(0.055, 0.045, 0.040);
  vec3 red   = vec3(0.886, 0.212, 0.169);
  vec3 ember = vec3(1.000, 0.416, 0.239);
  float scan  = 0.5 + 0.5 * sin(vUv.y * 90.0 - uTime * 3.0);
  float sweep = fract(uTime * 0.16);
  float band  = smoothstep(0.22, 0.0, abs(vUv.y - sweep));
  float edge  = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x)
              * smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
  float glow = 0.10 + 0.90 * uActive;
  vec3 col = base
    + red   * band * 0.55 * glow * edge
    + ember * scan * 0.05 * glow
    + red   * 0.05 * glow;
  gl_FragColor = vec4(col, 1.0);
}`;

export default function StudioFloorScene({
  progress,
  reduced,
  className = "",
}: {
  /** Target position in station space, 0 (READ) … 4 (PUBLISH). Read each frame. */
  progress: { current: number };
  reduced: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let w = host.clientWidth || 1;
    let h = host.clientHeight || 1;
    const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
    const lowDetail = w < 768;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(dpr());
    renderer.setSize(w, h);
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(INK);
    scene.fog = new THREE.Fog(INK, 24, 58);

    /* ── Camera: orthographic isometric ── */
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 140);
    const setFrustum = () => {
      const aspect = w / h;
      const view = aspect < 0.8 ? 7.4 : 6.4;
      camera.left = -view * aspect;
      camera.right = view * aspect;
      camera.top = view;
      camera.bottom = -view;
      camera.updateProjectionMatrix();
    };
    setFrustum();
    camera.zoom = 0.8;

    /* ── Lights (machines use emissive accents; lighting stays minimal) ── */
    const hemi = new THREE.HemisphereLight(0x8a8175, INK, 0.55);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(BONE, 1.0);
    dir.position.set(6, 10, 4);
    scene.add(dir);

    /* ── Textures (all tracked for disposal) ── */
    const textures: THREE.Texture[] = [];

    const makeGridTexture = () => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      if (g) {
        g.fillStyle = "#0a0908";
        g.fillRect(0, 0, 256, 256);
        g.lineWidth = 1;
        g.strokeStyle = "rgba(236,228,214,0.06)";
        for (let i = 1; i < 4; i++) {
          const v = (i / 4) * 256 + 0.5;
          g.beginPath();
          g.moveTo(v, 0);
          g.lineTo(v, 256);
          g.moveTo(0, v);
          g.lineTo(256, v);
          g.stroke();
        }
        g.strokeStyle = "rgba(236,228,214,0.16)";
        g.strokeRect(0.5, 0.5, 255, 255);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(30, 18);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
      return tex;
    };

    const makeGlowTexture = () => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d");
      if (g) {
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.25, "rgba(255,160,110,0.8)");
        grad.addColorStop(0.6, "rgba(226,54,43,0.28)");
        grad.addColorStop(1, "rgba(226,54,43,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
      return tex;
    };

    const makeGlyphTexture = () => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 256;
      const g = c.getContext("2d");
      if (g) {
        g.fillStyle = "#0c0a08";
        g.fillRect(0, 0, 128, 256);
        let y = 10;
        while (y < 248) {
          let x = 10;
          const segs = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < segs && x < 108; i++) {
            const wSeg = 12 + Math.random() * 40;
            g.fillStyle =
              Math.random() < 0.16 ? "rgba(226,54,43,0.9)" : "rgba(236,228,214,0.55)";
            g.fillRect(x, y, Math.min(wSeg, 116 - x), 3);
            x += wSeg + 8;
          }
          y += 9;
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
      return tex;
    };

    const glowTex = makeGlowTexture();

    /* ── Shared materials / colors ── */
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1f1a14,
      roughness: 0.85,
      metalness: 0.2,
    });
    const boneHairC = new THREE.Color(0x8a8175);
    const redC = new THREE.Color(RED);
    const boneC = new THREE.Color(BONE);

    /* ── Floor: emissive grid plane fading into fog ── */
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 72),
      new THREE.MeshBasicMaterial({ map: makeGridTexture() }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    /* ── Conveyor: twin rails + an energized center strip ── */
    const railGeo = new THREE.BoxGeometry(42, 0.06, 0.1);
    const railMat = new THREE.MeshBasicMaterial({ color: 0x3a342c });
    for (const z of [-0.6, 0.6]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(0, 0.12, z);
      scene.add(rail);
    }
    const stripMat = new THREE.MeshBasicMaterial({
      color: RED,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(42, 0.08), stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.015;
    scene.add(strip);

    /* ── Station pads + status rings (ring warms red when active) ── */
    const padGeo = new THREE.CylinderGeometry(1.7, 1.9, 0.18, 28);
    const ringGeo = new THREE.TorusGeometry(1.95, 0.02, 6, lowDetail ? 32 : 48);
    const ringMats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 5; i++) {
      const pad = new THREE.Mesh(padGeo, chassisMat);
      pad.position.set(STATION_X(i), 0.09, 0);
      scene.add(pad);
      const rm = new THREE.MeshBasicMaterial({
        color: 0x8a8175,
        transparent: true,
        opacity: 0.14,
      });
      const ring = new THREE.Mesh(ringGeo, rm);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(STATION_X(i), 0.2, 0);
      scene.add(ring);
      ringMats.push(rm);
    }

    /* ════════════════════════ STATIONS ════════════════════════ */

    /* RD-01 READ — lectern with floating pages, slowly leafing. */
    const buildRead = (x: number): StationUpdate => {
      const grp = new THREE.Group();
      grp.position.x = x;
      scene.add(grp);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.0, 0.24), chassisMat);
      post.position.y = 0.68;
      grp.add(post);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.85), chassisMat);
      desk.position.y = 1.22;
      desk.rotation.x = -0.42;
      grp.add(desk);
      const pagesMat = new THREE.MeshBasicMaterial({
        color: 0xd8cdbb,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      });
      const pageGeo = new THREE.PlaneGeometry(0.62, 0.45);
      const pages: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const pg = new THREE.Mesh(pageGeo, pagesMat);
        pg.position.set(i * 0.06 - 0.06, 1.6 + i * 0.17, 0);
        pg.rotation.x = -0.5;
        grp.add(pg);
        pages.push(pg);
      }
      return (t, _dt, a) => {
        for (let i = 0; i < pages.length; i++) {
          pages[i].rotation.x =
            -0.5 + Math.sin(t * (0.8 + i * 0.13) + i * 2.1) * (0.12 + a * 0.22);
          pages[i].position.y = 1.6 + i * 0.17 + Math.sin(t * 1.1 + i) * 0.03 * (1 + a);
        }
        pagesMat.opacity = 0.4 + a * 0.5;
      };
    };

    /* WR-02 WRITE — monolith slab with scrolling glyph lines. */
    const buildWrite = (x: number): StationUpdate => {
      const grp = new THREE.Group();
      grp.position.x = x;
      scene.add(grp);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.45), chassisMat);
      slab.position.y = 1.33;
      grp.add(slab);
      const glyphTex = makeGlyphTexture();
      const glyphMat = new THREE.MeshBasicMaterial({
        map: glyphTex,
        transparent: true,
        opacity: 0.3,
      });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.95), glyphMat);
      front.position.set(0, 1.33, 0.23);
      grp.add(front);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.95), glyphMat);
      side.position.set(0.755, 1.33, 0);
      side.rotation.y = Math.PI / 2;
      grp.add(side);
      return (_t, dt, a) => {
        glyphTex.offset.y = (glyphTex.offset.y - dt * (0.05 + a * 0.22)) % 1;
        glyphMat.opacity = 0.28 + a * 0.7;
      };
    };

    /* VO-03 VOICE — a ring of vertical bars animating like a meter. */
    const buildVoice = (x: number): StationUpdate => {
      const grp = new THREE.Group();
      grp.position.x = x;
      scene.add(grp);
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.7, 0.3, 20),
        chassisMat,
      );
      pedestal.position.y = 0.33;
      grp.add(pedestal);
      const barGeo = new THREE.BoxGeometry(0.11, 1, 0.11);
      barGeo.translate(0, 0.5, 0); // grow from the floor
      const barsMat = new THREE.MeshStandardMaterial({
        color: 0x241e17,
        roughness: 0.7,
        metalness: 0.1,
        emissive: RED,
        emissiveIntensity: 0.25,
      });
      const N = lowDetail ? 8 : 12;
      const bars: THREE.Mesh[] = [];
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2;
        const bar = new THREE.Mesh(barGeo, barsMat);
        bar.position.set(Math.cos(ang) * 0.95, 0.18, Math.sin(ang) * 0.95);
        grp.add(bar);
        bars.push(bar);
      }
      return (t, _dt, a) => {
        for (let i = 0; i < bars.length; i++) {
          const ph = t * 3.4 + i * 0.93;
          bars[i].scale.y =
            0.3 + (0.5 + 0.5 * Math.sin(ph + Math.sin(t * 0.9 + i * 0.5))) * (0.45 + a * 1.05);
        }
        barsMat.emissiveIntensity = 0.22 + a * 1.5;
      };
    };

    /* RN-04 RENDER — gantry frame around a shader-shimmer screen. */
    const buildRender = (x: number): StationUpdate => {
      const grp = new THREE.Group();
      grp.position.x = x;
      scene.add(grp);
      const postGeo = new THREE.BoxGeometry(0.16, 2.0, 0.16);
      for (const px of [-1.15, 1.15]) {
        const post = new THREE.Mesh(postGeo, chassisMat);
        post.position.set(px, 1.18, 0);
        grp.add(post);
      }
      const beamTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.16), chassisMat);
      beamTop.position.y = 2.26;
      grp.add(beamTop);
      const screenMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uActive: { value: 0 } },
        vertexShader: SCREEN_VERT,
        fragmentShader: SCREEN_FRAG,
        side: THREE.DoubleSide,
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.02), screenMat);
      screen.position.y = 1.25;
      grp.add(screen);
      return (t, _dt, a) => {
        screenMat.uniforms.uTime.value = t;
        screenMat.uniforms.uActive.value = a;
      };
    };

    /* PB-05 PUBLISH — beacon tower emitting expanding torus rings. */
    const buildPublish = (x: number): StationUpdate => {
      const grp = new THREE.Group();
      grp.position.x = x;
      scene.add(grp);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.5, 20), chassisMat);
      base.position.y = 0.43;
      grp.add(base);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.0, 10), chassisMat);
      mast.position.y = 1.68;
      grp.add(mast);
      const tipMat = new THREE.MeshBasicMaterial({
        color: EMBER,
        transparent: true,
        opacity: 0.55,
      });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), tipMat);
      tip.position.y = 2.75;
      grp.add(tip);
      const ringGeoP = new THREE.TorusGeometry(0.55, 0.018, 6, lowDetail ? 28 : 40);
      const ringMatsP: THREE.MeshBasicMaterial[] = [];
      const rings: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const rm = new THREE.MeshBasicMaterial({
          color: RED,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeoP, rm);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.55, 0);
        ring.position.x = 0;
        grp.add(ring);
        rings.push(ring);
        ringMatsP.push(rm);
      }
      return (t, _dt, a) => {
        for (let i = 0; i < rings.length; i++) {
          const ph = (t * 0.35 + i / rings.length) % 1;
          const sc = 0.4 + ph * 3.2;
          rings[i].scale.set(sc, sc, 1);
          ringMatsP[i].opacity = (1 - ph) * (0.08 + a * 0.5);
        }
        tip.scale.setScalar(1 + Math.sin(t * 4.2) * 0.18 * (0.3 + a));
        tipMat.opacity = 0.35 + a * 0.65;
      };
    };

    const stations: StationUpdate[] = [
      buildRead(STATION_X(0)),
      buildWrite(STATION_X(1)),
      buildVoice(STATION_X(2)),
      buildRender(STATION_X(3)),
      buildPublish(STATION_X(4)),
    ];

    /* ════════════════════════ THE STORY CORE ════════════════════════ */
    const core = new THREE.Group();
    core.position.set(STATION_X(0), 1.3, 0);
    scene.add(core);

    // Phase 0–2: a tumbling stack of bone "pages" that gains vermillion energy.
    const cube = new THREE.Group();
    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0xd8cdbb,
      emissive: BONE,
      emissiveIntensity: 0.3,
      roughness: 0.55,
      metalness: 0.05,
    });
    const slabGeo = new THREE.BoxGeometry(0.55, 0.115, 0.55);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(slabGeo, cubeMat);
      s.position.y = -0.21 + i * 0.14;
      s.rotation.y = i * 0.16 - 0.2;
      cube.add(s);
    }
    cube.rotation.set(0.42, 0.6, 0.08);
    core.add(cube);

    // Phase 2: orbiting ember sparks (single points cloud — one draw call).
    const sparkCount = lowDetail ? 36 : 72;
    const sparkPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const r = 0.55 + Math.random() * 0.35;
      sparkPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sparkPos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      sparkPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    const sparksMat = new THREE.PointsMaterial({
      color: EMBER,
      size: 3.5 * dpr(),
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparks = new THREE.Points(sparkGeo, sparksMat);
    sparks.visible = false;
    core.add(sparks);

    // Phase 3: the resolved frame — bone border + shimmering inner plane.
    const frame = new THREE.Group();
    const frameBorderMat = new THREE.MeshBasicMaterial({ color: BONE });
    const hbarGeo = new THREE.BoxGeometry(1.16, 0.05, 0.05);
    const vbarGeo = new THREE.BoxGeometry(0.05, 0.7, 0.05);
    for (const y of [0.325, -0.325]) {
      const bar = new THREE.Mesh(hbarGeo, frameBorderMat);
      bar.position.y = y;
      frame.add(bar);
    }
    for (const fx of [-0.555, 0.555]) {
      const bar = new THREE.Mesh(vbarGeo, frameBorderMat);
      bar.position.x = fx;
      frame.add(bar);
    }
    const frameShader = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uActive: { value: 0 } },
      vertexShader: SCREEN_VERT,
      fragmentShader: SCREEN_FRAG,
      side: THREE.DoubleSide,
    });
    const framePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.6), frameShader);
    frame.add(framePlane);
    frame.visible = false;
    frame.rotation.y = Math.PI / 4;
    core.add(frame);

    // Phase 4: premiere beacon — additive orb sprite + light beam.
    const orbMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: EMBER,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orb = new THREE.Sprite(orbMat);
    orb.scale.setScalar(1.4);
    orb.visible = false;
    core.add(orb);
    const beamMat = new THREE.MeshBasicMaterial({
      color: RED,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 3.4, 10, 1, true), beamMat);
    beam.position.y = -0.6;
    beam.visible = false;
    core.add(beam);

    // Vermillion pool of light under the artifact + the light it casts.
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: RED,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(STATION_X(0), 0.02, 0);
    scene.add(pool);
    const coreLight = new THREE.PointLight(RED, 2, 10, 1.8);
    core.add(coreLight);

    /* ════════════════════════ WORLD UPDATE ════════════════════════ */
    /* `s` is the eased position in station space. Returns the liftoff phase
       so the camera can tilt with the beacon. `forceAll` lights every station
       for the reduced-motion overview. */
    const updateWorld = (t: number, dt: number, s: number, forceAll: boolean) => {
      for (let i = 0; i < stations.length; i++) {
        const a = forceAll ? 1 : clamp01(1 - Math.abs(s - i) * 0.9);
        stations[i](t, dt, a);
        ringMats[i].color.lerpColors(boneHairC, redC, a);
        ringMats[i].opacity = 0.14 + a * 0.5;
      }

      // Transformation phases (E energy · SP sparks · F frame · B beacon).
      const E = smooth(0.55, 1.05, s);
      const SP = forceAll ? 1 : smooth(1.5, 1.95, s) * (1 - smooth(2.5, 2.95, s));
      const F = forceAll ? 0 : smooth(2.55, 3.05, s);
      const B = forceAll ? 0 : smooth(3.5, 3.95, s);

      const coreX = (s - 2) * SPACING;
      const baseY = 1.3 + Math.sin(t * 1.4) * 0.07;
      core.position.x = coreX;
      core.position.y = baseY + B * 1.5;

      // Page stack: tumbles, warms to red, crossfades out as the frame resolves.
      const cs = Math.max(0.0001, 1 - F);
      cube.scale.setScalar(cs);
      cube.visible = F < 0.995;
      cube.rotation.x += dt * (0.5 + E * 0.9) * (1 - F);
      cube.rotation.y += dt * (0.7 + E * 1.1) * (1 - F);
      cubeMat.emissive.lerpColors(boneC, redC, E);
      cubeMat.emissiveIntensity = 0.3 + E * 1.0;

      // Ember sparks orbit between VOICE and RENDER.
      sparks.visible = SP > 0.01;
      sparksMat.opacity = SP * 0.95;
      sparks.rotation.y += dt * 2.2;
      sparks.rotation.x = Math.sin(t * 0.9) * 0.35;

      // The frame resolves at RENDER, then yields to the beacon at PUBLISH.
      const fs = Math.max(0.0001, F * (1 - B * 0.6));
      frame.visible = F > 0.01;
      frame.scale.setScalar(fs);
      frame.rotation.y = Math.PI / 4 + (1 - F) * 1.4;
      frameShader.uniforms.uTime.value = t;
      frameShader.uniforms.uActive.value = F;

      // Premiere beacon lifts off.
      orb.visible = B > 0.01;
      orbMat.opacity = B;
      orb.scale.setScalar(1.2 + B * 0.6 + Math.sin(t * 5) * 0.08 * B);
      beam.visible = B > 0.01;
      beamMat.opacity = B * 0.4;

      coreLight.intensity = 2 + E * 5 + B * 4;
      pool.position.x = coreX;
      poolMat.opacity = 0.16 + E * 0.4 + B * 0.3;
      pool.scale.setScalar(1 + E * 0.5 + B * 0.8);

      return B;
    };

    /* ════════════════════════ LOOP / STATIC ════════════════════════ */
    let raf = 0;
    let t = 0;
    let sEased = 0;
    let last = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      const k = 1 - Math.exp(-4.2 * dt); // frame-rate independent ease
      const target = Math.min(4, Math.max(0, progress.current));
      sEased += (target - sEased) * k;

      const B = updateWorld(t, dt, sEased, false);

      // Camera tracks the core; pulled back for the hero, tightens on the line,
      // eases out again for the liftoff.
      const coreX = (sEased - 2) * SPACING;
      const zoomT = 0.8 + 0.2 * smooth(0, 0.6, sEased) - 0.12 * smooth(3.4, 4, sEased);
      camera.zoom += (zoomT - camera.zoom) * k;
      camera.updateProjectionMatrix();
      camera.position.set(coreX + 13, 11.6, 13);
      camera.lookAt(coreX, 1.05 + B * 0.9, 0);

      renderer.render(scene, camera);
    };

    // One static, fully-composed overview: all five stations lit, the core
    // energized mid-line. No loop, no listeners beyond resize.
    const renderStatic = () => {
      updateWorld(1.7, 0, 2, true);
      const aspect = w / h;
      const view = aspect < 0.8 ? 7.4 : 6.4;
      camera.zoom = Math.min(0.52, (view * aspect) / 19);
      camera.updateProjectionMatrix();
      camera.position.set(12.5, 11.6, 13);
      camera.lookAt(0, 0.7, 0);
      renderer.render(scene, camera);
    };

    const onResize = () => {
      w = host.clientWidth || 1;
      h = host.clientHeight || 1;
      renderer.setPixelRatio(dpr());
      renderer.setSize(w, h);
      setFrustum();
      if (reduced) renderStatic();
    };

    const dispose = () => {
      scene.traverse((obj) => {
        const o = obj as unknown as {
          geometry?: THREE.BufferGeometry;
          material?: THREE.Material | THREE.Material[];
        };
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose();
      });
      for (const tx of textures) tx.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };

    if (reduced) {
      renderStatic();
      window.addEventListener("resize", onResize);
      return () => {
        window.removeEventListener("resize", onResize);
        dispose();
      };
    }

    // Pause while hidden or offscreen; resume cleanly (dt clamped via `last`).
    let inView = true;
    const restart = () => {
      cancelAnimationFrame(raf);
      if (inView && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const onVisibility = () => restart();
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      restart();
    });
    io.observe(host);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      dispose();
    };
  }, [progress, reduced]);

  return (
    <div ref={hostRef} className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden />
  );
}
