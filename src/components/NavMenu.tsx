"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  desc?: string;
  external?: boolean;
};

const isActiveHref = (href: string, pathname: string) => {
  // Query-variant items (e.g. /novel?images) share a base path with another
  // item (/novel). Matching on the stripped path lit BOTH on /novel.
  // usePathname() carries no query string, so match a query/hash href only by
  // exact equality (never via the shared base) — guaranteeing one active item.
  if (href.includes("?") || href.startsWith("#")) return href === pathname;
  return href === pathname || (href !== "/" && pathname.startsWith(href));
};

/**
 * Shared hover/click dropdown used by the app Header (and available to any nav)
 * so the Studio tool list and site links never drift between navs. Active route
 * is highlighted via usePathname; closes on route change, outside-click, Escape.
 */
export default function NavMenu({
  label,
  items,
}: {
  label: string;
  items: NavItem[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const groupActive = items.some((i) => !i.external && isActiveHref(i.href, pathname));

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors ${
          groupActive || open ? "text-bone" : "text-bone-dim hover:text-bone"
        }`}
      >
        {label}
        <ChevronDown
          className={`h-3.5 w-3.5 text-ash transition-transform duration-300 ${open ? "rotate-180 text-red" : ""}`}
        />
      </button>

      {/* pt-2 bridges the hover gap so the panel doesn't close between button and menu */}
      <div
        className={`absolute left-0 top-full min-w-[260px] pt-2 transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="overflow-hidden rounded-sm border border-line bg-ink/95 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          {items.map((it) => {
            const active = !it.external && isActiveHref(it.href, pathname);
            const cls = `group flex flex-col gap-0.5 px-4 py-2.5 transition-colors ${
              active ? "bg-red/[0.07] text-bone" : "text-bone-dim hover:bg-ink-2 hover:text-bone"
            }`;
            const inner = (
              <>
                <span className="text-sm font-medium">{it.label}</span>
                {it.desc && <span className="text-xs leading-snug text-ash">{it.desc}</span>}
              </>
            );
            return it.external ? (
              <a key={it.href} href={it.href} target="_blank" rel="noopener noreferrer" className={cls}>
                {inner}
              </a>
            ) : (
              <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
