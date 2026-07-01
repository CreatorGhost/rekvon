"use client";

import {
  Megaphone,
  Share2,
  ThumbsUp,
  Target,
  Search,
  BarChart3,
} from "lucide-react";
import ServicePage, { type ServiceItem } from "@/components/site/ServicePage";

const SERVICES: ServiceItem[] = [
  {
    num: "01",
    title: "PR Campaigns",
    icon: Megaphone,
    blurb:
      "Placement where the anime audience already gathers — niche blogs, subreddits, Discords, and creator collabs. Earned attention that compounds, not a one-off shoutout that's gone by Monday.",
    items: ["Blog & forum features", "Creator collabs", "Community seeding", "Press angles"],
  },
  {
    num: "02",
    title: "Content Distribution",
    icon: Share2,
    blurb:
      "One episode, cut for every feed. Shorts, Reels, and TikToks repurposed from your long-form so the catalogue keeps working across platforms while you stay focused on the main upload.",
    items: ["Shorts & Reels", "TikTok cutdowns", "Cross-posting", "Format-native edits"],
  },
  {
    num: "03",
    title: "Engagement Boosting",
    icon: ThumbsUp,
    blurb:
      "Watch time and interaction lifted the durable way — sharper hooks, comment prompts, pinned-thread strategy, and community posts that pull viewers back. Organic signals the algorithm actually rewards.",
    items: ["Hook optimisation", "Comment strategy", "Community posts", "Watch-time lift"],
  },
  {
    num: "04",
    title: "Paid Promotions",
    icon: Target,
    blurb:
      "Tightly targeted spend across YouTube and Meta aimed at viewers who finish anime recaps. We test creative, watch cost-per-view daily, and cut what doesn't convert — every rupee accountable.",
    items: ["Audience targeting", "Creative testing", "CPV tracking", "Budget control"],
  },
  {
    num: "05",
    title: "SEO Optimization",
    icon: Search,
    blurb:
      "Found by the people searching the series. Keyword research, titles and descriptions built to rank, chapters, and tags tuned so your back catalogue keeps pulling views months after upload.",
    items: ["Keyword research", "Title & description", "Tagging & chapters", "Search ranking"],
  },
  {
    num: "06",
    title: "Analytics & Reports",
    icon: BarChart3,
    blurb:
      "A monthly read that's actually readable — retention curves, traffic sources, and what moved — paired with the three changes to make next. Numbers turned into decisions, not dashboards.",
    items: ["Retention analysis", "Traffic sources", "Monthly report", "Next-step actions"],
  },
];

export default function GrowthMarketingPage() {
  return (
    <ServicePage
      kicker="Growth & Marketing"
      title="Reach that compounds, not"
      emWord="vanity."
      intro="Distribution, SEO, and paid promotion built on the metrics that actually move retention and reach — measured every week, reported in plain language, and tuned toward what works."
      services={SERVICES}
      ctaTitle="Let's grow the channel on numbers, not guesses."
      ctaText="Send us the channel and a goal. You'll get a tailored growth plan with the levers we'd pull first."
      ctaHref="/contact"
      drift="wave"
    />
  );
}
