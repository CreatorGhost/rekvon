"use client";

import { useEffect, useState } from "react";

/**
 * Returns true when the user prefers reduced motion. False during SSR and the
 * first paint, then updates after mount — so heavy scroll choreography can be
 * swapped for a static fallback without a hydration mismatch.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}
