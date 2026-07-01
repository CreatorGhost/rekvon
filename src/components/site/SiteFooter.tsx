import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SERVICES, STUDIO_TOOLS, SOCIALS } from "@/lib/site-nav";

export default function SiteFooter() {
  return (
    <footer className="relative border-t border-line bg-ink">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
        {/* Top: statement + sitemap */}
        <div className="grid gap-12 py-16 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-5">
            <p className="kicker kicker-red">REKVON</p>
            <p className="mt-5 max-w-md font-display text-2xl font-bold leading-tight text-bone text-balance">
              Cinematic stories, built end to end — and the studio behind the creators who tell them.
            </p>
            <a
              href="mailto:rekvonyt@gmail.com"
              className="mt-6 inline-flex items-center gap-2 text-bone-dim transition-colors hover:text-bone link-underline"
            >
              rekvonyt@gmail.com
            </a>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-7">
            <FooterCol title="Studio" links={STUDIO_TOOLS.map((t) => ({ label: t.title, href: t.href }))} />
            <FooterCol title="Services" links={SERVICES.map((s) => ({ label: s.title, href: s.href }))} />
            {/* Company is marketing-only: no Settings/Logs here — those are
                per-device app config and live in the app Header, surfaced in
                context the moment a tool user needs them. */}
            <FooterCol
              title="Company"
              links={[
                { label: "About", href: "/about" },
                { label: "Contact", href: "/contact" },
              ]}
            />
            {/* Connect mirrors the /contact channel picker (Discord first). */}
            <FooterCol
              title="Connect"
              links={SOCIALS.map((s) => ({ label: s.label, href: s.href, external: true }))}
            />
          </div>
        </div>

        {/* Giant wordmark */}
        <div className="overflow-hidden border-t border-line py-8" aria-hidden="true">
          <p className="font-display text-[18vw] font-extrabold leading-[0.8] tracking-tighter text-bone/[0.04] select-none">
            REKVON
          </p>
        </div>

        {/* Fine print */}
        <div className="flex flex-col gap-3 border-t border-line py-6 text-xs text-ash sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} REKVON Studio. All rights reserved.</p>
          <p className="kicker !text-[0.625rem]">Cinematic Story Studio</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string; external?: boolean }[];
}) {
  return (
    <div>
      <p className="kicker mb-4">{title}</p>
      <ul className="space-y-2.5">
        {links.map((l) => (
          <li key={l.label + l.href}>
            {l.external ? (
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1 text-sm text-bone-dim transition-colors hover:text-bone"
              >
                {l.label}
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
            ) : (
              <Link href={l.href} className="text-sm text-bone-dim transition-colors hover:text-bone">
                {l.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
