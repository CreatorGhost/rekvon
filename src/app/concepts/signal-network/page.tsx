"use client";

/* ============================================================================
   Concept 04 — "The Signal" (signal-network)
   Enterprise-calm homepage: the studio rendered as a living network. Scroll
   moves the camera through three eased stages (wide → AI Studio hub → pulse
   traffic), each annotated in business terms. Below: a 5-row process ledger,
   the four pillars as a quiet index, the seven studio tools as a wire index,
   the proof stats, and a closing CTA. Built on the Midnight Reel system.
   ========================================================================== */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import Reveal from "@/components/Reveal";
import SignalNetworkScene from "@/components/concepts/SignalNetworkScene";
import { STUDIO_TOOLS, SERVICES } from "@/lib/site-nav";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/* — Stage annotations: what the camera is looking at, in business terms — */
const STAGES = [
  {
    label: "Wide",
    kicker: "01 / The network",
    body: "Four disciplines and seven production tools, wired as one studio. Every line is a handoff we run daily.",
  },
  {
    label: "Hub",
    kicker: "02 / The AI Studio hub",
    body: "Most traffic routes through here — scripts written, 44 voices cast, anime frames generated. A production line in software.",
  },
  {
    label: "Traffic",
    kicker: "03 / The traffic",
    body: "Each pulse is a chapter in motion — sourced, scripted, voiced, edited, published. This is what millions watch arrive.",
  },
];

/* — How work moves through REKVON: the 5-row process ledger — */
const PROCESS = [
  {
    num: "01",
    title: "Source",
    desc: "A chapter arrives — manhwa, manga, or web novel. Research distills it into a working brief: arcs, characters, the hook worth opening on.",
    uses: "Research",
  },
  {
    num: "02",
    title: "Script",
    desc: "The brief becomes retention-built narration — panel by panel or chapter by chapter, paced for YouTube rather than the page.",
    uses: "Panel Script Writer · YouTube Creator · Top 10 Generator",
  },
  {
    num: "03",
    title: "Voice & frames",
    desc: "44 cinematic voices across 4 languages read the script while consistent anime stills are generated to carry every beat.",
    uses: "Audio Generator · Image Generator · Video Creator",
  },
  {
    num: "04",
    title: "Edit & package",
    desc: "Human editors cut the episode, design the thumbnail, and stage the upload on the channel calendar.",
    uses: "Video Editing · Thumbnail Design · Channel Management",
  },
  {
    num: "05",
    title: "Publish & grow",
    desc: "The premiere ships. SEO, paid promotion, and analytics compound the reach; Discord and custom bots keep the audience close.",
    uses: "SEO · PR Campaigns · Analytics · Discord & Bots",
  },
];

/* — The four pillars as a quiet index. Three come straight from SERVICES;
     the AI Studio is the product itself, so it points at the tool index. — */
const PILLAR_INDEX = [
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
    blurb: "A production line in software — reads panels, writes narration, generates frames, and voices entire episodes.",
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

const STATS = [
  { v: "Millions", l: "Monthly views" },
  { v: "44", l: "Cinematic voices" },
  { v: "4", l: "Countries reached" },
  { v: "1", l: "Platform" },
];

export default function SignalNetworkPage() {
  const reduced = useReducedMotion();
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />
      <HeroNetwork reduced={reduced} />
      <main>
        {reduced && <StagesStatic />}
        <Positioning />
        <ProcessLedger />
        <PillarsIndex />
        <ToolIndex />
        <StatsBand />
        <Closer />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ════════════════════════════════ HERO ════════════════════════════════
   A 400vh runway with a sticky viewport. Scroll progress feeds the scene via
   a mutable ref (the scene eases toward it — never raw); React state changes
   only on stage transitions so annotation cross-fades stay cheap. Under
   reduced motion the runway collapses to one viewport with a static frame. */
function HeroNetwork({ reduced }: { reduced: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const heroContentRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [stage, setStage] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrapRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const total = rect.height - window.innerHeight;
        const p = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 0;
        progressRef.current = p;
        setStage(p < 0.34 ? 0 : p < 0.67 ? 1 : 2);
        const hc = heroContentRef.current;
        if (hc) {
          const o = Math.max(0, 1 - p / 0.16);
          hc.style.opacity = String(o);
          hc.style.transform = `translateY(${p * -90}px)`;
          hc.style.visibility = o <= 0.02 ? "hidden" : "visible";
        }
        if (cueRef.current) cueRef.current.style.opacity = String(Math.max(0, 1 - p / 0.08));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <section ref={wrapRef} className={reduced ? "relative" : "relative h-[400vh]"}>
      <div
        className={`${reduced ? "relative" : "sticky top-0"} h-[100svh] min-h-[640px] overflow-hidden`}
      >
        <SignalNetworkScene reduced={reduced} progress={progressRef} />

        {/* cinematic grades — keep the lower third legible, let the network read */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/50 via-transparent to-ink" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 70% at 50% 38%, transparent 0%, rgba(8,7,6,0.5) 100%)",
          }}
        />

        {/* hero content — fades out as the camera leaves the wide stage */}
        <div className="pointer-events-none relative z-10 mx-auto flex h-full max-w-[1400px] flex-col justify-end px-5 pb-[11vh] sm:px-8">
          <div ref={heroContentRef} className="will-change-transform">
            <div
              className={`mb-7 flex items-center gap-4 transition-all duration-700 ${
                revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
              }`}
            >
              <span className="kicker kicker-red">Concept 04 — The Signal</span>
              <span className="h-px w-12 bg-line-2" />
              <span className="kicker">Cinematic story studio</span>
            </div>

            <h1 className="display max-w-[16ch] text-[clamp(2.6rem,7.5vw,7rem)]">
              <HeroLine show={revealed} delay={120}>
                Every chapter you send
              </HeroLine>
              <HeroLine show={revealed} delay={260}>
                comes back a <span className="em-serif text-red">premiere.</span>
              </HeroLine>
            </h1>

            <div
              className={`mt-8 flex flex-col gap-8 transition-all duration-700 delay-[520ms] sm:flex-row sm:items-end sm:justify-between ${
                revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              <p className="max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                Manhwa, manga, and web novels move through one connected studio — scripted, voiced,
                illustrated, edited, and published to channels millions already watch.
              </p>
              <div className="pointer-events-auto flex flex-wrap items-center gap-3">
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

        {/* stage annotations — top-left, cross-fading per stage */}
        {!reduced && (
          <div className="pointer-events-none absolute left-5 top-24 z-10 sm:left-8 sm:top-28">
            {STAGES.map((s, i) => (
              <div
                key={s.kicker}
                className="absolute left-0 top-0 w-[16.5rem] border-l border-line-2 pl-5 transition-all duration-700 sm:w-[19rem]"
                style={{
                  opacity: stage === i ? 1 : 0,
                  transform: stage === i ? "translateY(0)" : "translateY(12px)",
                }}
                aria-hidden={stage !== i}
              >
                <p className="kicker kicker-red">{s.kicker}</p>
                <p className="mt-2.5 text-sm leading-relaxed text-bone-dim">{s.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* stage rail — right edge, mono index */}
        {!reduced && (
          <div className="pointer-events-none absolute bottom-24 right-5 z-10 hidden flex-col items-end gap-3 sm:right-8 sm:flex">
            {STAGES.map((s, i) => (
              <div key={s.label} className="flex items-center gap-3">
                <span
                  className="kicker !text-[0.5625rem] transition-colors duration-500"
                  style={{ color: stage === i ? "var(--red)" : "var(--ash)" }}
                >
                  0{i + 1} — {s.label}
                </span>
                <span
                  className="h-px w-8 transition-colors duration-500"
                  style={{ background: stage === i ? "var(--red)" : "var(--line)" }}
                />
              </div>
            ))}
          </div>
        )}

        {/* scroll cue */}
        <div ref={cueRef} className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2">
          <div className="flex flex-col items-center gap-2">
            <span className="kicker !text-[0.625rem] text-ash">Scroll</span>
            <span className="h-8 w-px bg-gradient-to-b from-bone-dim to-transparent" />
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

/* Reduced motion: the three camera stages become a stacked, readable strip. */
function StagesStatic() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-16 sm:grid-cols-3 sm:px-8">
        {STAGES.map((s) => (
          <div key={s.kicker} className="border-l border-line-2 pl-5">
            <p className="kicker kicker-red">{s.kicker}</p>
            <p className="mt-2.5 text-sm leading-relaxed text-bone-dim">{s.body}</p>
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
            <p className="kicker kicker-red mb-8">The position</p>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="display text-[clamp(1.9rem,4.4vw,3.5rem)] text-balance">
              A serious channel is a supply chain. We run{" "}
              <span className="em-serif text-bone-dim">every</span> link of it.
            </h2>
          </Reveal>
        </div>
        <div className="lg:col-span-5 lg:pt-3">
          <Reveal delay={160}>
            <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
              Five freelancers and three subscriptions make a bottleneck, not a studio. REKVON wires
              writing, voice, frames, editing, growth, and tech into one system — so nothing stalls
              between handoffs, and every episode ships on schedule.
            </p>
            <Link
              href="/about"
              className="link-underline mt-6 inline-flex items-center gap-2 text-bone transition-colors hover:text-red"
            >
              How the studio works <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════ PROCESS LEDGER ════════════════════════ */
function ProcessLedger() {
  return (
    <section className="border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <Reveal>
          <p className="kicker kicker-red mb-5">The process</p>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="display max-w-[18ch] text-[clamp(2rem,5vw,4rem)]">
            How work <span className="em-serif text-red">moves</span> through REKVON.
          </h2>
        </Reveal>

        <div className="mt-16 border-t border-line">
          {PROCESS.map((row, i) => (
            <Reveal key={row.num} delay={i * 60} variant="fade">
              <div className="group grid gap-3 border-b border-line py-8 transition-colors duration-500 hover:bg-ink-2/60 sm:grid-cols-12 sm:items-baseline sm:gap-8 sm:py-10">
                <span className="ghost-num text-4xl sm:col-span-1 sm:text-5xl" aria-hidden>
                  {row.num}
                </span>
                <h3 className="font-display text-2xl font-bold text-bone sm:col-span-3">
                  {row.title}
                </h3>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-5 sm:text-base">
                  {row.desc}
                </p>
                <p className="kicker !text-[0.625rem] !tracking-[0.16em] text-ash sm:col-span-3 sm:text-right">
                  {row.uses}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════ PILLARS — QUIET INDEX ═══════════════════════ */
function PillarsIndex() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <Reveal>
            <p className="kicker kicker-red">Four disciplines</p>
          </Reveal>
          <Reveal delay={100}>
            <p className="kicker text-ash">Picked à la carte, or run as one team</p>
          </Reveal>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {PILLAR_INDEX.map((p, i) => (
            <Reveal key={p.num} delay={i * 80} variant="fade" className="h-full">
              <div className="flex h-full flex-col bg-ink p-7">
                <span className="kicker index-num kicker-red">{p.num}</span>
                <h3 className="mt-5 font-display text-xl font-bold text-bone">{p.title}</h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{p.blurb}</p>
                <ul className="mt-6 space-y-2 border-t border-line pt-5">
                  {p.items.map((it) => (
                    <li key={it} className="flex items-center gap-2.5 text-xs text-bone-dim">
                      <span className="h-1 w-1 rounded-full bg-red" aria-hidden />
                      {it}
                    </li>
                  ))}
                </ul>
                <Link
                  href={p.href}
                  className="group mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors hover:text-red"
                >
                  {p.href.startsWith("#") ? "See the tools" : "Explore"}
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════ STUDIO TOOLS — WIRE INDEX ═══════════════════════ */
function ToolIndex() {
  return (
    <section id="tools" className="scroll-mt-20 border-t border-line bg-ink-2/40">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Reveal>
              <p className="kicker kicker-red mb-5">The AI Studio</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2rem,5vw,4rem)]">
                Seven tools on the <span className="em-serif text-red">wire.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <p className="max-w-sm text-pretty text-bone-dim">
              Every satellite in the network above is real software. Each one moves a chapter a
              step closer to a finished, voiced, illustrated episode.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 border-t border-line">
          {STUDIO_TOOLS.map((tool, i) => (
            <Reveal key={tool.title} delay={i * 50} variant="fade">
              <Link
                href={tool.href}
                className="group grid gap-2 border-b border-line py-7 transition-colors duration-500 hover:bg-ink-2/60 sm:grid-cols-12 sm:items-baseline sm:gap-8"
              >
                <span className="kicker index-num text-ash sm:col-span-1">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="flex items-center gap-3 sm:col-span-3">
                  <h3 className="font-display text-lg font-bold text-bone transition-colors duration-300 group-hover:text-red">
                    {tool.title}
                  </h3>
                  {tool.tag && (
                    <span className="kicker !text-[0.5rem] rounded-full border border-line px-2 py-0.5 text-red">
                      {tool.tag}
                    </span>
                  )}
                </span>
                <span className="kicker !text-[0.625rem] !tracking-[0.16em] text-ash sm:col-span-3">
                  {tool.flow}
                </span>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-4">{tool.blurb}</p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red sm:col-span-1 sm:justify-self-end">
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
function StatsBand() {
  return (
    <section className="border-t border-line">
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
    <section className="relative overflow-hidden border-t border-line">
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
          <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.4rem,7vw,6.5rem)]">
            The network is live. Put your story in{" "}
            <span className="em-serif text-red">motion.</span>
          </h2>
        </Reveal>
        <Reveal delay={160}>
          <p className="mx-auto mt-8 max-w-xl text-pretty text-base leading-relaxed text-bone-dim">
            Bring a channel, a license, or just a chapter you believe in. We&apos;ll map it onto the
            line and tell you exactly what ships, and when.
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
