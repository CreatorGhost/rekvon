"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import MagneticButton from "@/components/site/MagneticButton";
import PanelDrift, { type DriftFlavor } from "@/components/site/PanelDrift";
import Reveal from "@/components/Reveal";
import { useReducedMotion } from "@/lib/use-reduced-motion";

type IconType = React.ComponentType<{ className?: string }>;

export type ServiceItem = {
  num: string;
  title: string;
  blurb: string;
  icon: IconType;
  items?: string[];
};

export interface ServicePageProps {
  kicker: string;
  title: string;
  /** The single emphasized word, rendered in serif italic vermillion. */
  emWord: string;
  intro: string;
  services: ServiceItem[];
  ctaTitle: string;
  ctaText: string;
  ctaHref: string;
  /** Which pipeline artifact drifts behind the hero (corridor motion system). */
  drift?: DriftFlavor;
}

export default function ServicePage({
  kicker,
  title,
  emWord,
  intro,
  services,
  ctaTitle,
  ctaText,
  ctaHref,
  drift = "mix",
}: ServicePageProps) {
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />
      <main id="main-content">
        <ServiceHero
          kicker={kicker}
          title={title}
          emWord={emWord}
          intro={intro}
          count={services.length}
          drift={drift}
        />
        <ServiceList services={services} />
        <ServiceCta title={ctaTitle} text={ctaText} href={ctaHref} />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ════════════════════════════════ HERO ════════════════════════════════ */
function ServiceHero({
  kicker,
  title,
  emWord,
  intro,
  count,
  drift,
}: {
  kicker: string;
  title: string;
  emWord: string;
  intro: string;
  count: number;
  drift: DriftFlavor;
}) {
  const reduced = useReducedMotion();
  // `animate` gates the masked clip-up reveal: it only turns on AFTER JS has
  // mounted and confirmed motion is allowed. Until then (SSR, no-JS, first
  // paint, reduced motion) the heading renders fully visible — the <h1> is
  // never stuck behind translateY(110%) / clipped without JS.
  const [animate, setAnimate] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (reduced) return;
    // Engage the clip-up on the next frame (paint one hidden frame), then
    // release on the following frame so the line slides up smoothly instead of
    // snapping. No-JS users never reach this, so they keep the visible default
    // above. Scheduling via rAF (not a synchronous setState in the body) also
    // avoids a cascading-render on mount.
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      setAnimate(true);
      raf2 = window.requestAnimationFrame(() => setRevealed(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [reduced]);

  const shown = !animate || revealed;

  return (
    <section className="relative overflow-hidden border-b border-line">
      {/* faint editorial column guides + top wash */}
      <div className="col-guides hidden md:block" aria-hidden />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(80% 60% at 18% 0%, rgba(226,54,43,0.10) 0%, transparent 58%)",
        }}
        aria-hidden
      />
      {/* corridor motion system — this service's pipeline artifact, adrift */}
      <PanelDrift flavor={drift} />

      <div className="relative mx-auto max-w-[1400px] px-5 pb-16 pt-32 sm:px-8 sm:pb-24 sm:pt-40 lg:pt-48">
        <div
          className={`mb-8 flex items-center gap-4 transition-all duration-700 ${
            shown ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          <span className="kicker kicker-red">{kicker}</span>
          <span className="h-px w-12 bg-line-2" />
          <span className="kicker index-num text-ash">
            {String(count).padStart(2, "0")} disciplines
          </span>
        </div>

        <div className="grid gap-y-10 lg:grid-cols-12 lg:gap-x-12">
          <h1 className="display col-span-full max-w-[14ch] text-[clamp(2.75rem,8vw,7rem)] lg:col-span-8">
            <HeroLine show={shown} animate={animate} delay={120}>
              {title}
            </HeroLine>
            <HeroLine show={shown} animate={animate} delay={260}>
              <span className="em-serif text-red">{emWord}</span>
            </HeroLine>
          </h1>

          <div className="lg:col-span-4 lg:self-end">
            <div
              className={`transition-all delay-[480ms] duration-700 ${
                shown ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
              }`}
            >
              <span className="block h-px w-16 bg-red" />
              <p className="mt-6 max-w-md text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                {intro}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroLine({
  children,
  show,
  animate,
  delay,
}: {
  children: React.ReactNode;
  show: boolean;
  /** When false (no JS / pre-mount / reduced motion) the line renders visible
   *  with no clipping transform, so the <h1> is never hidden. */
  animate: boolean;
  delay: number;
}) {
  return (
    <span className="line-mask block">
      {/* data-reveal gives the inner line the global reduced-motion / no-JS
          visibility safety net ([data-reveal]{opacity:1;transform:none}). */}
      <span
        data-reveal="up"
        className={`block ${show ? "is-visible" : ""}`}
        style={
          animate
            ? {
                transform: show ? "translateY(0)" : "translateY(110%)",
                transition: "transform 1000ms var(--ease-out)",
                transitionDelay: `${delay}ms`,
              }
            : undefined
        }
      >
        {children}
      </span>
    </span>
  );
}

/* ════════════════════════════════ LIST ════════════════════════════════ */
function ServiceList({ services }: { services: ServiceItem[] }) {
  return (
    <section className="mx-auto max-w-[1400px] px-5 sm:px-8">
      <Reveal>
        <div className="hair-bottom flex items-baseline justify-between py-7">
          <p className="kicker">What we run</p>
          <p className="kicker index-num text-ash">The full slate</p>
        </div>
      </Reveal>

      <div>
        {services.map((s, i) => (
          <ServiceRow key={s.num} service={s} index={i} />
        ))}
      </div>
    </section>
  );
}

function ServiceRow({ service, index }: { service: ServiceItem; index: number }) {
  const Icon = service.icon;
  return (
    <Reveal delay={Math.min(index * 60, 240)}>
      {/* Static editorial row — disciplines have no detail page, so no hover/
          glow affordance that would falsely promise navigation. */}
      <div className="hair-bottom grid grid-cols-1 items-start gap-x-8 gap-y-6 py-12 sm:py-14 lg:grid-cols-12 lg:py-16">
        {/* Index + icon */}
        <div className="flex items-center gap-6 lg:col-span-3 lg:flex-col lg:items-start lg:gap-8">
          <span
            className="ghost-num text-[clamp(3.5rem,9vw,7rem)] leading-none transition-colors duration-500"
            aria-hidden
          >
            {service.num}
          </span>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-bone-dim">
            <Icon className="h-5 w-5" />
          </span>
        </div>

        {/* Title + blurb */}
        <div className="lg:col-span-6">
          <h2 className="font-display text-[clamp(1.5rem,3.2vw,2.25rem)] font-bold leading-tight text-bone">
            {service.title}
          </h2>
          <p className="mt-3 max-w-xl text-pretty text-base leading-relaxed text-bone">
            {service.blurb}
          </p>
        </div>

        {/* Sub-items */}
        <div className="lg:col-span-3 lg:pt-2">
          {service.items && service.items.length > 0 && (
            <ul className="flex flex-wrap gap-x-6 gap-y-2.5 lg:flex-col lg:gap-2.5">
              {service.items.map((it) => (
                <li key={it} className="flex items-center gap-2.5 text-sm text-bone-dim">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-red" />
                  {it}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Reveal>
  );
}

/* ════════════════════════════════ CTA ════════════════════════════════ */
function ServiceCta({
  title,
  text,
  href,
}: {
  title: string;
  text: string;
  href: string;
}) {
  return (
    <section className="relative overflow-hidden border-t border-line">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 70% at 50% 120%, rgba(226,54,43,0.14), transparent 60%)",
        }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 sm:px-8 sm:py-36">
        <div className="grid items-end gap-y-10 lg:grid-cols-12 lg:gap-x-12">
          <div className="lg:col-span-8">
            <Reveal>
              <p className="kicker kicker-red mb-7">Start a project</p>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display max-w-[16ch] text-[clamp(2.25rem,6vw,5rem)]">{title}</h2>
            </Reveal>
          </div>
          <div className="lg:col-span-4 lg:pb-2">
            <Reveal delay={160}>
              <p className="max-w-sm text-pretty text-base leading-relaxed text-bone-dim">
                {text}
              </p>
              <div className="mt-8">
                <MagneticButton href={href} variant="primary">
                  Start a project <ArrowUpRight className="h-4 w-4" />
                </MagneticButton>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
