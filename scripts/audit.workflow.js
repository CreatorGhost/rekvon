export const meta = {
  name: 'rekvon-senior-audit',
  description: 'Senior UI/UX + accessibility + consistency audit of every redesigned REKVON surface, in parallel',
  phases: [{ title: 'Audit' }],
}

const BRIEF = [
  'You are a SENIOR UI/UX + accessibility auditor reviewing the REKVON web app (Next.js 16, React 19, Tailwind v4). The app was just redesigned onto a cinematic "Midnight Reel" design system. Audit ONLY your assigned file(s). This is READ-ONLY: DO NOT modify any files — only report findings.',
  '',
  'Read for reference (do not edit): src/app/globals.css (design tokens/utilities) and src/app/page.tsx (the gold-standard home page). Read your assigned file(s) in full. You MAY curl the live route on http://localhost:3000 to sanity-check (append ?skipIntro=1 for "/").',
  '',
  'Audit against ALL of:',
  '- Nielsen heuristics (status visibility, match to real world, user control, consistency & standards, error prevention, recognition over recall, flexibility, aesthetic/minimalist, error recovery, help).',
  '- WCAG 2.2 AA: text contrast >= 4.5:1 and UI/non-text >= 3:1 (judge from the token colors: bone #ece4d6 on ink #0a0908 is ~13:1 OK; text-ash #6c6356 on ink is ~3.4:1 — flag if used for body/important text; text-red #e2362b on ink ~4.2:1 OK for large/UI, borderline for small body); keyboard operability + visible focus (global :focus-visible exists); icon-only controls need aria-label; color not sole meaning; semantic headings/landmarks; form labels + error identification; target size >= 24px.',
  '- Consistency with the design system: single vermillion accent only (flag any leftover violet/cyan/emerald/blue/pink/amber/rainbow gradient, glassmorphism, text-white/NN on app surfaces, rounded-2xl/3xl, emoji-as-UI, generic AI copy, text-muted/foreground/bg-card legacy tokens).',
  '- Responsive (reason from the code): does it work at 390px and 1440px? flag fixed widths, overflow risks, multi-column forms on mobile, content that will not reflow.',
  '- FUNCTIONAL REGRESSION RISK (important — tool pages were restyled by other agents): scan for any place where a className/markup change might have broken behavior — e.g. a removed handler, a button that lost its onClick, a changed input name/id, a broken conditional, an unused-but-referenced variable, a dynamic Tailwind class that cannot be generated (bg-${x}-500). Flag anything suspicious with the exact line.',
  '',
  'Severity: 4=critical (blocks task / excludes users), 3=major (serious friction), 2=minor, 1=cosmetic, 0=strength. Be precise and cite the location (file:line or section). Prefer a SHORT list of REAL issues over a long list of nitpicks. If a surface is clean, say so and give it a high grade.',
  '',
  'Return STRICT structured output: a per-surface grade (A–F) and an array of findings, each with severity, category, location, issue, and a concrete fix.',
].join('\n')

const RESULT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    surface: { type: 'string' },
    grade: { type: 'string', enum: ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F'] },
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          severity: { type: 'integer', minimum: 0, maximum: 4 },
          category: { type: 'string' },
          location: { type: 'string' },
          issue: { type: 'string' },
          fix: { type: 'string' },
        },
        required: ['severity', 'category', 'location', 'issue', 'fix'],
      },
    },
  },
  required: ['surface', 'grade', 'summary', 'findings'],
}

const audit = (surface, files) =>
  agent(BRIEF + '\n\n## YOUR SURFACE: ' + surface + '\nAssigned file(s): ' + files, {
    label: 'audit:' + surface,
    phase: 'Audit',
    schema: RESULT,
    agentType: 'general-purpose',
  })

phase('Audit')
const results = await parallel([
  () => audit('home+primitives', 'src/app/page.tsx, src/components/site/MarketingNav.tsx, src/components/site/SiteFooter.tsx, src/components/site/Marquee.tsx, src/components/site/MagneticButton.tsx, src/components/Reveal.tsx'),
  () => audit('services', 'src/components/site/ServicePage.tsx, src/app/services/creators/page.tsx, src/app/services/growth/page.tsx, src/app/services/community/page.tsx'),
  () => audit('about', 'src/app/about/page.tsx'),
  () => audit('contact', 'src/app/contact/page.tsx'),
  () => audit('app-shell+tool-components', 'src/components/Header.tsx, src/components/AIProviderSelector.tsx, src/components/OutputSection.tsx, src/components/ProgressTracker.tsx, src/components/TranscriptInput.tsx'),
  () => audit('settings', 'src/app/settings/page.tsx'),
  () => audit('logs', 'src/app/logs/page.tsx'),
  () => audit('audio', 'src/app/audio/page.tsx'),
  () => audit('top10', 'src/app/top10/page.tsx'),
  () => audit('research', 'src/app/research/page.tsx'),
  () => audit('rewriter', 'src/app/rewriter/page.tsx'),
  () => audit('novel', 'src/app/novel/page.tsx'),
  () => audit('youtube', 'src/app/youtube/page.tsx'),
])

const all = results.filter(Boolean)
const flat = all.flatMap((r) => (r.findings || []).map((f) => ({ surface: r.surface, ...f })))
const bySev = (n) => flat.filter((f) => f.severity === n).length
log('Audited ' + all.length + ' surfaces. Findings — sev4:' + bySev(4) + ' sev3:' + bySev(3) + ' sev2:' + bySev(2) + ' sev1:' + bySev(1))
return { grades: all.map((r) => r.surface + ':' + r.grade), surfaces: all }
