"use client";

/* ============================================================================
   Concept 05 — "The Floor" (studio-floor)
   REKVON literalized: an engineering-blueprint homepage built around an
   isometric 3D production line. A story artifact travels READ → WRITE →
   VOICE → RENDER → PUBLISH as you scroll a pinned ~560vh track; blueprint
   annotations (station codes, IN/OUT specs, leader lines) sync to arrival.
   Under reduced motion: one static lit overview + stations stacked as DOM.
   ========================================================================== */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Cpu, Play } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import LumenCard from "@/components/site/LumenCard";
import Reveal from "@/components/Reveal";
import StudioFloorScene from "@/components/concepts/StudioFloorScene";
import { SERVICES, STUDIO_TOOLS } from "@/lib/site-nav";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/* ── The five stations — each maps to real REKVON capability ── */
const STATIONS = [
  {
    code: "RD-01",
    name: "READ",
    role: "Source intake",
    desc: "Chapters arrive raw — manhwa panels, manga scans, web-novel text. The studio reads every page and distills it into a working brief before a single line is written.",
    maps: ["Research", "Panel Script Writer"],
    input: "RAW CHAPTER",
    output: "WORKING BRIEF",
  },
  {
    code: "WR-02",
    name: "WRITE",
    role: "Script craft",
    desc: "The brief becomes narration built for retention — fast-paced, faithful to the source, and written to hold an audience from cold open to end card.",
    maps: ["YouTube Creator", "Script craft"],
    input: "WORKING BRIEF",
    output: "EPISODE SCRIPT",
  },
  {
    code: "VO-03",
    name: "VOICE",
    role: "Narration",
    desc: "Forty-four cinematic voices across four languages. The script is performed, not read — paced, mixed, and mastered to studio grade in minutes.",
    maps: ["Audio Generator", "44 voices · 4 languages"],
    input: "EPISODE SCRIPT",
    output: "MASTER NARRATION",
  },
  {
    code: "RN-04",
    name: "RENDER",
    role: "Visual assembly",
    desc: "Consistent anime stills, generated panels, and human editing cut the narration into a finished picture — thumbnail to end screen.",
    maps: ["Image Generator", "Video Creator", "Video Editing"],
    input: "MASTER NARRATION",
    output: "FINISHED EPISODE",
  },
  {
    code: "PB-05",
    name: "PUBLISH",
    role: "Premiere & growth",
    desc: "The episode ships to a channel we run like our own — titled, packaged, and pushed with PR, SEO, and analytics until it finds its millions.",
    maps: ["Growth & Marketing", "Channel Management"],
    input: "FINISHED EPISODE",
    output: "PREMIERE",
  },
];

export default function StudioFloorPage() {
  const reduced = useReducedMotion();
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />
      <main>
        {reduced ? <LineStatic /> : <LineTrack />}
        <Positioning />
        <Schematic />
        <Tooling />
        <Readout />
        <Closer />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ════════════════════════════ THE LINE (pinned track) ════════════════════ */
function LineTrack() {
  const trackRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0); // station space 0..4, consumed by the scene
  const lastIdx = useRef(0);
  const [active, setActive] = useState(0);
  const [engaged, setEngaged] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = trackRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const total = rect.height - window.innerHeight;
        const p = Math.min(1, Math.max(0, -rect.top / total));
        // Map the track into station space with a hold at both ends; the
        // scene lerps toward this target so motion is always eased.
        progressRef.current = Math.min(1, Math.max(0, (p - 0.05) / 0.9)) * 4;
        if (heroRef.current) {
          const fade = Math.max(0, 1 - p * 9);
          heroRef.current.style.opacity = String(fade);
          heroRef.current.style.transform = `translateY(${(1 - fade) * 36}px)`;
          heroRef.current.style.pointerEvents = fade < 0.4 ? "none" : "auto";
        }
        if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
        const idx = Math.min(4, Math.max(0, Math.round(progressRef.current)));
        if (idx !== lastIdx.current) {
          lastIdx.current = idx;
          setActive(idx);
        }
        setEngaged(p > 0.055);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={trackRef} className="relative" style={{ height: "560vh" }}>
      <h2 className="sr-only">The production line</h2>
      <div className="sticky top-0 h-screen min-h-[600px] overflow-hidden">
        <StudioFloorScene progress={progressRef} reduced={false} />
        {/* cinematic grade — keep top copy and bottom strip legible */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/55 via-transparent to-ink/70" />

        {/* HERO overlay — fades as the line starts running */}
        <div ref={heroRef} className="absolute inset-x-0 top-0 z-10 will-change-transform">
          <div className="mx-auto max-w-[1400px] px-5 pt-24 sm:px-8 sm:pt-32 lg:pt-36">
            <div
              className={`mb-6 flex flex-wrap items-center gap-4 transition-all duration-700 ${
                revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
              }`}
            >
              <span className="kicker kicker-red">Concept 05 — The Floor</span>
              <span className="hidden h-px w-12 bg-line-2 sm:block" aria-hidden />
              <span className="kicker hidden sm:block">A production line in software</span>
            </div>

            <h1 className="display max-w-[16ch] text-[clamp(2.5rem,7.5vw,6.75rem)]">
              <HeroLine show={revealed} delay={120}>
                Chapters in.
              </HeroLine>
              <HeroLine show={revealed} delay={260}>
                <span className="em-serif text-red">Premieres</span> out.
              </HeroLine>
            </h1>

            <div
              className={`mt-7 flex flex-col gap-7 transition-all delay-[520ms] duration-700 sm:flex-row sm:items-end sm:justify-between ${
                revealed ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
              }`}
            >
              <p className="max-w-xl text-pretty text-sm leading-relaxed text-bone-dim sm:text-base lg:text-lg">
                REKVON runs a five-station production line that turns manhwa, manga, and web
                novels into voiced, illustrated episodes — then operates the channels that
                premiere them to millions.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <MagneticButton href="/contact" variant="primary">
                  Start a project <ArrowUpRight className="h-4 w-4" />
                </MagneticButton>
                <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
                  <Play className="h-4 w-4" /> Watch the output
                </MagneticButton>
              </div>
            </div>
          </div>
        </div>

        {/* scroll cue */}
        <div
          className={`absolute bottom-16 left-1/2 z-10 -translate-x-1/2 transition-opacity duration-500 ${
            engaged ? "opacity-0" : "opacity-100"
          }`}
          aria-hidden={engaged}
        >
          <div className="flex flex-col items-center gap-2">
            <span className="kicker !text-[0.625rem] text-ash">Run the line</span>
            <ArrowDown className="h-4 w-4 text-bone-dim" />
          </div>
        </div>

        {/* STATION annotations — blueprint panel synced to arrival */}
        <div
          className={`pointer-events-none absolute inset-x-4 bottom-20 z-10 transition-opacity duration-500 sm:inset-x-auto sm:bottom-auto sm:right-8 sm:top-[19%] sm:w-[24rem] lg:right-14 lg:w-[26rem] ${
            engaged ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="relative">
            {STATIONS.map((st, i) => (
              <StationPanel key={st.code} st={st} idx={i} active={engaged && active === i} />
            ))}
          </div>
        </div>

        {/* SYSTEM STATUS strip */}
        <div className="absolute inset-x-0 bottom-0 z-10 border-t border-line bg-ink/85">
          <div
            ref={barRef}
            className="h-px w-full origin-left bg-red"
            style={{ transform: "scaleX(0)" }}
            aria-hidden
          />
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <span className="kicker hidden !text-[0.5625rem] md:block">SYS.REKVON / LINE-01</span>
            <div className="flex items-center gap-3 sm:gap-6">
              {STATIONS.map((st, i) => (
                <span
                  key={st.code}
                  className={`kicker !text-[0.5625rem] transition-colors duration-500 ${
                    engaged && i === active ? "!text-red" : "!text-ash"
                  }`}
                >
                  {st.code}
                </span>
              ))}
            </div>
            <span className="kicker flex items-center gap-2 !text-[0.5625rem]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-red"
                style={{ animation: "pulse-dot 2.2s ease-in-out infinite" }}
                aria-hidden
              />
              <span className="hidden sm:inline">Operational</span>
            </span>
          </div>
        </div>
      </div>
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

function StationPanel({
  st,
  idx,
  active,
}: {
  st: (typeof STATIONS)[number];
  idx: number;
  active: boolean;
}) {
  return (
    <article
      className="absolute inset-x-0 bottom-0 transition-all duration-700 sm:bottom-auto sm:top-0"
      style={{
        opacity: active ? 1 : 0,
        transform: active ? "translateY(0)" : "translateY(18px)",
        transitionTimingFunction: "var(--ease-out)",
      }}
      aria-hidden={!active}
      inert={!active}
    >
      {/* leader line */}
      <div className="mb-3 hidden items-center sm:flex" aria-hidden>
        <span className="h-1.5 w-1.5 rounded-full bg-red" />
        <span className="h-px w-16 bg-red/70" />
        <span className="h-px flex-1 bg-line-2" />
      </div>
      <div className="border border-line p-5 sm:p-6" style={{ background: "rgba(10,9,8,0.86)" }}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="kicker kicker-red">{st.code}</p>
          <p className="kicker !text-[0.5625rem] !text-ash">STN {idx + 1} / 05</p>
        </div>
        <h3 className="font-display mt-3 text-2xl font-bold text-bone sm:text-3xl">
          {st.name}{" "}
          <span className="em-serif text-lg font-normal text-bone-dim sm:text-xl">
            — {st.role}
          </span>
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-bone-dim">{st.desc}</p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          {st.maps.map((m) => (
            <li key={m} className="flex items-center gap-2 text-xs font-medium text-bone">
              <span className="h-1 w-1 bg-red" aria-hidden />
              {m}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-3">
          <span className="kicker !text-[0.5625rem]">IN — {st.input}</span>
          <span className="kicker !text-[0.5625rem] !text-ash" aria-hidden>
            →
          </span>
          <span className="kicker !text-[0.5625rem] !text-red">OUT — {st.output}</span>
        </div>
      </div>
    </article>
  );
}

/* ═══════════════ Reduced motion: static overview + stacked stations ═══════ */
function LineStatic() {
  const progressRef = useRef(0);
  return (
    <>
      <section className="relative flex min-h-[88svh] items-end overflow-hidden border-b border-line">
        <StudioFloorScene progress={progressRef} reduced />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/55 via-transparent to-ink/85" />
        <div className="relative z-10 mx-auto w-full max-w-[1400px] px-5 pb-16 pt-40 sm:px-8">
          <div className="mb-6 flex flex-wrap items-center gap-4">
            <span className="kicker kicker-red">Concept 05 — The Floor</span>
            <span className="hidden h-px w-12 bg-line-2 sm:block" aria-hidden />
            <span className="kicker hidden sm:block">A production line in software</span>
          </div>
          <h1 className="display max-w-[16ch] text-[clamp(2.5rem,7.5vw,6.75rem)]">
            Chapters in. <span className="em-serif text-red">Premieres</span> out.
          </h1>
          <div className="mt-7 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <p className="max-w-xl text-pretty text-sm leading-relaxed text-bone-dim sm:text-base">
              REKVON runs a five-station production line that turns manhwa, manga, and web novels
              into voiced, illustrated episodes — then operates the channels that premiere them to
              millions.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <MagneticButton href="/contact" variant="primary">
                Start a project <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
              <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
                <Play className="h-4 w-4" /> Watch the output
              </MagneticButton>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 sm:py-20">
          <p className="kicker kicker-red mb-4">The line</p>
          <h2 className="display text-[clamp(1.7rem,3.6vw,2.6rem)]">
            Five stations, one <span className="em-serif text-bone-dim">pass.</span>
          </h2>
          <div className="mt-10 grid gap-px border border-line bg-line">
            {STATIONS.map((st, i) => (
              <div key={st.code} className="grid gap-3 bg-ink p-6 sm:grid-cols-12 sm:gap-6 sm:p-8">
                <p className="kicker kicker-red sm:col-span-2">{st.code}</p>
                <div className="sm:col-span-3">
                  <h3 className="font-display text-xl font-bold text-bone">{st.name}</h3>
                  <p className="kicker mt-1 !text-[0.5625rem] !text-ash">STN {i + 1} / 05 — {st.role}</p>
                </div>
                <div className="sm:col-span-7">
                  <p className="text-sm leading-relaxed text-bone-dim">{st.desc}</p>
                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    {st.maps.map((m) => (
                      <li key={m} className="flex items-center gap-2 text-xs font-medium text-bone">
                        <span className="h-1 w-1 bg-red" aria-hidden />
                        {m}
                      </li>
                    ))}
                  </ul>
                  <p className="kicker mt-4 !text-[0.5625rem]">
                    IN — {st.input} <span className="!text-ash">→</span>{" "}
                    <span className="!text-red">OUT — {st.output}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/* ═══════════════════════════ POSITIONING ═══════════════════════════ */
function Positioning() {
  return (
    <section className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Reveal>
            <p className="kicker kicker-red mb-8">Fig. 01 — Why a line</p>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="display text-balance text-[clamp(1.9rem,4.4vw,3.4rem)]">
              Five freelancers and three subscriptions, replaced by one{" "}
              <span className="em-serif text-red">floor.</span>
            </h2>
          </Reveal>
        </div>
        <div className="lg:col-span-5 lg:pt-3">
          <Reveal delay={160}>
            <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              Writing, voice, image, edit, and growth run as stations of a single system — part
              software, part senior studio. A chapter enters one end; a premiere leaves the other.
              Nothing gets lost in a handoff, because there are no handoffs.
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

/* ═══════════════════════ PILLARS — system schematic ═══════════════════════ */
const PILLARS = [
  { code: "SYS-01", ...SERVICES[0] },
  {
    code: "SYS-02",
    num: "02",
    title: "AI Studio",
    href: "#tooling",
    blurb:
      "A production line in software — it reads panels, writes narration, renders anime stills, and voices entire episodes.",
    icon: Cpu,
    items: ["Script Writing", "Voiceover", "Anime Images", "Panel Narration"],
  },
  { code: "SYS-03", ...SERVICES[1] },
  { code: "SYS-04", ...SERVICES[2] },
];

function Schematic() {
  return (
    <section className="border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">Fig. 02 — System schematic</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                Four subsystems. One <span className="em-serif text-red">studio.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Everything a channel needs to go from idea to audience — picked à la carte or run as
              one team on one floor.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-px border border-line bg-line md:grid-cols-2">
          {PILLARS.map((p, i) => (
            <Reveal key={p.code} delay={(i % 2) * 80} variant="fade" className="h-full">
              <article className="flex h-full flex-col bg-ink p-7 sm:p-9">
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center border border-line text-bone-dim">
                    <p.icon className="h-5 w-5" />
                  </span>
                  <span className="kicker !text-[0.5625rem] !text-ash">{p.code}</span>
                </div>
                <h3 className="font-display mt-6 text-2xl font-bold text-bone sm:text-3xl">
                  {p.title}
                </h3>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-bone-dim sm:text-base">
                  {p.blurb}
                </p>
                <ul className="mt-6 grid flex-1 grid-cols-2 content-start gap-x-6 gap-y-2.5">
                  {p.items.map((it) => (
                    <li key={it} className="flex items-center gap-2.5 text-sm text-bone">
                      <span className="h-1 w-1 bg-red" aria-hidden />
                      {it}
                    </li>
                  ))}
                </ul>
                <Link
                  href={p.href}
                  className="group mt-8 inline-flex items-center gap-2 text-sm font-semibold text-bone transition-colors hover:text-red"
                >
                  {p.href.startsWith("#") ? "See the tooling" : "Explore service"}
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════ STUDIO TOOLS — the units ═══════════════════════ */
function Tooling() {
  return (
    <section id="tooling" className="scroll-mt-20 border-t border-line">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">Fig. 03 — Tooling · 07 units</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                The units on the <span className="em-serif text-red">floor.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Every station above is a tool you can open and run yourself — from a raw chapter to a
              finished, voiced, illustrated episode.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {STUDIO_TOOLS.map((tool, i) => (
            <Reveal key={tool.title} delay={(i % 3) * 70} variant="fade" className="h-full">
              <LumenCard
                href={tool.href}
                className="group flex h-full flex-col bg-ink p-7 transition-colors duration-500 hover:bg-ink-2"
              >
                <div className="flex items-start justify-between">
                  <span className="kicker !text-[0.5625rem] !text-ash">
                    UNIT-{String(i + 1).padStart(2, "0")}
                  </span>
                  {tool.tag && (
                    <span className="kicker rounded-full border border-line px-2.5 py-1 !text-[0.5625rem] !text-red">
                      {tool.tag}
                    </span>
                  )}
                </div>
                <span className="mt-5 flex h-11 w-11 items-center justify-center border border-line text-bone-dim transition-colors duration-500 group-hover:border-red group-hover:text-red">
                  <tool.icon className="h-5 w-5" />
                </span>
                <h3 className="font-display mt-5 text-xl font-bold text-bone">{tool.title}</h3>
                <p className="kicker mt-1.5 !tracking-[0.18em] !text-ash">{tool.flow}</p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{tool.blurb}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red">
                  Open
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </LumenCard>
            </Reveal>
          ))}

          {/* UNIT-08 — the done-for-you cell closes the grid */}
          <Reveal delay={140} variant="fade" className="h-full lg:col-span-2">
            <div className="flex h-full flex-col justify-between bg-ink p-7">
              <p className="kicker !text-[0.5625rem] !text-ash">UNIT-08 — Reserved</p>
              <div className="mt-8">
                <h3 className="font-display text-xl font-bold text-bone sm:text-2xl">
                  Or hand us the whole line.
                </h3>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-bone-dim">
                  Send the chapters, take delivery of premieres. We run every station — and the
                  channel they publish to.
                </p>
                <Link
                  href="/contact"
                  className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-red"
                >
                  Start a project
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════ PROOF — output readout ═══════════════════════ */
const STATS = [
  { c: "OUT-01", v: "Millions", l: "Monthly views" },
  { c: "OUT-02", v: "44", l: "Cinematic voices" },
  { c: "OUT-03", v: "4", l: "Countries reached" },
  { c: "OUT-04", v: "1", l: "Platform" },
];

function Readout() {
  return (
    <section className="border-y border-line">
      <div className="mx-auto max-w-[1400px] px-5 pt-16 sm:px-8 sm:pt-20">
        <Reveal>
          <p className="kicker kicker-red">Fig. 04 — Output readout</p>
        </Reveal>
      </div>
      <div className="mx-auto mt-10 grid max-w-[1400px] grid-cols-2 gap-px bg-line lg:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.l} delay={i * 90} className="bg-ink px-5 py-12 sm:px-8 sm:py-16">
            <p className="kicker !text-[0.5625rem] !text-ash">{s.c}</p>
            <p className="display mt-4 text-[clamp(2.2rem,5.5vw,4.5rem)] text-bone">{s.v}</p>
            <p className="kicker mt-3">{s.l}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ═══════════════════════════════ CLOSER ═══════════════════════════════ */
function Closer() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 70% at 50% 120%, rgba(226,54,43,0.14), transparent 60%)",
        }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 text-center sm:px-8 sm:py-40">
        <Reveal>
          <p className="kicker kicker-red mb-8">Commission the line</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.4rem,7vw,6.5rem)]">
            Send the first chapter down the <span className="em-serif text-red">line.</span>
          </h2>
        </Reveal>
        <Reveal delay={160}>
          <p className="mx-auto mt-7 max-w-xl text-pretty text-bone-dim">
            Bring a series you believe in. We&apos;ll bring the floor that turns it into a channel
            millions watch.
          </p>
        </Reveal>
        <Reveal delay={220}>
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
