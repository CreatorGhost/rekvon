"use client";

import { ArrowUpRight, Play, Target, Compass } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import PanelDrift from "@/components/site/PanelDrift";
import Reveal from "@/components/Reveal";

/* Genres the studio adapts — rendered as clean hairline chips. */
const COVERAGE = [
  "System & Regression",
  "Betrayal & Revenge",
  "Money System",
  "Harem & Romance",
  "Reincarnation",
  "Overpowered MC",
  "Villain MC",
  "Academy",
  "Solo-Leveling Type",
];

/* The two reach figures that anchor the origin story. */
const REACH = [
  { v: "Millions", l: "Monthly viewers" },
  { v: "4", l: "Countries reached" },
];

export default function AboutPage() {
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />

      <main id="main-content">
        {/* ════════════════════════════ HERO ════════════════════════════ */}
        <section className="relative overflow-hidden border-b border-line">
          <div
            className="absolute inset-0"
            aria-hidden
            style={{
              background:
                "radial-gradient(ellipse 70% 60% at 50% -10%, rgba(226,54,43,0.10), transparent 55%)",
            }}
          />
          {/* the story starts at the source — drifting manhwa pages */}
          <PanelDrift flavor="source" />
          <div className="relative mx-auto max-w-[1400px] px-5 pb-24 pt-36 sm:px-8 sm:pb-32 sm:pt-44">
            <Reveal>
              <div className="mb-8 flex items-center gap-4">
                <span className="kicker kicker-red">About REKVON</span>
                <span className="h-px w-12 bg-line-2" />
                <span className="kicker">Cinematic Story Studio</span>
              </div>
            </Reveal>

            <h1 className="display max-w-[20ch] text-[clamp(2.5rem,8vw,7rem)]">
              <Reveal>
                <span className="block">We turn pages most will never</span>
              </Reveal>
              <Reveal delay={120}>
                <span className="block">
                  read into stories millions{" "}
                  <span className="em-serif text-red">watch.</span>
                </span>
              </Reveal>
            </h1>

            <Reveal delay={220}>
              <p className="mt-10 max-w-2xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                REKVON adapts the best manhwa, manga, and web novels into cinematic
                Hindi narrations — scripted, voiced, and visualized so an entire arc
                plays out like a film, without reading a single chapter.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════ ORIGIN ═══════════════════════════ */}
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Reveal>
                <p className="kicker kicker-red mb-6">The origin</p>
              </Reveal>
              <Reveal delay={80}>
                <span className="ghost-num block text-[clamp(5rem,14vw,11rem)] leading-none">
                  01
                </span>
              </Reveal>
              <Reveal delay={140}>
                <p className="mt-6 max-w-xs text-pretty text-sm leading-relaxed text-bone-dim">
                  One question, asked early: what if a chapter could be watched like
                  a movie — in the language our audience actually speaks?
                </p>
              </Reveal>

              <Reveal delay={200}>
                <div className="mt-12 grid grid-cols-2 gap-px border border-line bg-line">
                  {REACH.map((r) => (
                    <div key={r.l} className="bg-ink px-5 py-7">
                      <p className="display text-[clamp(1.75rem,4vw,2.75rem)] text-bone">
                        {r.v}
                      </p>
                      <p className="kicker mt-2 !text-[0.625rem]">{r.l}</p>
                    </div>
                  ))}
                </div>
              </Reveal>
            </div>

            <div className="lg:col-span-7 lg:col-start-6">
              <Reveal delay={120}>
                <h2 className="display text-[clamp(1.75rem,4vw,3rem)] text-balance">
                  A movie studio that runs on{" "}
                  <span className="em-serif text-bone-dim">software.</span>
                </h2>
              </Reveal>
              <div className="mt-8 space-y-6 text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                <Reveal delay={160}>
                  <p>
                    REKVON began with a simple idea — watch manhwa and web-novel
                    stories like a movie, in Hindi, with cinematic narration and
                    anime visuals. So we built the production line to make it real.
                  </p>
                </Reveal>
                <Reveal delay={220}>
                  <p>
                    An AI-native studio reads the panels, writes natural Hindi
                    scripts, generates consistent anime stills, and voices the whole
                    episode — end to end. Work that once took days of manual editing
                    now finishes in an afternoon.
                  </p>
                </Reveal>
                <Reveal delay={280}>
                  <p className="text-bone">
                    Today that work reaches millions of viewers across{" "}
                    <span className="text-bone">India, Pakistan, Bangladesh, and
                    Nepal.</span>{" "}
                    Every week we bring new arcs to life — revenge, system manhwa,
                    overpowered leads, and more — in the language they live in.
                  </p>
                </Reveal>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════════ MISSION + VISION ═══════════════════ */}
        <section className="border-b border-line bg-ink-2/40">
          <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
            <Reveal>
              <p className="kicker kicker-red mb-12">What drives the studio</p>
            </Reveal>

            <div className="grid gap-px border border-line bg-line md:grid-cols-2">
              <Reveal as="article" className="group bg-ink p-8 sm:p-12">
                <div className="mb-7 flex items-center gap-4">
                  <span className="flex h-12 w-12 items-center justify-center border border-line text-red transition-colors duration-500 group-hover:border-red">
                    <Target className="h-5 w-5" />
                  </span>
                  <span className="kicker">Our mission</span>
                </div>
                <h3 className="display text-[clamp(1.6rem,3.2vw,2.4rem)]">
                  Make great stories{" "}
                  <span className="em-serif text-red">watchable</span> for
                  everyone.
                </h3>
                <p className="mt-6 max-w-md text-pretty text-base leading-relaxed text-bone-dim">
                  Bring manhwa, manga, and web-novel stories to Hindi-speaking
                  audiences through AI-powered cinematic narration. No reading
                  required — just watch, listen, and live the arc.
                </p>
              </Reveal>

              <Reveal as="article" delay={100} className="group bg-ink p-8 sm:p-12">
                <div className="mb-7 flex items-center gap-4">
                  <span className="flex h-12 w-12 items-center justify-center border border-line text-red transition-colors duration-500 group-hover:border-red">
                    <Compass className="h-5 w-5" />
                  </span>
                  <span className="kicker">Our vision</span>
                </div>
                <h3 className="display text-[clamp(1.6rem,3.2vw,2.4rem)]">
                  A whole studio in{" "}
                  <span className="em-serif text-red">every</span> creator&apos;s
                  hands.
                </h3>
                <p className="mt-6 max-w-md text-pretty text-base leading-relaxed text-bone-dim">
                  Become the studio anime and manhwa creators reach for first — and
                  put cinematic-grade writing, voice, and visuals within reach of
                  every storyteller, not just the ones with a full production team.
                </p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ═══════════════════════ WHAT WE COVER ═══════════════════════ */}
        <section className="border-b border-line">
          <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <Reveal>
                  <p className="kicker kicker-red mb-5">What we cover</p>
                </Reveal>
                <Reveal delay={80}>
                  <h2 className="display max-w-[16ch] text-[clamp(1.9rem,4.4vw,3.25rem)] text-balance">
                    The arcs our audience{" "}
                    <span className="em-serif text-bone-dim">comes back for.</span>
                  </h2>
                </Reveal>
              </div>
              <Reveal delay={140}>
                <p className="max-w-xs text-pretty text-bone-dim">
                  Nine story types we adapt week after week — chosen for the way they
                  hold an audience to the last frame.
                </p>
              </Reveal>
            </div>

            <Reveal delay={120}>
              <ul className="mt-14 flex flex-wrap gap-3">
                {COVERAGE.map((genre, i) => (
                  <li
                    key={genre}
                    className="group inline-flex items-center gap-3 border border-line px-5 py-3 transition-colors duration-300 hover:border-line-2"
                  >
                    <span className="kicker index-num text-ash transition-colors duration-300 group-hover:text-red">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm text-bone">{genre}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════ CONTACT ═══════════════════════════ */}
        <section className="relative overflow-hidden">
          <div
            className="absolute inset-0"
            aria-hidden
            style={{
              background:
                "radial-gradient(ellipse 60% 70% at 50% 120%, rgba(226,54,43,0.14), transparent 60%)",
            }}
          />
          <div className="relative mx-auto max-w-[1400px] px-5 py-28 text-center sm:px-8 sm:py-40">
            <Reveal>
              <p className="kicker kicker-red mb-8">Work with REKVON</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display mx-auto max-w-[16ch] text-[clamp(2.4rem,7vw,6rem)]">
                Have a story worth{" "}
                <span className="em-serif text-red">telling?</span>
              </h2>
            </Reveal>
            <Reveal delay={150}>
              <p className="mx-auto mt-8 max-w-xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                Collaborations, business inquiries, or a chapter you think deserves
                the cinematic treatment — we read every message.
              </p>
            </Reveal>
            <Reveal delay={220}>
              <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
                <MagneticButton href="/contact" variant="primary">
                  Start a project <ArrowUpRight className="h-4 w-4" />
                </MagneticButton>
                <MagneticButton href="https://www.youtube.com/@REKVON" external variant="ghost">
                  <Play className="h-4 w-4" /> Watch on YouTube
                </MagneticButton>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
