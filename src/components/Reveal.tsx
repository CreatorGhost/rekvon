"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type ElementType,
  type Ref,
} from "react";

type Variant = "up" | "fade" | "left" | "right" | "scale";

interface RevealProps {
  children: ReactNode;
  variant?: Variant;
  /** delay in ms (used for stagger) */
  delay?: number;
  className?: string;
  style?: CSSProperties;
  /** viewport amount before triggering (0–1) */
  amount?: number;
  as?: ElementType;
}

/**
 * Scroll-reveal wrapper. Adds `is-visible` once the element enters the
 * viewport; the actual transition lives in globals.css ([data-reveal]).
 * Honors prefers-reduced-motion via CSS.
 */
export default function Reveal({
  children,
  variant = "up",
  delay = 0,
  className = "",
  style,
  amount = 0.18,
  as: Tag = "div",
}: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: amount, rootMargin: "0px 0px -8% 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [amount]);

  const revealStyle = { ...style, "--reveal-delay": `${delay}ms` } as CSSProperties;

  return (
    <Tag
      ref={ref as Ref<HTMLElement>}
      data-reveal={variant}
      className={`${visible ? "is-visible" : ""} ${className}`}
      style={revealStyle}
    >
      {children}
    </Tag>
  );
}
