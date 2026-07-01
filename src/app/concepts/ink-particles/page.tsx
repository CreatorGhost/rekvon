"use client";

/* ============================================================================
   Concept 02 — "Ink & Light" (editorial split-grid).
   A fixed 50k-particle field morphs through the production pipeline —
   OPEN BOOK → WAVEFORM → FILM FRAME → PLAY MARK — while four editorial
   chapters (SOURCE / VOICE / FRAME / PREMIERE) scroll over it, copy blocks
   alternating sides against the shape. Then pillars, the studio tools index,
   proof stats, and the closing CTA in the same editorial grid.
   ========================================================================== */

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import Reveal from "@/components/Reveal";
import InkParticlesScene from "@/components/concepts/InkParticlesScene";
import { STUDIO_TOOLS } from "@/lib/site-nav";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/* ── The four chapters the particle field morphs through ── */
const CHAPTERS: {
  num: string;
  kicker: string;
  pre: string;
  em: string;
  body: string;
  data: string;
  side: "left" | "right";
}[] = [
  {
    num: "01",
    kicker: "Chapter 01 · Source",
    pre: "It starts on the",
    em: "page.",
    body:
      "Manhwa, manga, and web novels — serialized stories with proven audiences and thousands of chapters of material. We read the source the way an adaptation studio reads it: panel by panel, beat by beat, deciding what survives the cut to screen.",
    data: "In — manhwa · manga · web novels",
    side: "left",
  },
  {
    num: "02",
    kicker: "Chapter 02 · Voice",
    pre: "Then it finds its",
    em: "voice.",
    body:
      "Narration carries retention in this genre, so the read is treated like a performance — 44 cinematic voices across four languages, paced and cut to hold a viewer at minute eleven, not just minute one.",
    data: "44 voices · 4 languages · studio-grade",
    side: "right",
  },
  {
    num: "03",
    kicker: "Chapter 03 · Frame",
    pre: "Light hits the",
    em: "frame.",
    body:
      "The AI Studio drafts anime stills to match the source; editors grade, time, and cut them against the narration until the episode plays like a show — not a slideshow.",
    data: "16:9 · graded · cut to the read",
    side: "left",
  },
  {
    num: "04",
    kicker: "Chapter 04 · Premiere",
    pre: "Press",
    em: "play.",
    body:
      "Thumbnails, titles, SEO, analytics — and channels REKVON runs end to end, premiering episodes millions watch every month. Publish, learn, repeat.",
    data: "Publish · grow · repeat",
    side: "right",
  },
];

/* ── Four pillars — this concept's editorial-index presentation ── */
const PILLARS = [
  {
    num: "01",
    title: "Creator Services",
    label: "The human studio",
    desc: "Editors, channel managers, and strategists who live in this niche — running the parts of a channel you shouldn't have to.",
    items: ["Video Editing", "Channel Management", "Content Strategy", "Thumbnail Design"],
    href: "/services/creators",
  },
  {
    num: "02",
    title: "AI Studio",
    label: "A production line in software",
    desc: "Seven tools that read panels, write narration, generate anime stills, and voice whole episodes. Days of production, finished in an afternoon.",
    items: ["Script Writing", "Voiceover", "Anime Images", "Panel Narration"],
    href: "#tools",
  },
  {
    num: "03",
    title: "Growth & Marketing",
    label: "Distribution that compounds",
    desc: "PR, paid promotion, SEO, and analytics aimed at the two numbers that matter: retention and reach.",
    items: ["PR Campaigns", "Paid Promotion", "SEO", "Analytics"],
    href: "/services/growth",
  },
  {
    num: "04",
    title: "Community & Tech",
    label: "The infrastructure",
    desc: "Discord servers, custom bots, and the engineering to ship whatever the channel needs next — a landing page or a full tool.",
    items: ["Discord Setup", "Bot Development", "Web Development", "Tech Support"],
    href: "/services/community",
  },
];

const STATS = [
  { v: "Millions", l: "Monthly views" },
  { v: "44", l: "Cinematic voices" },
  { v: "4", l: "Countries reached" },
  { v: "1", l: "Platform" },
];

export default function InkParticlesPage() {
  const reduced = useReducedMotion();
  const storyRef = useRef<HTMLDivElement | null>(null);
  const chaptersRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="lumen-bg overflow-x-clip text-bone">
      <MarketingNav />

      {/* Story region — the fixed particle field lives under hero + chapters
          and fades out as this region scrolls past. */}
      <div ref={storyRef} className="relative">
        <InkParticlesScene reduced={reduced} hostRef={storyRef} chaptersRef={chaptersRef} />
        <Hero reduced={reduced} />
        <Positioning />

        {/* Four full-viewport chapters drive the morph A→B→C→D. */}
        <div ref={chaptersRef} className="relative z-10">
          {/* Mobile-only ink wash so copy stays legible over centered shapes. */}
          <div className="pointer-events-none absolute inset-0 bg-ink/45 lg:hidden" aria-hidden />
          {CHAPTERS.map((c) => (
            <Chapter key={c.num} chapter={c} />
          ))}
        </div>
      </div>

      {/* Everything below slides over the (faded) field on an opaque base. */}
      <main className="lumen-bg relative z-10">
        <Pillars />
        <Tools />
        <Proof />
        <Closer />
      </main>
      <div className="lumen-bg relative z-10">
        <SiteFooter />
      </div>
    </div>
  );
}

/* ════════════════════════════════ HERO ════════════════════════════════ */
function Hero({ reduced }: { reduced: boolean }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 120);
    return () => clearTimeout(t);
  }, []);

  // Eased hero parallax — same choreography language as the live homepage.
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (contentRef.current) {
          contentRef.current.style.transform = `translateY(${y * 0.2}px)`;
          contentRef.current.style.opacity = `${Math.max(0, 1 - y / 580)}`;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <section className="relative flex h-[100svh] min-h-[640px] items-end overflow-hidden">
      {/* cinematic grade — keep the lower third legible over the book */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/40 via-transparent to-ink/85"
        aria-hidden
      />
      <div className="relative z-10 mx-auto w-full max-w-[1400px] px-5 pb-[12vh] sm:px-8">
        <div ref={contentRef} className="max-w-3xl will-change-transform">
          <div
            className={`mb-7 flex items-center gap-4 transition-all duration-700 ${
              revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
            }`}
          >
            <span className="kicker kicker-red">Cinematic Story Studio</span>
            <span className="h-px w-12 bg-line-2" aria-hidden />
            <span className="kicker">Ink &amp; Light</span>
          </div>

          <h1 className="display text-[clamp(2.75rem,8.5vw,7.5rem)]">
            <Line show={revealed} delay={120}>
              The story is ink.
            </Line>
            <Line show={revealed} delay={260}>
              We make it <span className="em-serif text-red">light.</span>
            </Line>
          </h1>

          <div
            className={`mt-8 flex flex-col gap-8 transition-all delay-[520ms] duration-700 sm:flex-row sm:items-end sm:gap-12 ${
              revealed ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
            }`}
          >
            <p className="max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              REKVON adapts manhwa, manga, and web novels into voiced, illustrated episodes — then
              runs the channels that premiere them to millions of viewers a month.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <MagneticButton href="/contact" variant="primary">
                Start a project <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
              <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
                <Play className="h-4 w-4" /> Watch the work
              </MagneticButton>
            </div>
          </div>
        </div>
      </div>

      {/* scroll cue */}
      <div className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2">
        <div className="flex flex-col items-center gap-2">
          <span className="kicker !text-[0.625rem] text-ash">Scroll — four states</span>
          <span className="h-8 w-px bg-gradient-to-b from-bone-dim to-transparent" aria-hidden />
        </div>
      </div>
    </section>
  );
}

function Line({ children, show, delay }: { children: ReactNode; show: boolean; delay: number }) {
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
    <section className="relative z-10">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-28 sm:px-8 sm:py-36 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Reveal>
            <p className="kicker kicker-red mb-8">What REKVON is</p>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="display text-balance text-[clamp(1.9rem,4.4vw,3.4rem)]">
              One studio carries the whole <span className="em-serif text-bone-dim">adaptation</span>{" "}
              — script, voice, frames, and the channel that premieres them.
            </h2>
          </Reveal>
        </div>
        <div className="lg:col-span-4 lg:col-start-9 lg:pt-3">
          <Reveal delay={160}>
            <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              Most creators in this niche stitch together five freelancers and three subscriptions.
              REKVON is the alternative: an AI production line with a human studio wrapped around
              it, accountable for the episode and for the channel it lives on.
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

/* ═════════════════════════════ CHAPTERS ═════════════════════════════ */
function Chapter({ chapter }: { chapter: (typeof CHAPTERS)[number] }) {
  const left = chapter.side === "left";
  return (
    <section className="relative flex min-h-[100svh] items-center">
      {/* desktop grade on the copy side — the shape stays clear opposite */}
      <div
        className={`pointer-events-none absolute inset-0 hidden lg:block ${
          left ? "bg-gradient-to-r" : "bg-gradient-to-l"
        } from-ink/60 via-transparent to-transparent`}
        aria-hidden
      />
      <div className="relative mx-auto grid w-full max-w-[1400px] grid-cols-1 px-5 py-24 sm:px-8 lg:grid-cols-12">
        <div className={left ? "lg:col-span-5" : "lg:col-span-5 lg:col-start-8"}>
          <Reveal>
            <span className="ghost-num block text-[6.5rem] sm:text-[9rem]" aria-hidden>
              {chapter.num}
            </span>
          </Reveal>
          <Reveal delay={70}>
            <p className="kicker kicker-red mb-5 mt-5">{chapter.kicker}</p>
          </Reveal>
          <Reveal delay={130}>
            <h2 className="display text-[clamp(2.1rem,5.2vw,4rem)]">
              {chapter.pre} <span className="em-serif text-red">{chapter.em}</span>
            </h2>
          </Reveal>
          <Reveal delay={190}>
            <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              {chapter.body}
            </p>
          </Reveal>
          <Reveal delay={250}>
            <div className="mt-8 flex items-center gap-4">
              <span className="h-px w-10 bg-line-2" aria-hidden />
              <p className="kicker text-ash">{chapter.data}</p>
            </div>
            {chapter.num === "04" && (
              <Link
                href="/contact"
                className="link-underline mt-6 inline-flex items-center gap-2 text-bone transition-colors hover:text-red"
              >
                Start your premiere <ArrowUpRight className="h-4 w-4" />
              </Link>
            )}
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
        <div className="mb-14 grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Reveal>
              <p className="kicker kicker-red mb-6">Four disciplines</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display text-balance text-[clamp(2rem,5vw,4rem)]">
                Built like a <span className="em-serif text-red">studio,</span> not a stack of
                subscriptions.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140} className="lg:col-span-4">
            <p className="max-w-sm text-pretty text-bone-dim">
              Everything a channel needs to go from idea to audience — picked à la carte or run as
              one team.
            </p>
          </Reveal>
        </div>

        <div className="border-b border-line">
          {PILLARS.map((p, i) => (
            <Reveal key={p.num} delay={i * 60} variant="fade">
              <article className="grid gap-5 border-t border-line py-10 sm:py-12 lg:grid-cols-12 lg:items-start lg:gap-8">
                <span className="ghost-num text-6xl sm:text-7xl lg:col-span-2" aria-hidden>
                  {p.num}
                </span>
                <div className="lg:col-span-3">
                  <h3 className="font-display text-2xl font-bold text-bone sm:text-3xl">
                    {p.title}
                  </h3>
                  <p className="kicker mt-3 !tracking-[0.18em] text-ash">{p.label}</p>
                </div>
                <div className="lg:col-span-6">
                  <p className="max-w-xl text-pretty text-base leading-relaxed text-bone-dim">
                    {p.desc}
                  </p>
                  <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2.5">
                    {p.items.map((it) => (
                      <li key={it} className="flex items-center gap-2.5 text-sm text-bone">
                        <span className="h-1 w-1 rounded-full bg-red" aria-hidden />
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href={p.href}
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors hover:text-red lg:col-span-1 lg:justify-self-end"
                >
                  {p.href.startsWith("#") ? "Tools" : "Explore"}
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═════════════════════════════ TOOLS ═════════════════════════════ */
function Tools() {
  return (
    <section id="tools" className="scroll-mt-20 border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="mb-14 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-6">The AI Studio — seven tools</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                The production line, <span className="em-serif text-red">tool by tool.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Each tool is one station of the pipeline. Together they take a raw chapter to a
              finished, voiced, illustrated episode.
            </p>
          </Reveal>
        </div>

        <div className="border-b border-line">
          {STUDIO_TOOLS.map((tool, i) => (
            <Reveal key={tool.title} delay={(i % 2) * 60} variant="fade">
              <Link
                href={tool.href}
                className="group grid grid-cols-1 gap-3 border-t border-line px-1 py-7 transition-colors duration-500 hover:bg-ink-2 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:px-3 sm:py-8"
              >
                <span className="kicker index-num text-ash sm:col-span-1">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
                  <tool.icon className="h-4 w-4 shrink-0 text-red" aria-hidden />
                  <h3 className="font-display text-xl font-bold text-bone">{tool.title}</h3>
                  {tool.tag && (
                    <span className="kicker !text-[0.5625rem] rounded-full border border-line px-2.5 py-1 text-red">
                      {tool.tag}
                    </span>
                  )}
                </div>
                <p className="kicker !tracking-[0.16em] text-ash sm:col-span-3">{tool.flow}</p>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-4">{tool.blurb}</p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red sm:col-span-1 sm:justify-self-end">
                  Open
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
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
    <section className="border-y border-line" aria-label="Studio proof">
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
        aria-hidden
      />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 text-center sm:px-8 sm:py-40">
        <Reveal>
          <p className="kicker kicker-red mb-8">Start a project</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.5rem,7.5vw,6.5rem)]">
            Your story is already written. Let&apos;s{" "}
            <span className="em-serif text-red">premiere</span> it.
          </h2>
        </Reveal>
        <Reveal delay={180}>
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
