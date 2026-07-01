"use client";

/* ============================================================================
   REKVON homepage — "The Corridor".

   The hero is a 450vh pinned dolly shot (EmberCorridorScene): the camera
   travels a corridor of procedural manhwa pages that assemble into one
   igniting 16:9 screen — the route every chapter takes through the studio,
   told in a single camera move. HUD annotations (timecode, reel label,
   stage notes) are choreographed to eased scroll progress and updated
   imperatively, so nothing re-renders per frame.

   Under reduced motion the assembled, ignited screen becomes a static hero
   and the journey collapses into a stacked stage strip. Every section below
   the journey is the site's established content system: marquee, positioning,
   the pinned pillar reel, the studio grid (#studio), proof, closer.
   ========================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowDown,
  Play,
  Clapperboard,
  Cpu,
  TrendingUp,
  MessageSquare,
} from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import Marquee from "@/components/site/Marquee";
import MagneticButton from "@/components/site/MagneticButton";
import LumenCard from "@/components/site/LumenCard";
import EmberCorridorScene from "@/components/site/EmberCorridorScene";
import Reveal from "@/components/Reveal";
import { STUDIO_TOOLS } from "@/lib/site-nav";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/* ── Pillars ── */
const PILLARS = [
  {
    num: "01",
    title: "Creator Services",
    label: "For YouTubers & creators",
    desc: "Editors, channel managers, and strategists who live in anime and manhwa. We run the parts of the channel you'd rather not.",
    items: ["Video Editing", "Channel Management", "Content Strategy", "Thumbnail Design"],
    href: "/services/creators",
    icon: Clapperboard,
  },
  {
    num: "02",
    title: "AI Studio",
    label: "AI-native production",
    desc: "A production line in software — reads panels, writes narration, generates anime stills, and voices the whole episode. Days of work, done in an afternoon.",
    items: ["Script Writing", "Voiceover", "Anime Images", "Panel Narration"],
    href: "#studio",
    icon: Cpu,
  },
  {
    num: "03",
    title: "Growth & Marketing",
    label: "Scale the channel",
    desc: "Distribution, SEO, and paid promotion built on what actually moves retention and reach — not vanity metrics.",
    items: ["PR Campaigns", "Paid Promotion", "SEO", "Analytics"],
    href: "/services/growth",
    icon: TrendingUp,
  },
  {
    num: "04",
    title: "Community & Tech",
    label: "Build & connect",
    desc: "Discord servers, custom bots, and the engineering to ship whatever the channel needs next — from a landing page to a full tool.",
    items: ["Discord Setup", "Bot Development", "Web Development", "Tech Support"],
    href: "/services/community",
    icon: MessageSquare,
  },
];

const MARQUEE = [
  "Manhwa Recaps",
  "Hindi Narrations",
  "Cinematic Voiceovers",
  "Anime Visuals",
  "Channel Growth",
  "Web Novel Narration",
  "Community & Tech",
];

/* the four stages the dolly passes through */
const STAGES = [
  { num: "01", label: "SOURCE", line: "A raw chapter — panels, gutters, ink." },
  { num: "02", label: "SCRIPT", line: "Read, rewritten, paced for retention." },
  { num: "03", label: "VOICE", line: "44 cinematic voices, cast to fit the story." },
  { num: "04", label: "PREMIERE", line: "One screen. Millions watching." },
];

/* ── choreography math (pure, SSR-safe) ── */
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// fade-in/out window across [a, b]
const win = (p: number, a: number, b: number) =>
  smoothstep(a, a + 0.05, p) * (1 - smoothstep(b - 0.05, b, p));

const BAR_H = "clamp(36px,6vh,72px)";
// The TOP cinematic bar doubles as the fixed header's backdrop, so it must track
// the nav's fixed height (MarketingNav uses h-[76px]) — never 6vh. When it scaled
// with viewport height it shrank below the 76px nav row on shorter/zoomed windows
// (and as the mobile URL bar toggled dvh), so the wordmark, links and the
// "Start a project" CTA spilled out beneath the bar's hairline. Keep it fixed.
const NAV_H = "76px"; // must equal MarketingNav's h-[76px]

/* annotation visibility windows along the dolly (hoisted out of the
   per-frame onProgress hot path — no allocations per rendered frame) */
const ANN_WINDOWS: readonly (readonly [number, number])[] = [
  [0.08, 0.28],
  [0.32, 0.52],
  [0.55, 0.74],
];

const fadeEl = (el: HTMLElement | null, o: number, dy = 16) => {
  if (!el) return;
  el.style.opacity = o.toFixed(3);
  el.style.transform = `translateY(${((1 - o) * dy).toFixed(1)}px)`;
};

export default function Home() {
  const reduced = useReducedMotion();
  // The corridor dolly runs on EVERY platform — phones included. The scene
  // already scales down for mobile (fewer panels/dust, wider FOV). We only
  // drop to the static hero when the user has explicitly asked for reduced
  // motion; never purely because the screen is small.
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />
      <main id="main-content">
        {reduced ? <StaticHero /> : <Journey />}
        {reduced && <StageStrip />}
        <section className="border-y border-line bg-ink/60 py-7">
          <Marquee items={MARQUEE} duration={42} />
        </section>
        <Positioning />
        <Pillars reduced={reduced} />
        <Studio />
        <Proof />
        <Closer />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ════════════════════════ THE PINNED CORRIDOR ════════════════════════ */
function Journey() {
  const trackRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const cueRef = useRef<HTMLDivElement | null>(null);
  const payoffRef = useRef<HTMLDivElement | null>(null);
  const reelRef = useRef<HTMLSpanElement | null>(null);
  const annRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastReel = useRef("");

  // Imperative HUD choreography — runs once per rendered frame with the
  // scene's eased progress; zero React state, zero re-renders.
  const onProgress = useCallback((p: number) => {
    const heroO = 1 - smoothstep(0.02, 0.12, p);
    const hero = heroRef.current;
    if (hero) {
      hero.style.opacity = heroO.toFixed(3);
      hero.style.transform = `translateY(${(-(1 - heroO) * 44).toFixed(1)}px)`;
      hero.style.visibility = heroO < 0.04 ? "hidden" : "visible";
    }
    fadeEl(cueRef.current, heroO, 0);

    for (let i = 0; i < ANN_WINDOWS.length; i++) {
      fadeEl(annRefs.current[i], win(p, ANN_WINDOWS[i][0], ANN_WINDOWS[i][1]));
    }
    const po = smoothstep(0.84, 0.95, p);
    fadeEl(payoffRef.current, po, 28);
    if (payoffRef.current) {
      // the CTA becomes clickable only once the payoff is actually visible
      payoffRef.current.style.pointerEvents = po > 0.6 ? "auto" : "none";
    }

    const label =
      p < 0.3
        ? "REEL 01 — SOURCE"
        : p < 0.53
          ? "REEL 02 — SCRIPT"
          : p < 0.8
            ? "REEL 03 — VOICE"
            : "REEL 04 — PREMIERE";
    if (reelRef.current && lastReel.current !== label) {
      lastReel.current = label;
      reelRef.current.textContent = label;
    }
  }, []);

  return (
    <section
      ref={trackRef as React.RefObject<HTMLElement>}
      className="relative h-[450vh]"
      aria-label="From page to premiere"
    >
      <div className="sticky top-0 h-[100dvh] min-h-[560px] overflow-hidden bg-ink">
        {/* fallback ambience if WebGL is unavailable */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 50% at 50% 56%, rgba(226,54,43,0.08), transparent 65%)",
          }}
          aria-hidden
        />
        <EmberCorridorScene reduced={false} trackRef={trackRef} onProgress={onProgress} />
        {/* legibility vignette */}
        <div
          className="pointer-events-none absolute inset-0 z-[2]"
          style={{
            background:
              "radial-gradient(ellipse 72% 62% at 50% 50%, transparent 0%, rgba(8,7,6,0.52) 100%)",
          }}
          aria-hidden
        />

        <Letterbox reelRef={reelRef} />

        {/* hero — readable before the first scroll */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-5">
          <div ref={heroRef} className="flex flex-col items-center text-center will-change-transform">
            <HeroCopy interactive />
          </div>
        </div>

        {/* stage annotations at depth milestones */}
        <Annotation
          stage={STAGES[0]}
          refCb={(el) => (annRefs.current[0] = el)}
          className="left-5 top-[30%] text-left sm:left-[9%]"
        />
        <Annotation
          stage={STAGES[1]}
          refCb={(el) => (annRefs.current[1] = el)}
          className="right-5 top-[36%] text-right sm:right-[9%]"
          align="end"
        />
        <Annotation
          stage={STAGES[2]}
          refCb={(el) => (annRefs.current[2] = el)}
          className="bottom-[30%] left-5 text-left sm:left-[11%]"
        />

        {/* payoff — pages become a premiere, and the peak gets a next step */}
        <div
          ref={payoffRef}
          className="pointer-events-none absolute inset-x-0 z-10 text-center opacity-0 will-change-transform"
          style={{ bottom: `calc(${BAR_H} + 6vh)` }}
        >
          <p className="kicker kicker-red">04 — Premiere</p>
          <p className="display mt-4 text-[clamp(2.6rem,6.5vw,5.75rem)]">
            Now <span className="em-serif text-red">playing.</span>
          </p>
          <p className="mx-auto mt-4 max-w-md px-5 text-sm leading-relaxed text-bone-dim">
            One screen, millions watching — and every frame on it began as ink.
          </p>
          <div className="mt-7 flex justify-center">
            <MagneticButton href="/contact" variant="primary">
              Start your premiere <ArrowUpRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </div>

        {/* scroll cue */}
        <div
          ref={cueRef}
          className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2"
          style={{ bottom: `calc(${BAR_H} + 18px)` }}
        >
          <div className="flex flex-col items-center gap-2">
            <span className="kicker !text-[0.625rem] text-ash">Scroll</span>
            <span className="h-8 w-px bg-gradient-to-b from-bone-dim to-transparent" />
          </div>
        </div>

      </div>
    </section>
  );
}

function Annotation({
  stage,
  refCb,
  className,
  align = "start",
}: {
  stage: (typeof STAGES)[number];
  refCb: (el: HTMLDivElement | null) => void;
  className: string;
  align?: "start" | "end";
}) {
  return (
    <div
      ref={refCb}
      className={`pointer-events-none absolute z-10 max-w-[230px] opacity-0 will-change-transform ${className}`}
    >
      <p className="kicker kicker-red">
        {stage.num} — {stage.label}
      </p>
      <div className={`mt-2 h-px w-10 bg-line-2 ${align === "end" ? "ml-auto" : ""}`} />
      <p className="mt-2.5 text-sm leading-relaxed text-bone-dim">{stage.line}</p>
    </div>
  );
}

/* letterbox bars + mono HUD */
function Letterbox({
  reelRef,
  staticReel,
}: {
  reelRef?: React.RefObject<HTMLSpanElement | null>;
  staticReel?: string;
}) {
  return (
    <>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 border-b border-line bg-[#050404]"
        style={{ height: NAV_H }}
        aria-hidden
      />
      {/* Cinematic letterbox bars; one subtle reel marker that names the stage. */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-center border-t border-line bg-[#050404] px-5 sm:px-8"
        style={{ height: BAR_H }}
      >
        <span ref={reelRef} className="kicker kicker-red !text-[0.625rem]">
          {staticReel ?? "REEL 01 — SOURCE"}
        </span>
      </div>
    </>
  );
}

/* hero copy — shared by the journey and the reduced-motion hero */
function HeroCopy({ interactive }: { interactive: boolean }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 120);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <div
        className={`mb-7 flex items-center gap-4 transition-all duration-700 ${
          revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <span className="kicker kicker-red">Cinematic Story Studio</span>
        <span className="hidden h-px w-12 bg-line-2 sm:block" />
        <span className="kicker hidden sm:block">Anime · Manhwa · Web Novels</span>
      </div>

      <h1 className="display max-w-[14ch] text-[clamp(2.7rem,8vw,7.5rem)]">
        <HeroLine show={revealed} delay={120}>
          We turn pages
        </HeroLine>
        <HeroLine show={revealed} delay={260}>
          into <span className="em-serif text-red">premieres.</span>
        </HeroLine>
      </h1>

      <p
        className={`mt-7 max-w-xl text-pretty text-base leading-relaxed text-bone-dim transition-all delay-[440ms] duration-700 sm:text-lg ${
          revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        Manhwa, manga, and web novels — rewritten, voiced, and visualized into episodes
        millions watch.
      </p>

      <div
        className={`mt-9 flex flex-wrap items-center justify-center gap-3 transition-all delay-[560ms] duration-700 ${
          revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        } ${interactive ? "pointer-events-auto" : ""}`}
      >
        <MagneticButton href="#studio" variant="primary">
          Explore the Studio
          <ArrowDown className="h-4 w-4" />
        </MagneticButton>
        <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
          <Play className="h-4 w-4" /> Watch on YouTube
        </MagneticButton>
      </div>
    </>
  );
}

function HeroLine({
  children,
  show,
  delay,
}: {
  children: React.ReactNode;
  show: boolean;
  delay: number;
}) {
  return (
    <span className="line-mask block">
      <span
        className="block"
        style={{
          transform: show ? "translateY(0)" : "translateY(110%)",
          transition: "transform 1000ms var(--ease-out)",
          transitionDelay: `${delay}ms`,
        }}
      >
        {children}
      </span>
    </span>
  );
}

/* ═══════════════════ REDUCED MOTION — STATIC HERO ═══════════════════ */
function StaticHero() {
  return (
    <section className="relative h-[100dvh] min-h-[640px] overflow-hidden bg-ink" aria-label="REKVON">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% 56%, rgba(226,54,43,0.08), transparent 65%)",
        }}
        aria-hidden
      />
      {/* one static composed frame: the assembled, ignited screen */}
      <EmberCorridorScene reduced />
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        style={{
          background:
            "radial-gradient(ellipse 72% 62% at 50% 50%, rgba(8,7,6,0.3) 0%, rgba(8,7,6,0.7) 100%)",
        }}
        aria-hidden
      />
      <Letterbox staticReel="REEL 04 — PREMIERE" />
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-5 text-center">
        <HeroCopy interactive />
      </div>
    </section>
  );
}

/* the journey, flattened into a stacked strip for reduced motion */
function StageStrip() {
  return (
    <section className="border-t border-line" aria-label="The route from page to premiere">
      <div className="mx-auto grid max-w-[1400px] gap-px bg-line sm:grid-cols-4">
        {STAGES.map((s) => (
          <div key={s.num} className="bg-ink px-5 py-10 sm:px-8">
            <p className="kicker kicker-red">
              {s.num} — {s.label}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-bone-dim">{s.line}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ═══════════════════════════ POSITIONING ═══════════════════════════ */
function Positioning() {
  return (
    <section className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Reveal>
            <p className="kicker kicker-red mb-8">What REKVON is</p>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="display text-[clamp(1.9rem,4.4vw,3.5rem)] text-balance">
              One studio for the entire arc — from a raw chapter to a finished{" "}
              <span className="em-serif text-bone-dim">episode</span>, and the channel that carries it.
            </h2>
          </Reveal>
        </div>
        <div className="lg:col-span-5 lg:pt-3">
          <Reveal delay={160}>
            <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              Most creators stitch together five freelancers and three subscriptions. REKVON puts the
              writing, voice, visuals, editing, growth, and tech under one roof — part AI production
              line, part human studio.
            </p>
            <Link
              href="/about"
              className="link-underline mt-6 inline-flex items-center gap-2 text-bone transition-colors hover:text-red"
            >
              Our story <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ═════════════════════════════ PILLARS ═════════════════════════════ */
function Pillars({ reduced }: { reduced: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  // The pinned reel is a desktop affordance — on mobile it leaves empty voids,
  // so we fall back to a static stacked list there (and under reduced motion).
  const [pinned, setPinned] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setPinned(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduced || !pinned) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrapRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const total = rect.height - window.innerHeight;
        const p = Math.min(1, Math.max(0, -rect.top / total));
        setProgress(p);
        setActive(Math.min(PILLARS.length - 1, Math.floor(p * PILLARS.length)));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduced, pinned]);

  if (reduced || !pinned) return <PillarsStatic />;

  return (
    <section className="relative border-t border-line">
      <div ref={wrapRef} style={{ height: `${PILLARS.length * 100}vh` }}>
        <div className="sticky top-0 flex h-screen items-center overflow-hidden">
          <div className="mx-auto grid w-full max-w-[1400px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12">
            {/* Left — pinned meta */}
            <div className="hidden lg:col-span-4 lg:flex lg:flex-col lg:justify-center">
              <p className="kicker kicker-red mb-6">Four disciplines</p>
              <div className="relative h-[12rem]">
                {PILLARS.map((p, i) => (
                  <span
                    key={p.num}
                    className="ghost-num absolute inset-0 text-[11rem] transition-all duration-700"
                    style={{
                      opacity: active === i ? 1 : 0,
                      transform: `translateY(${(i - active) * 40}px)`,
                    }}
                    aria-hidden
                  >
                    {p.num}
                  </span>
                ))}
              </div>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-bone-dim">
                Everything a channel needs to go from idea to audience — picked à la carte or run as one team.
              </p>
              {/* progress rail */}
              <div className="mt-10 flex items-center gap-4">
                <div className="h-px flex-1 bg-line">
                  <div className="h-px bg-red transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
                </div>
                <span className="kicker index-num">
                  {String(active + 1).padStart(2, "0")} / 0{PILLARS.length}
                </span>
              </div>
            </div>

            {/* Right — cross-fading panels */}
            <div className="relative lg:col-span-8">
              <div className="relative min-h-[24rem]">
                {PILLARS.map((p, i) => {
                  const offset = i - active;
                  const isActive = offset === 0;
                  return (
                    <article
                      key={p.num}
                      className="transition-all duration-700"
                      style={{
                        position: isActive ? "relative" : "absolute",
                        inset: isActive ? undefined : 0,
                        opacity: isActive ? 1 : 0,
                        transform: `translateY(${offset === 0 ? 0 : offset < 0 ? -28 : 28}px)`,
                        pointerEvents: isActive ? "auto" : "none",
                      }}
                      inert={!isActive}
                      aria-hidden={!isActive}
                    >
                      <PillarBody pillar={p} />
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PillarBody({ pillar }: { pillar: (typeof PILLARS)[number] }) {
  const Icon = pillar.icon;
  return (
    <div>
      <div className="mb-7 flex items-center gap-4">
        <span className="lg:hidden ghost-num text-6xl">{pillar.num}</span>
        <span className="flex h-12 w-12 items-center justify-center border border-line text-red">
          <Icon className="h-5 w-5" />
        </span>
        <span className="kicker">{pillar.label}</span>
      </div>
      <h3 className="display text-[clamp(2.2rem,5vw,4.5rem)]">{pillar.title}</h3>
      <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
        {pillar.desc}
      </p>
      <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
        {pillar.items.map((it) => (
          <li key={it} className="flex items-center gap-2.5 text-sm text-bone">
            <span className="h-1 w-1 rounded-full bg-red" />
            {it}
          </li>
        ))}
      </ul>
      <Link
        href={pillar.href}
        className="group mt-10 inline-flex items-center gap-2 text-sm font-semibold text-bone transition-colors hover:text-red"
      >
        {pillar.href.startsWith("#") ? (
          <>
            Jump to the Studio tools
            <ArrowDown className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-0.5" />
          </>
        ) : (
          <>
            Explore service
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </>
        )}
      </Link>
    </div>
  );
}

function PillarsStatic() {
  return (
    <section className="border-t border-line">
      <p className="kicker kicker-red px-5 pt-16 sm:px-8">Four disciplines</p>
      <div className="mx-auto max-w-[1400px]">
        {PILLARS.map((p) => (
          <div key={p.num} className="border-b border-line px-5 py-14 sm:px-8">
            <div className="mx-auto max-w-3xl">
              <PillarBody pillar={p} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ═════════════════════════════ STUDIO ═════════════════════════════ */
function Studio() {
  return (
    <section id="studio" className="scroll-mt-20 border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">The AI Studio</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                A production line in <span className="em-serif text-red">software.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Seven tools that take you from a raw chapter to a finished, voiced, illustrated episode —
              no editing suite required.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {STUDIO_TOOLS.map((tool, i) => (
            <Reveal key={tool.title} delay={(i % 3) * 70} variant="fade">
              <LumenCard
                href={tool.href}
                className="group flex h-full flex-col bg-ink p-7 transition-colors duration-500 hover:bg-ink-2"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center border border-line text-bone-dim transition-colors duration-500 group-hover:border-red group-hover:text-red">
                    <tool.icon className="h-5 w-5" />
                  </span>
                  {tool.tag && (
                    <span className="kicker !text-[0.5625rem] rounded-full border border-line px-2.5 py-1 text-red">
                      {tool.tag}
                    </span>
                  )}
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-bone">{tool.title}</h3>
                <p className="kicker mt-1.5 !tracking-[0.18em] text-ash">{tool.flow}</p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{tool.blurb}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red">
                  Open
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </LumenCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═════════════════════════════ PROOF ═════════════════════════════ */
/* The views claim links straight to the channel — proof one click away. */
const STATS: { v: string; l: string; href?: string }[] = [
  { v: "Millions", l: "Monthly views", href: "https://www.youtube.com/@REKVON" },
  { v: "44", l: "Cinematic voices" },
  { v: "4", l: "Countries reached" },
  { v: "1", l: "Studio, end to end" },
];

function Proof() {
  return (
    <section className="border-y border-line">
      <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-px bg-line lg:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.l} delay={i * 90} className="bg-line">
            {s.href ? (
              <a
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative block h-full bg-ink px-5 py-14 transition-colors hover:bg-ink-2 sm:px-8 sm:py-20"
                aria-label={`${s.v} ${s.l} — watch on YouTube`}
              >
                {/* Arrow is absolutely positioned so it never adds to the value's
                    width — a long value like "Millions" used to push it past the
                    cell edge and clip. */}
                <ArrowUpRight
                  className="absolute right-5 top-5 h-5 w-5 text-ash opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-red group-hover:opacity-100 sm:right-8 sm:top-8"
                  aria-hidden="true"
                />
                <p className="display text-[clamp(1.5rem,4.5vw,3.25rem)] leading-none text-bone transition-colors group-hover:text-red">
                  {s.v}
                </p>
                <p className="kicker mt-3">{s.l} · @REKVON</p>
              </a>
            ) : (
              <div className="h-full bg-ink px-5 py-14 sm:px-8 sm:py-20">
                <p className="display text-[clamp(1.5rem,4.5vw,3.25rem)] leading-none text-bone">{s.v}</p>
                <p className="kicker mt-3">{s.l}</p>
              </div>
            )}
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ═════════════════════════════ CLOSER ═════════════════════════════ */
function Closer() {
  return (
    <section className="relative overflow-hidden border-t border-line">
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(ellipse 60% 70% at 50% 120%, rgba(226,54,43,0.14), transparent 60%)" }}
      />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 text-center sm:px-8 sm:py-40">
        <Reveal>
          <p className="kicker kicker-red mb-8">Start a project</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display mx-auto max-w-[14ch] text-[clamp(2.6rem,8vw,7rem)]">
            Let&apos;s make something worth <span className="em-serif text-red">watching.</span>
          </h2>
        </Reveal>
        <Reveal delay={180}>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
            <MagneticButton href="/contact" variant="primary">
              Start a project <ArrowUpRight className="h-4 w-4" />
            </MagneticButton>
            <MagneticButton href={STUDIO_TOOLS[0].href} variant="ghost">
              Try the Studio <ArrowUpRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
