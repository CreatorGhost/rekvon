"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X, Plus } from "lucide-react";
import { SERVICES, STUDIO_TOOLS } from "@/lib/site-nav";

export default function MarketingNav() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState<"services" | "studio" | null>(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close menus on route change / escape
  useEffect(() => {
    setOpen(null);
    setMobile(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(null), setMobile(false));
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobile ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobile]);

  return (
    <>
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-[background,border-color] duration-500 ${
        scrolled || open
          ? "bg-ink/95 border-b border-line lg:bg-ink/85 lg:backdrop-blur-xl"
          : "bg-transparent border-b border-transparent"
      }`}
      onMouseLeave={() => setOpen(null)}
    >
      {/* WCAG 2.4.1 — first tab stop jumps past the nav (visible only on focus) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:bg-red focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
        <div className="flex h-[76px] items-center justify-between gap-6">
          {/* Brand + nav grouped on the LEFT, so the links read as one unit
              with the wordmark instead of floating in the centre of the bar. */}
          <div className="flex items-center gap-5 lg:gap-7">
            <Link href="/" className="flex items-center gap-3 group shrink-0" aria-label="REKVON home">
              <Image
                src="/rekvon-logo.png"
                alt="REKVON"
                width={1077}
                height={231}
                preload
                sizes="122px"
                className="h-[26px] w-[122px] shrink-0 object-contain object-left transition-opacity duration-300 group-hover:opacity-70"
              />
            </Link>

            {/* hairline separates the wordmark from the nav (desktop only) */}
            <span className="hidden lg:block h-6 w-px bg-line-2" aria-hidden="true" />

            {/* Desktop nav */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
              <Dropdown
                label="Services"
                active={open === "services"}
                isRoute={pathname.startsWith("/services")}
                onOpen={() => setOpen("services")}
                onToggle={() => setOpen((o) => (o === "services" ? null : "services"))}
              />
              <Dropdown
                label="AI Studio"
                active={open === "studio"}
                isRoute={STUDIO_TOOLS.some((t) => t.href === pathname)}
                onOpen={() => setOpen("studio")}
                onToggle={() => setOpen((o) => (o === "studio" ? null : "studio"))}
              />
              <TopLink href="/about" label="About" active={pathname === "/about"} onEnter={() => setOpen(null)} />
              <TopLink href="/contact" label="Contact" active={pathname === "/contact"} onEnter={() => setOpen(null)} />
            </nav>
          </div>

          {/* Right */}
          <div className="hidden lg:flex items-center gap-5">
            <a
              href="https://www.youtube.com/@REKVON"
              target="_blank"
              rel="noopener noreferrer"
              className="kicker link-underline py-2.5 text-bone-dim hover:text-bone transition-colors"
            >
              YouTube
            </a>
            <Link
              href="/contact"
              className="group inline-flex items-center gap-2 rounded-sm bg-red-cta px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red"
            >
              Start a project
              <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          {/* Mobile trigger */}
          <button
            type="button"
            onClick={() => setMobile((m) => !m)}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center text-bone"
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-expanded={mobile}
          >
            {mobile ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Desktop dropdown panel */}
      <div
        id="marketing-nav-panel"
        className={`hidden lg:block absolute inset-x-0 top-full origin-top overflow-hidden transition-all duration-400 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="bg-ink/95 backdrop-blur-xl border-b border-line">
          <div className="mx-auto max-w-[1400px] px-5 sm:px-8 py-8">
            {open === "services" && (
              <div className="grid grid-cols-3 gap-px bg-line">
                {SERVICES.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    className="group bg-ink p-6 transition-colors hover:bg-ink-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="kicker index-num">{s.num}</span>
                      <s.icon className="h-5 w-5 text-ash transition-colors group-hover:text-red" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-bone">{s.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{s.blurb}</p>
                  </Link>
                ))}
              </div>
            )}
            {open === "studio" && (
              <div className="grid grid-cols-3 xl:grid-cols-4 gap-px bg-line">
                {STUDIO_TOOLS.map((t) => (
                  <Link
                    key={t.title}
                    href={t.href}
                    className="group bg-ink p-5 transition-colors hover:bg-ink-2"
                  >
                    <div className="flex items-center gap-3">
                      <t.icon className="h-5 w-5 text-ash transition-colors group-hover:text-red" />
                      <span className="font-display text-[15px] font-bold text-bone">{t.title}</span>
                    </div>
                    <p className="mt-2 kicker !tracking-[0.18em] text-ash">{t.flow}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

    </header>

      {/* Mobile sheet — rendered OUTSIDE <header> on purpose. The scrolled
          header uses backdrop-filter, which makes it the containing block for a
          position:fixed descendant and collapsed this panel to 0 height once
          scrolled. As a sibling, its containing block is the viewport, so it
          always fills the screen when open. */}
      <div
        className={`lg:hidden fixed inset-x-0 top-[76px] bottom-0 z-40 bg-ink transition-[opacity,transform] duration-400 ${
          mobile ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0 -translate-y-2"
        }`}
      >
        {/* Ordered by intent for phone users: convert → trust → browse.
            The primary CTA leads; the long 7-tool Studio list sits last. */}
        <div className="h-full overflow-y-auto px-5 py-8">
          <Link
            href="/contact"
            className="flex items-center justify-center gap-2 rounded-sm bg-red-cta px-4 py-4 text-sm font-semibold text-white transition-colors hover:bg-red"
          >
            Start a project <ArrowUpRight className="h-4 w-4" />
          </Link>
          <div className="mb-8 mt-8 grid gap-px bg-line">
            <Link href="/about" className="bg-ink py-4 font-display text-2xl font-bold text-bone">About</Link>
            <Link href="/contact" className="bg-ink py-4 font-display text-2xl font-bold text-bone">Contact</Link>
          </div>
          <MobileGroup title="Services" items={SERVICES.map((s) => ({ label: s.title, href: s.href }))} />
          <MobileGroup title="AI Studio" items={STUDIO_TOOLS.map((t) => ({ label: t.title, href: t.href, sub: t.flow }))} />
        </div>
      </div>
    </>
  );
}

function TopLink({
  href, label, active, onEnter,
}: { href: string; label: string; active: boolean; onEnter: () => void }) {
  return (
    <Link
      href={href}
      onMouseEnter={onEnter}
      className={`px-4 py-2 text-sm font-medium transition-colors ${
        active ? "text-bone" : "text-bone-dim hover:text-bone"
      }`}
    >
      {label}
    </Link>
  );
}

function Dropdown({
  label, active, isRoute, onOpen, onToggle,
}: {
  label: string;
  active: boolean;
  isRoute: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      // Hover opens the menu (enhancement). Click toggles it, which also
      // covers keyboard (Enter/Space natively fire a button's onClick) and
      // desktop-touch users — fixing the prior hover-only WCAG 2.1.1 gap.
      // (No onFocus-open: a pointer click focuses then clicks, which would
      //  open-then-immediately-toggle-closed. Native click handles keyboard.)
      onMouseEnter={onOpen}
      onClick={onToggle}
      className={`group flex items-center gap-1.5 px-4 py-2 text-sm font-medium transition-colors ${
        active || isRoute ? "text-bone" : "text-bone-dim hover:text-bone"
      }`}
      aria-haspopup="true"
      aria-expanded={active}
      aria-controls="marketing-nav-panel"
    >
      {label}
      <Plus
        className={`h-3.5 w-3.5 text-ash transition-transform duration-300 ${active ? "rotate-45 text-red" : ""}`}
      />
    </button>
  );
}

function MobileGroup({
  title,
  items,
}: {
  title: string;
  items: { label: string; href: string; sub?: string }[];
}) {
  return (
    <div className="mb-8">
      <p className="kicker mb-3">{title}</p>
      <div className="grid gap-px bg-line">
        {items.map((it) => (
          <Link key={it.label + it.href} href={it.href} className="flex items-center justify-between gap-3 bg-ink py-3.5">
            <span className="flex flex-col">
              <span className="text-lg text-bone">{it.label}</span>
              {it.sub && <span className="kicker mt-1 !tracking-[0.18em] text-ash">{it.sub}</span>}
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-ash" />
          </Link>
        ))}
      </div>
    </div>
  );
}
