"use client";

import { type ReactNode } from "react";

interface MarqueeProps {
  items: string[];
  /** seconds for one full loop */
  duration?: number;
  separator?: ReactNode;
  className?: string;
}

/**
 * Seamless editorial marquee. Duplicates the track once and translates -50%
 * so the loop is continuous. Pauses on hover. Disabled under reduced-motion.
 */
export default function Marquee({
  items,
  duration = 38,
  separator,
  className = "",
}: MarqueeProps) {
  const sep = separator ?? <Diamond />;
  const Row = () => (
    <div className="marquee-track" aria-hidden>
      {items.map((item, i) => (
        <span key={i} className="inline-flex items-center">
          <span className="px-6 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-bone/85">
            {item}
          </span>
          <span className="text-red">{sep}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      className={`marquee group relative overflow-hidden ${className}`}
      style={{ ["--marquee-dur" as string]: `${duration}s` }}
    >
      <div className="flex w-max">
        <Row />
        <Row />
      </div>
      {/* edge fades */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 sm:w-40 bg-gradient-to-r from-ink to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 sm:w-40 bg-gradient-to-l from-ink to-transparent" />
    </div>
  );
}

function Diamond() {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden>
      <rect x="4" y="0" width="5.66" height="5.66" transform="rotate(45 4 0)" />
    </svg>
  );
}
