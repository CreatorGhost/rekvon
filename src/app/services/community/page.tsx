"use client";

import {
  MessageSquare,
  Users,
  Bot,
  Globe,
  Wrench,
  Crown,
} from "lucide-react";
import ServicePage, { type ServiceItem } from "@/components/site/ServicePage";

const SERVICES: ServiceItem[] = [
  {
    num: "01",
    title: "Discord Server Setup",
    icon: MessageSquare,
    blurb:
      "A server built like a product — clear channel architecture, role and permission tiers, verification, and moderation guardrails in place from day one. Hand it over ready for the first thousand members.",
    items: ["Channel architecture", "Roles & permissions", "Verification gates", "Moderation setup"],
  },
  {
    num: "02",
    title: "Community Management",
    icon: Users,
    blurb:
      "Moderators who keep the room warm and on-topic — events, drops, conversation prompts, and a steady pulse of activity so a quiet server turns into one members come back to daily.",
    items: ["Active moderation", "Events & drops", "Member growth", "Daily engagement"],
  },
  {
    num: "03",
    title: "Bot Development",
    icon: Bot,
    blurb:
      "Custom Discord and Telegram bots for the jobs you keep doing by hand — release pings, role automation, moderation, and submissions. Written to your spec, hosted, and maintained.",
    items: ["Discord & Telegram", "Role automation", "Release pings", "Moderation tooling"],
  },
  {
    num: "04",
    title: "Website Development",
    icon: Globe,
    blurb:
      "Landing pages, creator portfolios, and bespoke tools built fast and built to last — clean, responsive, and quick to load. The same stack and standard behind this site.",
    items: ["Landing pages", "Portfolio sites", "Custom tools", "Responsive & fast"],
  },
  {
    num: "05",
    title: "Tech Support",
    icon: Wrench,
    blurb:
      "The plumbing handled — domains, hosting, API integrations, and the breakages that surface at the worst moment. One line to a developer who already knows your stack.",
    items: ["Domains & hosting", "API integrations", "Troubleshooting", "On-call fixes"],
  },
  {
    num: "06",
    title: "Premium Services",
    icon: Crown,
    blurb:
      "The work that doesn't fit a tidy box — a full pipeline, a custom app, an integration nobody else will touch. Bring the problem; we'll scope it and build it end to end.",
    items: ["Custom pipelines", "Bespoke apps", "End-to-end builds", "Scoped to fit"],
  },
];

export default function CommunityTechPage() {
  return (
    <ServicePage
      kicker="Community & Tech"
      title="The infrastructure under the"
      emWord="audience."
      intro="Discord servers, custom bots, websites, and the engineering to ship whatever the channel needs next — built like products, maintained like infrastructure, run by people who already speak the stack."
      services={SERVICES}
      ctaTitle="Bring the problem. We'll build the thing."
      ctaText="From a single bot to a full website, tell us what the community needs and we'll come back with a scope and a build plan."
      ctaHref="/contact"
      drift="mix"
    />
  );
}
