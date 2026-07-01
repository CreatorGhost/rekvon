"use client";

/* ============================================================================
   Concept 03 — "The Reel" (production-reel)
   Stage-centered product browser. The hero is an instrument: a giant film
   reel carrying the studio's actual tools and services, driven by drag,
   scroll velocity, or arrow keys. The frame that locks in front of the
   camera ignites and opens its dossier beside the stage. Mono HUD, frame
   counters, letterbox hints — Midnight Reel system throughout.
   ========================================================================== */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
} from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import Reveal from "@/components/Reveal";
import ProductionReelScene, { REEL_FRAMES } from "@/components/concepts/ProductionReelScene";
import { STUDIO_TOOLS, SERVICES } from "@/lib/site-nav";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/* ── The four pillars, built on the real services data ── */
const PILLARS = [
  {
    num: "01",
    title: SERVICES[0].title,
    blurb: SERVICES[0].blurb,
    items: SERVICES[0].items,
    href: SERVICES[0].href,
  },
  {
    num: "02",
    title: "AI Studio",
    blurb:
      "A production line in software — reads panels, writes narration, renders anime stills, and voices whole episodes in 44 cinematic voices.",
    items: ["Script Writing", "Voiceover", "Anime Images", "Panel Narration"],
    href: "#tools",
  },
  {
    num: "03",
    title: SERVICES[1].title,
    blurb: SERVICES[1].blurb,
    items: SERVICES[1].items,
    href: SERVICES[1].href,
  },
  {
    num: "04",
    title: SERVICES[2].title,
    blurb: SERVICES[2].blurb,
    items: SERVICES[2].items,
    href: SERVICES[2].href,
  },
];

const FLOW_STEPS = [
  {
    title: "Source",
    body: "A chapter lands — manhwa, manga, or web novel. Research distills it into a working brief: characters, beats, what the audience already knows.",
  },
  {
    title: "Script & Voice",
    body: "The panel writer turns pages into retention-built narration. 44 cinematic voices record it, in any of four languages.",
  },
  {
    title: "Frames & Edit",
    body: "Anime stills are generated to match the story; editors cut picture to voice until the episode plays like a premiere, not a recap.",
  },
  {
    title: "Premiere & Growth",
    body: "The episode publishes to a channel we run — thumbnails, SEO, paid promotion, and a Discord community already behind it.",
  },
];

const STATS = [
  { v: "Millions", l: "Monthly views" },
  { v: "44", l: "Cinematic voices" },
  { v: "4", l: "Countries reached" },
  { v: "1", l: "Platform" },
];

export default function ProductionReelPage() {
  const reduced = useReducedMotion();

  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />
      <main>
        <Hero reduced={reduced} />
        <Positioning />
        <Pillars />
        <FlowStrip />
        <Tools />
        <Proof />
        <Closer />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ════════════════════════════════ HERO ════════════════════════════════ */
function Hero({ reduced }: { reduced: boolean }) {
  const [active, setActive] = useState(0);
  const [locked, setLocked] = useState(true);
  const stepRef = useRef<((dir: 1 | -1) => void) | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 120);
    return () => clearTimeout(t);
  }, []);

  const frame = REEL_FRAMES[active];
  const nn = String(active + 1).padStart(2, "0");
  const total = String(REEL_FRAMES.length).padStart(2, "0");

  return (
    <section
      className="relative flex flex-col gap-8 overflow-hidden border-b border-line px-5 pb-12 pt-28 sm:px-8 lg:block lg:h-[100svh] lg:min-h-[760px] lg:px-0 lg:pb-0 lg:pt-0"
      aria-label="The production reel"
    >
      {/* ── Headline block — left of stage on desktop ── */}
      <div className="relative z-10 lg:absolute lg:top-1/2 lg:max-w-sm lg:-translate-y-1/2 lg:pl-8 xl:left-[max(0px,calc((100vw-1400px)/2))]">
        <div
          className={`mb-6 flex items-center gap-4 transition-all duration-700 ${
            revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
          }`}
        >
          <span className="kicker kicker-red">Cinematic Story Studio</span>
          <span className="hidden h-px w-10 bg-line-2 sm:block" />
          <span className="kicker hidden sm:block">The Reel</span>
        </div>

        <h1 className="display text-[clamp(2.6rem,7vw,4.4rem)]">
          <HeroLine show={revealed} delay={120}>The whole studio,</HeroLine>
          <HeroLine show={revealed} delay={260}>
            on one <span className="em-serif text-red">reel.</span>
          </HeroLine>
        </h1>

        <p
          className={`mt-6 max-w-md text-pretty text-base leading-relaxed text-bone-dim transition-all delay-[480ms] duration-700 ${
            revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
          }`}
        >
          Eleven frames — seven production tools, four service disciplines. Drag the reel: whatever
          stops in front of you is real, shipping work.
        </p>

        <div
          className={`mt-8 flex flex-wrap items-center gap-3 transition-all delay-[620ms] duration-700 ${
            revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
          }`}
        >
          <MagneticButton href="/contact" variant="primary">
            Start a project <ArrowUpRight className="h-4 w-4" />
          </MagneticButton>
          <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
            <Play className="h-4 w-4" /> Watch the work
          </MagneticButton>
        </div>
      </div>

      {/* ── Stage — in-flow on mobile, full-bleed behind on desktop ── */}
      <div className="relative -mx-5 h-[52svh] min-h-[360px] sm:-mx-8 lg:absolute lg:inset-0 lg:z-0 lg:mx-0 lg:h-auto lg:min-h-0">
        <ProductionReelScene
          reduced={reduced}
          onFrameChange={setActive}
          onLockChange={setLocked}
          stepRef={stepRef}
        />
        {/* letterbox hints */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[9vh] bg-gradient-to-b from-black/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9vh] bg-gradient-to-t from-black/70 to-transparent" />
        {/* edge vignette so the stage sits inside the ink */}
        <div
          className="pointer-events-none absolute inset-0 hidden lg:block"
          style={{
            background:
              "radial-gradient(ellipse 62% 58% at 50% 50%, transparent 52%, rgba(10,9,8,0.78) 100%)",
          }}
        />
      </div>

      {/* ── HUD strip ── */}
      <div className="relative z-10 flex items-center justify-between gap-4 lg:absolute lg:inset-x-0 lg:bottom-0 lg:border-t lg:border-line lg:bg-ink/70 lg:px-8 lg:py-4">
        <p className="kicker index-num text-bone">
          FR {nn} <span className="text-ash">/ {total}</span>
        </p>
        <p className="kicker hidden text-ash md:block">Drag · Scroll · Arrow keys</p>
        <p className="kicker truncate text-right">
          <span className={locked ? "text-red" : "text-ash"}>●</span>{" "}
          <span className="text-ash">Now showing —</span>{" "}
          <span className="text-bone">{frame.title}</span>
        </p>
      </div>

      {/* ── Dossier — beside the stage on desktop ── */}
      <aside
        className="panel relative z-10 p-6 sm:p-7 lg:absolute lg:right-8 lg:top-1/2 lg:w-[350px] lg:-translate-y-1/2 lg:bg-ink/90 lg:pr-7 xl:right-[max(2rem,calc((100vw-1400px)/2))]"
        aria-label="Frame dossier"
      >
        <div className="flex items-baseline justify-between">
          <p className="kicker kicker-red">Now showing</p>
          <p className="kicker index-num text-ash">
            {nn} / {total}
          </p>
        </div>

        <div aria-live="polite">
          <div key={active} style={{ animation: "fade-rise 460ms var(--ease-out) both" }}>
          <p className="kicker mt-6 !text-[0.5625rem] text-ash">{frame.kind}</p>
          <p className="mt-2 font-display text-[1.65rem] font-bold leading-tight text-bone">
            {frame.title}
          </p>
          <p className="kicker mt-2.5 !tracking-[0.18em] text-bone-dim">{frame.flow}</p>
          <p className="mt-4 text-sm leading-relaxed text-bone-dim">{frame.blurb}</p>
          <Link
            href={frame.href}
            className="link-underline mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors hover:text-red"
          >
            Open {frame.kind === "Studio tool" ? "tool" : "service"}
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => stepRef.current?.(-1)}
              aria-label="Previous frame"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-line-2 text-bone-dim transition-colors hover:border-red hover:text-red"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepRef.current?.(1)}
              aria-label="Next frame"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-line-2 text-bone-dim transition-colors hover:border-red hover:text-red"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <p className="kicker !text-[0.5625rem] text-ash">
            {locked ? <span className="text-red">Locked</span> : "Spinning"}
          </p>
        </div>
      </aside>
    </section>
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
            <h2 className="display text-balance text-[clamp(1.9rem,4.4vw,3.5rem)]">
              Source chapters go in. <span className="em-serif text-red">Premieres</span> come out.
              Everything between is ours to run.
            </h2>
          </Reveal>
        </div>
        <div className="lg:col-span-5 lg:pt-3">
          <Reveal delay={160}>
            <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              REKVON adapts manhwa, manga, and web novels into voiced, illustrated YouTube episodes —
              and runs the channels that publish them. Writing, voice, frames, edit, growth, tech:
              one studio, one standard, millions of monthly views.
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
function Pillars() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">Four disciplines</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                One studio, four <span className="em-serif text-bone-dim">crews.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Picked à la carte or run as one team — the same four frames you just saw on the reel,
              staffed and shipping.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 border-t border-line">
          {PILLARS.map((p, i) => (
            <Reveal key={p.num} delay={i * 70} variant="fade">
              <Link
                href={p.href}
                className="group grid items-baseline gap-x-6 gap-y-3 border-b border-line py-9 transition-colors duration-500 hover:bg-ink-2/60 sm:grid-cols-12 sm:px-3"
              >
                <span className="ghost-num text-5xl sm:col-span-1 sm:text-6xl" aria-hidden>
                  {p.num}
                </span>
                <h3 className="font-display text-2xl font-bold text-bone transition-colors duration-300 group-hover:text-red sm:col-span-3 sm:text-3xl">
                  {p.title}
                </h3>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-4 sm:text-base">
                  {p.blurb}
                </p>
                <p className="kicker !tracking-[0.18em] text-ash sm:col-span-3">
                  {p.items.join(" · ")}
                </p>
                <span className="hidden text-bone-dim transition-all duration-300 group-hover:text-red sm:col-span-1 sm:flex sm:justify-self-end">
                  <ArrowUpRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════ FLOW STRIP ═══════════════════════════ */
function FlowStrip() {
  return (
    <section className="border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-28">
        <Reveal>
          <p className="kicker kicker-red mb-5">How a project moves</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display max-w-[20ch] text-[clamp(1.9rem,4.4vw,3.4rem)]">
            Chapter to channel, in four <span className="em-serif text-red">moves.</span>
          </h2>
        </Reveal>

        <ol className="mt-14 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {FLOW_STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 90} variant="fade" className="bg-ink p-7 sm:p-8">
              <div className="flex items-baseline justify-between">
                <p className="kicker index-num text-red">{String(i + 1).padStart(2, "0")}</p>
                {i < FLOW_STEPS.length - 1 && (
                  <span className="kicker text-ash" aria-hidden>
                    →
                  </span>
                )}
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-bone">{s.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-bone-dim">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ═════════════════════════════ TOOLS ═════════════════════════════ */
function Tools() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">The AI Studio</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                Seven tools. One production <span className="em-serif text-red">line.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Every studio frame on the reel opens here — the same tools our own channels run on,
              chapter in, episode out.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 border-t border-line">
          {STUDIO_TOOLS.map((t, i) => (
            <Reveal key={t.title} delay={(i % 4) * 60} variant="fade">
              <Link
                href={t.href}
                className="group grid items-baseline gap-x-6 gap-y-2 border-b border-line py-7 transition-colors duration-500 hover:bg-ink-2/60 sm:grid-cols-12 sm:px-3"
              >
                <span className="kicker index-num text-ash sm:col-span-1">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="flex items-center gap-3 sm:col-span-3">
                  <h3 className="font-display text-xl font-bold text-bone transition-colors duration-300 group-hover:text-red sm:text-2xl">
                    {t.title}
                  </h3>
                  {t.tag && (
                    <span className="kicker hidden whitespace-nowrap rounded-full border border-line px-2.5 py-1 !text-[0.5rem] text-red xl:inline">
                      {t.tag}
                    </span>
                  )}
                </span>
                <p className="kicker !tracking-[0.18em] text-ash sm:col-span-3">{t.flow}</p>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-4">{t.blurb}</p>
                <span className="hidden items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red sm:col-span-1 sm:flex sm:justify-self-end">
                  Open
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═════════════════════════════ PROOF ═════════════════════════════ */
function Proof() {
  return (
    <section className="border-y border-line" aria-label="Proof">
      <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-px bg-line lg:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.l} delay={i * 90} className="bg-ink px-5 py-14 sm:px-8 sm:py-20">
            <p className="display text-[clamp(2.5rem,6vw,5rem)] text-bone">{s.v}</p>
            <p className="kicker mt-3">{s.l}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ═════════════════════════════ CLOSER ═════════════════════════════ */
function Closer() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 70% at 50% 120%, rgba(226,54,43,0.14), transparent 60%)",
        }}
      />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 text-center sm:px-8 sm:py-40">
        <Reveal>
          <p className="kicker kicker-red mb-8">Start a project</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.6rem,8vw,6.5rem)]">
            Put the next <span className="em-serif text-red">premiere</span> in motion.
          </h2>
        </Reveal>
        <Reveal delay={160}>
          <p className="mx-auto mt-7 max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
            Bring a chapter, a channel, or just the ambition. The reel — and the crews behind it —
            is already turning.
          </p>
        </Reveal>
        <Reveal delay={240}>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
            <MagneticButton href="/contact" variant="primary">
              Start a project <ArrowUpRight className="h-4 w-4" />
            </MagneticButton>
            <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
              <Play className="h-4 w-4" /> Watch the work
            </MagneticButton>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
