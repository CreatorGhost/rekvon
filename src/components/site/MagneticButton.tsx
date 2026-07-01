"use client";

import Link from "next/link";
import { useRef, type ReactNode, type MouseEvent } from "react";

interface MagneticButtonProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
  variant?: "primary" | "ghost";
  external?: boolean;
  strength?: number;
  ariaLabel?: string;
}

/**
 * A button/link with a subtle magnetic pull toward the cursor. The label
 * tracks at half the container's offset for a layered, tactile feel.
 * No-ops on touch / reduced-motion (pointer events simply won't fire hover).
 */
export default function MagneticButton({
  children,
  href,
  onClick,
  className = "",
  variant = "primary",
  external = false,
  strength = 0.4,
  ariaLabel,
}: MagneticButtonProps) {
  const wrap = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  const move = (e: MouseEvent) => {
    const el = wrap.current;
    const lbl = label.current;
    if (!el || !lbl) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) * strength;
    const y = (e.clientY - r.top - r.height / 2) * strength;
    el.style.transform = `translate(${x}px, ${y}px)`;
    lbl.style.transform = `translate(${x * 0.4}px, ${y * 0.4}px)`;
  };

  const reset = () => {
    const el = wrap.current;
    const lbl = label.current;
    if (el) el.style.transform = "translate(0,0)";
    if (lbl) lbl.style.transform = "translate(0,0)";
  };

  const cls = `btn ${variant === "primary" ? "btn-primary" : "btn-ghost"} ${className}`;
  const inner = (
    <span
      ref={label}
      className="inline-flex items-center gap-2"
      style={{ transition: "transform 500ms var(--ease-out)" }}
    >
      {children}
    </span>
  );

  const sharedProps = {
    className: cls,
    onMouseMove: move,
    onMouseLeave: reset,
    "aria-label": ariaLabel,
    style: { transition: "transform 500ms var(--ease-out)" } as const,
  };

  return (
    <span ref={wrap} className="inline-block" style={{ transition: "transform 500ms var(--ease-out)" }}>
      {href ? (
        external ? (
          <a href={href} target="_blank" rel="noopener noreferrer" {...sharedProps}>
            {inner}
          </a>
        ) : (
          <Link href={href} {...sharedProps}>
            {inner}
          </Link>
        )
      ) : (
        <button type="button" onClick={onClick} {...sharedProps}>
          {inner}
        </button>
      )}
    </span>
  );
}
