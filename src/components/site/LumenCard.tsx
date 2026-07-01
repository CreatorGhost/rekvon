"use client";

import Link from "next/link";
import type { ReactNode, PointerEvent, CSSProperties } from "react";

interface LumenCardProps {
  children: ReactNode;
  href?: string;
  external?: boolean;
  className?: string;
  /** Glow radius in px. */
  radius?: number;
  ariaLabel?: string;
}

/**
 * Extends the hero's Lumen interaction to any interactive surface: a soft
 * vermillion glow tracks the cursor inside the card and the hairline edge
 * lifts. Pointer position is written to CSS vars (--mx/--my) that the
 * `.lumen-card` styles read, so the effect is GPU-cheap and needs no per-frame
 * JS. Degrades silently on touch / reduced-motion (the glow simply never
 * appears without a hovering pointer). Renders as a Link, external <a>, or div.
 */
export default function LumenCard({
  children,
  href,
  external,
  className = "",
  radius = 220,
  ariaLabel,
}: LumenCardProps) {
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const cls = `lumen-card ${className}`;
  const style = { "--lumen-r": `${radius}px` } as CSSProperties;
  const content = (
    <>
      <span className="lumen-card__glow" aria-hidden />
      {children}
    </>
  );

  if (href) {
    return external ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cls}
        style={style}
        onPointerMove={onMove}
        aria-label={ariaLabel}
      >
        {content}
      </a>
    ) : (
      <Link href={href} className={cls} style={style} onPointerMove={onMove} aria-label={ariaLabel}>
        {content}
      </Link>
    );
  }

  return (
    <div className={cls} style={style} onPointerMove={onMove}>
      {content}
    </div>
  );
}
