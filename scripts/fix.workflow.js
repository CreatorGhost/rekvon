export const meta = {
  name: 'rekvon-audit-fixes',
  description: 'Implement the senior-audit findings (a11y, responsive, regressions) per surface, in parallel',
  phases: [{ title: 'Fix' }],
}

const AUDIT = '/private/tmp/claude-501/-Users-adityapratapsingh-code-rekvon-recovered/5e9a618e-e4e8-48bc-a754-bf27c6d5f906/tasks/wzoa02gbe.output'

const BRIEF = [
  'You are fixing senior-audit findings on the REKVON web app (Next.js 16, React 19, Tailwind v4, "Midnight Reel" design system). Work ONLY on your assigned file(s).',
  '',
  'READ the audit JSON at this path: ' + AUDIT,
  'Its shape: { result: { surfaces: [ { surface, grade, summary, findings: [ { severity, category, location, issue, fix } ] } ] } }. Find the ONE surface entry whose "surface" string CONTAINS your key (given below) and implement the recommended `fix` for EVERY finding with severity >= 2, plus any quick severity-1 wins.',
  '',
  'GLOBAL EXCEPTION — already fixed project-wide, DO NOT redo: low text contrast caused by the `text-ash` token is resolved globally (the --ash CSS var was lightened to ~5.2:1 on ink). So if a finding is purely "text-ash is too low contrast", SKIP it. Do NOT change text-ash to text-bone-dim for contrast reasons. (Non-contrast parts of such a finding still apply.)',
  '',
  'RULES:',
  '- Edit ONLY your assigned file(s). NEVER touch src/app/globals.css, src/app/layout.tsx, src/lib/site-nav.ts, or other surfaces.',
  '- Use design-system tokens/classes only (bone / bone-dim / ash / red / line; .field, .btn, .btn-primary, .btn-ghost, .kicker, .panel). Single vermillion accent. No glass / rainbow / emoji-UI / rounded-2xl.',
  '- PRESERVE ALL FUNCTIONALITY. Implement a11y/UX fixes precisely: form labels (htmlFor/id or aria-label), button roles/tabIndex/onKeyDown for div-controls, aria-labels on icon-only buttons, focus management, heading-level fixes (no skipped levels), tap targets >= 24px (add padding / min-height, keep the visual small), confirmation states for destructive actions, responsive collapse (hidden lg:flex / drawer + toggle), Escape-to-close + focus return for menus, try/catch around clipboard writes.',
  '- For findings that need data/API/persistence-LOGIC changes (e.g. wiring a value into a fetch body, fixing a stale-closure save, resetting form state), implement carefully and preserve behavior. If genuinely risky or unclear, leave it and report it under "deferred" with a reason — do NOT guess and break things.',
  '- Keep the file TypeScript-valid. Verify your route still responds 200: curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000/PATH" (tool routes need no query; for marketing use ?skipIntro=1).',
  '',
  'Return strict structured output.',
].join('\n')

const RESULT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    surface: { type: 'string' },
    status: { type: 'string', enum: ['done', 'partial', 'deferred-some'] },
    http: { type: 'string' },
    fixed: { type: 'array', items: { type: 'string' } },
    deferred: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { what: { type: 'string' }, why: { type: 'string' } }, required: ['what', 'why'] } },
  },
  required: ['surface', 'status', 'fixed'],
}

const fix = (key, files) =>
  agent(BRIEF + '\n\n## YOUR SURFACE KEY: ' + key + '\n## YOUR FILE(S) TO EDIT: ' + files, {
    label: 'fix:' + key,
    phase: 'Fix',
    schema: RESULT,
    agentType: 'general-purpose',
  })

phase('Fix')
const results = await parallel([
  () => fix('home+primitives', 'src/app/page.tsx, src/components/site/MarketingNav.tsx, src/components/site/SiteFooter.tsx, src/components/site/Marquee.tsx, src/components/site/MagneticButton.tsx (do NOT edit Reveal.tsx). Key fixes: MarketingNav Services/Studio dropdowns must open on click + keyboard (onClick toggle + onFocus), not hover-only; Intro overlay focus-to-Skip + Escape-to-close; remove the unused `Image` import in page.tsx; add aria-hidden to the giant footer wordmark.'),
  () => fix('services', 'src/components/site/ServicePage.tsx (and the 3 service pages only if needed). Key fix: ensure the hero <h1> is not stuck hidden without JS / on first paint (give it a data-reveal safety net or render visible by default then animate).'),
  () => fix('about', 'src/app/about/page.tsx'),
  () => fix('contact', 'src/app/contact/page.tsx. Key fixes: on failed submit, move focus to the first invalid field; bump error text to text-sm (or otherwise clear 4.5:1).'),
  () => fix('app-shell', 'src/components/Header.tsx, src/components/AIProviderSelector.tsx, src/components/OutputSection.tsx, src/components/ProgressTracker.tsx, src/components/TranscriptInput.tsx. Key fixes: ProgressTracker has a <button> nested inside a <button> (invalid HTML) — restructure into sibling controls; OutputSection wrap clipboard write in try/catch; AIProviderSelector add aria-label to the "API key saved" indicator.'),
  () => fix('settings', 'src/app/settings/page.tsx. Key fixes: password show/hide toggle tap target >= 24px; confirm step for destructive "Remove all" + "Reset usage"; distinct Reset confirmation label.'),
  () => fix('logs', 'src/app/logs/page.tsx. Key fixes: filter/category chip target size >= 24px (py-2 / min-h).'),
  () => fix('audio', 'src/app/audio/page.tsx. Key fixes: add aria-label to the script textarea and preset input; fix heading hierarchy (h1 -> h2, no skip); remove the duplicate audio player (keep one).'),
  () => fix('top10', 'src/app/top10/page.tsx. Key fixes: associate the 6 labels (htmlFor/id or aria-label); add an h2 so headings do not skip; wrap clipboard copy in try/catch.'),
  () => fix('research', 'src/app/research/page.tsx. SEV-4 PRIORITY: the page is fixed-width columns with no responsive collapse — make the history sidebar and right rail/panels responsive (hidden lg:flex or a drawer + toggle; default showHistory false below lg) so it works at 390px. Also: Escape-to-close + focus return on the pill menus; raise 9px text to >= 11px; tap targets >= 24px and do not hide rename/delete behind hover-only; add a confirm/undo for destructive delete.'),
  () => fix('rewriter', 'src/app/rewriter/page.tsx. Key fixes: replace the dead `hover:border-line-strong` (now registered, but prefer hover:border-line-2 or hover:border-red); make the per-panel upload dropzone keyboard-operable (role="button", tabIndex=0, aria-label, onKeyDown Enter/Space).'),
  () => fix('novel', 'src/app/novel/page.tsx. Key fixes: retry/download button tap targets >= 24px; handleNewProject should also reset novelName/userScript/hasScript/customGenreText/selectedGenre/expandedPanel; the retryImages final savePipeline writes a stale closure array — save the freshly-updated panels instead (mirror retryAudio). Implement the save fix carefully and preserve behavior.'),
  () => fix('youtube', 'src/app/youtube/page.tsx. Key fixes: retry button tap targets >= 24px; make the "I have my own script" state honest (the raw script is actually required — keep the textarea visible / drop the misleading "(Optional)"); if low-risk, pass the selected genre into the viral-rewrite request body so the Genre picker is not a no-op (otherwise defer with reason).'),
])

const all = results.filter(Boolean)
log('Fixes applied across ' + all.length + ' surfaces. Statuses: ' + all.map((r) => (r.surface || '?').slice(0, 14) + '=' + r.status).join(', '))
return all
