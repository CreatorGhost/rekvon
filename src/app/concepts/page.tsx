import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";

/* Index of the five 3D homepage concepts. Each route is a complete,
   self-contained homepage built on the Midnight Reel system with its own
   Three.js signature scene. */
const CONCEPTS = [
  {
    href: "/",
    num: "01",
    title: "The Corridor",
    mechanic: "Scroll dolly · panel corridor → igniting screen — ★ SELECTED, now the live homepage",
    body: "A camera travels a corridor of floating manhwa panels that assemble into a premiere screen. The pipeline as one continuous cinematic shot.",
  },
  {
    href: "/concepts/ink-particles",
    num: "02",
    title: "Ink & Light",
    mechanic: "50k-particle morph · book → wave → frame → play",
    body: "One particle field morphs through the four states of production — source, voice, frame, premiere — as four editorial chapters scroll past.",
  },
  {
    href: "/concepts/production-reel",
    num: "03",
    title: "The Reel",
    mechanic: "Interactive 3D film reel · drag, scroll, arrows",
    body: "A film reel you actually drive. Every frame is a real studio tool or service; the locked frame opens its dossier beside the stage.",
  },
  {
    href: "/concepts/signal-network",
    num: "04",
    title: "The Signal",
    mechanic: "Living constellation · pulses along the network",
    body: "Pillars and tools as a calm 3D network with work visibly flowing through it. The most enterprise-grade read of the five.",
  },
  {
    href: "/concepts/studio-floor",
    num: "05",
    title: "The Floor",
    mechanic: "Isometric production line · a story core transforms",
    body: "READ → WRITE → VOICE → RENDER → PUBLISH. A glowing story core travels the line and transforms at every station. The business, literalized.",
  },
];

export default function ConceptsIndex() {
  return (
    <div className="lumen-bg min-h-screen text-bone">
      <MarketingNav />
      <main id="main-content">
        <section className="mx-auto max-w-[1400px] px-5 pb-20 pt-36 sm:px-8 sm:pb-28 sm:pt-44">
          <Image
            src="/rekvon-logo.png"
            alt="REKVON"
            width={220}
            height={48}
            priority
            className="mb-10 h-auto w-40 object-contain"
          />
          <p className="kicker kicker-red mb-6">Homepage concepts — five directions</p>
          <h1 className="display max-w-[20ch] text-[clamp(2.4rem,6vw,5rem)]">
            Five homepages. Five <span className="em-serif text-red">signatures.</span> One studio.
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
            Each concept is a complete homepage with its own Three.js centerpiece, built on the same
            Midnight Reel system — same palette, same type, a different way of showing the work.
          </p>

          <div className="mt-16 grid gap-px border border-line bg-line">
            {CONCEPTS.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                className="group grid gap-4 bg-ink p-7 transition-colors hover:bg-ink-2 sm:grid-cols-12 sm:items-baseline sm:gap-8 sm:p-9"
              >
                <span className="ghost-num text-5xl sm:col-span-1 sm:text-6xl" aria-hidden>
                  {c.num}
                </span>
                <div className="sm:col-span-4">
                  <h2 className="font-display text-2xl font-bold text-bone sm:text-3xl">{c.title}</h2>
                  <p className="kicker mt-2 !tracking-[0.18em] text-ash">{c.mechanic}</p>
                </div>
                <p className="text-sm leading-relaxed text-bone-dim sm:col-span-6 sm:text-base">{c.body}</p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bone transition-colors group-hover:text-red sm:col-span-1 sm:justify-self-end">
                  Open
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
