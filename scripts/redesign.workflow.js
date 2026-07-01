export const meta = {
  name: 'rekvon-redesign-fanout',
  description: 'Redesign all remaining REKVON pages + shared components onto the locked Midnight Reel design system, in parallel',
  phases: [
    { title: 'Shared' },
    { title: 'Marketing' },
    { title: 'Tools' },
  ],
}

const BRIEF = [
  'You are redesigning ONE surface of REKVON, a cinematic AI story-studio web app (Next.js 16 App Router, React 19, Tailwind v4, TypeScript). A new design system is already built and LOCKED. Bring your assigned file(s) onto that system at SENIOR, production quality — so the whole site feels designed by a 20-year frontend veteran, not AI-generated.',
  '',
  'AESTHETIC: "Midnight Reel" — cinematic editorial. Warm near-black background, filmic BONE foreground (never pure white), ONE accent: vermillion red. Texture (hairlines, film grain) over glow. Restrained, confident, generous negative space, strong type hierarchy.',
  '',
  'READ FIRST to learn the system (DO NOT EDIT these):',
  '- src/app/globals.css  (all tokens + utility classes)',
  '- src/app/page.tsx     (the GOLD-STANDARD reference — match its quality/voice)',
  '- src/lib/site-nav.ts  (SERVICES + STUDIO_TOOLS data)',
  '',
  'TOKENS / TAILWIND CLASSES you must use (do NOT invent colors):',
  '- Backgrounds: bg-ink (page), bg-ink-2, bg-ink-3, bg-surface-1, bg-surface-2',
  '- Text: text-bone (primary), text-bone-dim (secondary), text-ash (faint), text-red (accent), text-white (ONLY on red fills)',
  '- Borders: border-line (hairline), border-line-2 (stronger), border-red (accent)',
  '- Accent fills: bg-red, hover bg-red-bright',
  '- Status (semantic only, keep muted): text-success, text-danger, text-warning',
  '- Utility classes from globals.css: .kicker and .kicker-red (mono uppercase labels), .display (Bricolage cinematic headline — pair with text-[clamp(...)]), .em-serif (Fraunces italic — use on ONE emphasized word, often text-red), .ghost-num (outlined big index numeral), .panel and .panel-hover (filmic surfaces — these REPLACE glassmorphism), .btn with .btn-primary or .btn-ghost, .link-underline, .field (form input/select/textarea), .rule / .hair-top / .hair-bottom, font-display, font-editorial',
  '- Components to import: marketing pages use  import MarketingNav from "@/components/site/MarketingNav"  and  import SiteFooter from "@/components/site/SiteFooter"  and  import Reveal from "@/components/Reveal"  (optionally MagneticButton from "@/components/site/MagneticButton"). Tool/app pages KEEP  import Header from "@/components/Header"  (it is being restyled separately). Wrap scroll-in blocks with <Reveal> or <Reveal delay={n} variant="up|fade|left|right|scale">.',
  '',
  'HARD RULES (this is what makes it look human-designed):',
  '1. ONE accent only (vermillion red). DELETE every decorative multi-hue gradient: from-violet-*, to-indigo-*, from-emerald-*, from-teal-*, from-cyan-*, from-blue-*, from-pink-*, from-rose-*, from-amber-*, from-orange-*. Icons sit in a hairline frame (border border-line) and turn red on hover (group-hover:text-red group-hover:border-red) — NOT in colored gradient tiles.',
  '2. NO glassmorphism. Replace glass / glass-strong / glass-card with panel / panel-hover.',
  '3. NO glow effects: no colored box-shadow halos, no blur glows, no pulsing/auto-animations.',
  '4. NO emoji as UI chrome. Replace emoji icons/labels with lucide-react icons or clean text. (Emoji inside user-entered data is fine.)',
  '5. Foreground text is text-bone, secondary text-bone-dim, faint text-ash. Do NOT use text-white/40 etc.',
  '6. Corners: rounded-sm (2px) or square. Avoid rounded-2xl/3xl everywhere.',
  '7. Replace generic AI copy (examples to AVOID: "Ready to level up?", "lets build something amazing together", "Need a custom solution?") with specific, confident, brand-true copy.',
  '8. Strong hierarchy: big .display headlines, .kicker labels, 8pt spacing rhythm, max-w-[1400px] page container.',
  '9. Accessibility: icon-only buttons need aria-label; never rely on color alone; semantic headings; tap targets >= 24px; visible focus is already global.',
  '10. Motion via <Reveal> only; reduced-motion is handled globally.',
  '',
  'FUNCTIONALITY — CRITICAL:',
  '- TOOL/APP pages (settings, logs, audio, top10, research, rewriter, novel, youtube) and shared components: DO NOT change any logic, state, hooks, effects, handlers, API calls, refs, props, or logic imports. ONLY change className values, wrapper markup, icons, and copy. Prefer many targeted Edits over a full rewrite for large files. The page must behave EXACTLY as before.',
  '- Marketing pages (about, contact, services): you may restructure markup freely, but keep all links/routes working and keep the contact form submit behavior working.',
  '',
  'VERIFY before finishing: keep the file TypeScript-valid and compiling (dev server is live on http://localhost:3000). Confirm your route responds 200 with: curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000/PATH" (replace PATH).',
  'DO NOT edit anything outside your assignment. NEVER touch globals.css, layout.tsx, src/app/page.tsx, src/lib/site-nav.ts, src/components/Reveal.tsx, or src/components/site/* (except the services owner may CREATE src/components/site/ServicePage.tsx).',
].join('\n')

const RESULT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    label: { type: 'string' },
    status: { type: 'string', enum: ['done', 'partial', 'failed'] },
    http: { type: 'string', description: 'HTTP status returned by the route check' },
    changes: { type: 'string', description: 'concise summary of what was restyled' },
    risks: { type: 'string', description: 'anything risky, broken, or needing follow-up' },
  },
  required: ['label', 'status', 'changes'],
}

const run = (label, ph, task) =>
  agent(BRIEF + '\n\n## YOUR ASSIGNMENT (' + label + ')\n' + task, {
    label: label,
    phase: ph,
    schema: RESULT,
    agentType: 'general-purpose',
  })

const shared = [
  () => run('app-header', 'Shared',
    'Restyle src/components/Header.tsx (the in-app tool header: logo + token pill + cost pill + Settings + Logs + rate-limit warning). Keep ALL polling logic/useEffect/state. Make it a clean filmic bar: sticky, bg-ink/80 backdrop-blur, border-b border-line. Token and cost pills become minimal mono chips (kicker style) with text-bone-dim and the number in text-bone; the cost amount may use text-red. Settings/Logs become quiet ghost links (text-bone-dim hover:text-bone) with lucide icons + aria-labels. The rate-limit/exhausted pill uses border-red/text-red, no animate-pulse glow.'),
  () => run('tool-components', 'Shared',
    'Restyle these four files (preserve ALL logic and exported prop signatures): src/components/AIProviderSelector.tsx, src/components/OutputSection.tsx, src/components/ProgressTracker.tsx, src/components/TranscriptInput.tsx. ' +
    'AIProviderSelector: provider tabs use green/orange/blue gradient tiles + amber/emerald/violet tier colors — replace with a bordered square showing the letter (active = border-red bg-red/5 text-bone); tier dots become best=bg-bone, recommended=bg-red, budget=bg-ash WITH visible text tier labels (never color-only). ' +
    'OutputSection: glass-card -> panel; the violet "Generate Audio" button -> btn btn-primary or a bordered btn-ghost; keep border-success semantics. ' +
    'ProgressTracker: progress bar gradient from-primary to-accent -> solid bg-red; glass-card -> panel; keep status icons. ' +
    'TranscriptInput: focus ring ring-primary and bg-card/border-card-border -> the .field look (bg-[rgba(236,228,214,0.025)] border border-line focus:border-red); keep word-count + toggle logic.'),
]

const marketing = [
  () => run('services', 'Marketing',
    'CREATE src/components/site/ServicePage.tsx — a reusable editorial service template (client component) rendering MarketingNav + a hero (kicker, big .display title with one em-serif red word, intro) + an INDEXED editorial list of services (big index numbers, hairline-separated rows, icon in a bordered frame, title, description — NO rainbow cards) + a closing CTA section + SiteFooter, using <Reveal> for scroll-in. Props: kicker, title, emWord, intro, services (array of {num,title,blurb,icon,items?}), ctaTitle, ctaText, ctaHref. ' +
    'THEN rewrite all three pages to use it (remove old Header import, "Back to Home", the 3x2 glow-card grid, all gradient/glow): src/app/services/creators/page.tsx, src/app/services/growth/page.tsx, src/app/services/community/page.tsx. Keep client components and the same service set as today (creators: Video Editing, Channel Management, Content Strategy, Growth Consulting, Thumbnail Design, Script Writing; growth: PR Campaigns, Content Distribution, Engagement Boosting, Paid Promotions, SEO Optimization, Analytics & Reports; community: Discord Server Setup, Community Management, Bot Development, Website Development, Tech Support, Premium Services) but rewrite blurbs to be specific. CTA -> /contact. lucide icons only (no emoji).'),
  () => run('about', 'Marketing',
    'Redesign src/app/about/page.tsx as an editorial story page using MarketingNav + SiteFooter + Reveal (remove old Header + "Back to Home"). Sections: strong hero ("About REKVON" kicker + big .display statement), origin story (keep substance: turning manhwa/manga/web novels into cinematic Hindi narrations with AI; reaching millions across India/Pakistan/Bangladesh/Nepal), mission + vision as two editorial blocks (NOT gradient cards), a "What we cover" list (System/Regression, Betrayal/Revenge, Money system, Harem/Romance, Reincarnation, Overpowered MC, Villain MC, Academy, Solo-leveling type) as clean hairline chips, and a contact CTA (mailto rekvonyt@gmail.com and youtube.com/@REKVON). Single red accent, no rainbow, no glow.'),
  () => run('contact', 'Marketing',
    'Redesign src/app/contact/page.tsx using MarketingNav + SiteFooter + Reveal (remove old Header + "Back to Home"). Editorial two-column: left = form, right = contact info (Email rekvonyt@gmail.com, YouTube @REKVON, response time) as clean hairline blocks (NOT gradient cards). Make the form REAL: fields Name, Email, Service (select with options Creator Services / AI Studio / Growth & Marketing / Community & Tech / Other), Message — using .field styling. Add inline validation (required + email format) showing per-field error text WITHOUT wiping entered data, an aria-live success state after submit (keep client-only as today), and proper labels/aria. Single red accent.'),
]

const toolNote = ' Restyle ONLY (preserve all logic/state/handlers/API/refs/props). Keep the Header import. Kill rainbow gradient header/section icons (bordered frame + single red accent instead), glass-card -> panel, rounded-2xl -> rounded-sm, any blue/violet/cyan/emerald/pink/amber accents -> red/bone/line tokens, emoji UI -> lucide icons, generic copy -> specific. Inputs use the .field look; buttons use .btn classes. '

const tools = [
  () => run('settings', 'Tools', 'Restyle src/app/settings/page.tsx.' + toolNote + 'Sections: Total Spend, Currency selector, API Keys (OpenAI/Anthropic/Gemini). Provider letter icons -> bordered squares; active currency = border-red.'),
  () => run('logs', 'Tools', 'Restyle src/app/logs/page.tsx.' + toolNote + 'Logs viewer; keep all filtering/state.'),
  () => run('audio', 'Tools', 'Restyle src/app/audio/page.tsx.' + toolNote + 'Voice generator (OpenAI/Gemini voices); keep voice lists, playback, generation logic.'),
  () => run('top10', 'Tools', 'Restyle src/app/top10/page.tsx.' + toolNote + 'Top-10 generator with preset categories (emoji chips -> lucide icons or clean text chips); keep category/generation logic.'),
  () => run('research', 'Tools', 'Restyle src/app/research/page.tsx.' + toolNote + 'Research tool (fetch + distill); keep all logic incl. the YouTube URL regex.'),
  () => run('rewriter', 'Tools', 'Restyle src/app/rewriter/page.tsx (LARGE ~1260 lines — use targeted Edits, do NOT rewrite wholesale; preserve every functional line).' + toolNote),
  () => run('novel', 'Tools', 'Restyle src/app/novel/page.tsx (LARGE ~1595 lines — use targeted Edits, do NOT rewrite wholesale; preserve every functional line). Genre chips emoji -> lucide/text.' + toolNote),
  () => run('youtube', 'Tools', 'Restyle src/app/youtube/page.tsx (LARGE ~1630 lines — use targeted Edits, do NOT rewrite wholesale; preserve every functional line). Genre chips use emoji (replace with lucide/text chips); the English/Hindi toggle is blue (make red/bone).' + toolNote),
]

phase('Shared')
const sharedRes = await parallel(shared)
log('Shared done: ' + sharedRes.filter(Boolean).map((r) => r.label + '=' + r.status).join(', '))

phase('Marketing')
phase('Tools')
const rest = await parallel([...marketing, ...tools])

const all = [...sharedRes, ...rest].filter(Boolean)
log('All surfaces processed: ' + all.length)
return all
