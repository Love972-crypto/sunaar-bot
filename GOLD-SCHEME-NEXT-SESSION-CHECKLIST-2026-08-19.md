# Gold Scheme Page - Next Session Checklist

Date: 2026-08-19

## Current Verdict

- Status: AUTOMATED QA GREEN / FINAL VISUAL APPROVAL PENDING.
- Confirmed selection blocker fixed: Bandhan ya SwarnaNidhi switch karne par stateful content ab one-time reveal lifecycle par depend nahi karta.
- Current screen recording evidence:
  - `C:\Users\lovrpreet singh\Videos\Captures\ChatGPT 2026-08-18 17-51-23.mp4`
- Page ko complete ya production-ready tab tak nahi bolna jab tak interaction, responsive layout, facts, animation, accessibility aur all required gates green na hon.
- Customer-facing copy me `kitty`, `lucky draw`, `winner`, `prize`, `committee` ya `chit fund` wording use nahi hogi. Public name `Savings Scheme` / official scheme names rahenge.

## 2026-08-19 Verification Evidence

- Live preview: `http://localhost:5173/gold-scheme` (`200`).
- Live API: `http://localhost:4000/health/live` (`200`).
- API build: PASS.
- API tests: 76 files, 3,130/3,130 PASS.
- Web build: PASS; metadata prerendered for 22 public routes plus 404.
- Web tests: 26 files, 125/125 PASS.
- Workspace lint: PASS.
- Strict real-world eval: 892/892 PASS, BUG 0.
- Real-customer eval: 1,000/1,000 PASS, BUG 0.
- Fresh QA smoke: 1,000/1,000 PASS, BUG 0, REVIEW 0, accepted `true`.
- Independent smoke audit: FAIL 0, violations 0, discrimination PASS.
- All six new MP4/WebM assets and three posters return HTTP `200`.
- Supplied source clips contain a small visible Veo mark. It has not been removed; replace the source clips before public deployment if a watermark-free presentation is required.

## Authoritative Sources

- `C:\Users\lovrpreet singh\Downloads\Swarnanidhi Scheme.pdf`
- `C:\Users\lovrpreet singh\Downloads\Bandhan Scheme-Passbook.pdf`
- Owner-confirmed policy:
  - 8-installment SwarnaNidhi me selected eligible customers ko stop-payment benefit mil sakta hai.
  - Selection guaranteed nahi hai.
  - Selection mechanism, waived installment count ya undocumented benefit invent nahi karna.
  - Exact status/current terms showroom se written confirmation ke saath confirm honge.
  - Bandhan me voluntary payment stop ko SwarnaNidhi benefit ke saath mix nahi karna.

## Phase 1 - Fix The Confirmed Selection Bug

- [ ] Recording ko key frames me inspect karke exact vanish point document karo.
- [x] `publicMotion.ts` ke IntersectionObserver/MutationObserver lifecycle ko trace karo.
- [x] Check karo ki React state update ke baad `data-reveal` elements se `is-visible` class remove to nahi ho rahi.
- [x] Scheme selector ke stateful panels ko one-time page reveal lifecycle se safely decouple karo.
- [x] Bandhan tab select karo: heading, cover, terms, planner aur benefit content visible rehna chahiye.
- [x] SwarnaNidhi tab select karo: heading, cover, terms, planner aur benefit content visible rehna chahiye.
- [x] Repeated switching `Bandhan -> SwarnaNidhi -> Bandhan` me content disappear/flicker nahi hona chahiye.
- [ ] Cover-card button aur top segmented tab dono same reliable behavior den.
- [x] Selected state, focus state aur `aria-selected` correct rahen.
- [ ] Direct URL with `#scheme-compare` and `#scheme-planner` verify karo.
- [x] Regression test add karo jo tab switch ke baad selected content ko present aur visible prove kare.

## Phase 2 - Repair Scheme Covers And Layout

- [x] Bandhan aur SwarnaNidhi official covers ko vertical/top-bottom presentation me rakho.
- [x] Full cover visible ho; logo, model, scheme title aur important artwork crop na ho.
- [x] Images ko stretch/upscale na karo; correct intrinsic ratio preserve karo.
- [ ] Desktop par editorial full-width composition, mobile par readable single-column layout.
- [ ] Cover cards ke beech adequate breathing room aur clear selected state.
- [ ] Tablet portrait/landscape me awkward empty space ya oversized image na ho.
- [x] Image loading ke liye explicit dimensions/aspect constraints rakho to prevent layout shift.
- [x] Existing CTA and scheme selection functionality preserve karo.

## Phase 3 - Finalise Scheme Facts And Copy

- [ ] Bandhan official timeline, premature closure, benefits and conditions PDF ke against line-by-line verify karo.
- [ ] SwarnaNidhi 8-installment timeline and redemption wording PDF ke against verify karo.
- [x] SwarnaNidhi stop-payment benefit ko exactly safe wording me show karo:
  - Selected eligible customers only.
  - Not guaranteed.
  - Written confirmation required.
- [x] Bandhan payment-stop FAQ me selected-customer benefit incorrectly attribute na ho.
- [x] Conflicting/ambiguous document wording ko showroom confirmation note ke saath present karo; invented certainty nahi.
- [x] Website, bot, FAQ, SEO structured data, admin defaults and KB me same canonical facts hon.
- [x] Customer-visible `kitty`, `lucky draw`, `winner`, `prize`, `committee` and `chit fund` regex audit run karo.

## Phase 4 - Implement The Video Assets

Candidate assets:

- `C:\Users\lovrpreet singh\Downloads\Creating_jewellery_film_202608171641.mp4`
- `C:\Users\lovrpreet singh\Downloads\Creating_jewellery_film_transition_202608171703.mp4`
- `C:\Users\lovrpreet singh\Downloads\Gold_milestones_forming_on_notebook_202608171737.mp4`

- [x] Har video ko customer viewpoint se review karo; weak/repetitive clip blindly use nahi karna.
- [x] Scheme story ke liye strongest clip select karo; decorative footage ko factual explanation ka substitute mat banao.
- [ ] Desktop and mobile crops alag verify karo.
- [x] Video ko web delivery ke liye optimize karo: muted, no audio payload, `faststart`, sensible bitrate.
- [x] Poster WebP create karo so first paint blank na ho.
- [x] Video lazy-load ho, viewport ke paas hi data fetch/start ho.
- [x] Autoplay only muted + playsInline; browser rejection par poster remains usable.
- [x] Offscreen video pause ho; page background tab me unnecessary playback na ho.
- [x] Reduced-motion users ko static poster/final frame mile.
- [x] Network/API failure se scheme facts kabhi disappear na hon.
- [x] Mobile data/performance budget verify karo; hero-quality feel without oversized payload.

## Phase 5 - Fully Animated Savings Scheme Experience

- [ ] Intro section: restrained luxury reveal, scheme names immediately understandable.
- [x] Scheme cover selection: smooth crossfade/mask transition without content blink.
- [x] Journey/timeline: installment milestones ek-ek karke reveal hon, but scroll trap na bane.
- [x] Planner: number/value transitions smooth hon; calculations instant and deterministic rahen.
- [x] Benefit section: visual emphasis, but no game/lottery-like treatment.
- [x] FAQ: refined expand/collapse motion with preserved keyboard accessibility.
- [x] Enquiry CTA: scheme context automatically prefill ho, auto-send nahi.
- [x] Motion only transform/opacity where possible; layout properties animate na karo.
- [ ] No nested-card clutter, no cheap glowing orbs, no excessive glass effects.
- [ ] Desktop motion cinematic ho; mobile motion shorter, lighter and equally polished.
- [ ] Page animation ke beech reading time sufficient ho; important terms skip na hon.
- [ ] All animations forward and reverse scroll/touch behavior me stable hon.

## Phase 6 - Responsive Visual QA

Required viewports:

- [ ] 360x800 phone portrait.
- [ ] 390x844 phone portrait.
- [ ] 412x915 large phone portrait.
- [ ] 744x1133 iPad Mini portrait.
- [ ] 1133x744 iPad Mini landscape.
- [ ] 768x1024 standard iPad portrait.
- [ ] 1024x768 standard iPad landscape.
- [ ] 820x1180 iPad Air portrait.
- [ ] 1180x820 iPad Air landscape.
- [ ] 1024x1366 iPad Pro portrait.
- [ ] 1366x1024 iPad Pro landscape.
- [ ] 1440x900 desktop.
- [ ] 1920x1080 large desktop.
- [ ] Short-height desktop/laptop viewport.

For every viewport:

- [ ] No image crop that hides faces, logo, scheme name or jewellery focal point.
- [ ] No horizontal overflow, clipping, overlap or double-section exposure.
- [ ] Header, chat launcher and scheme controls do not cover content.
- [ ] Both cover images remain fully legible.
- [ ] Selected scheme content stays visible after interaction.
- [ ] Planner inputs/buttons fit and remain usable.
- [ ] Text does not overflow or become hero-sized inside compact panels.
- [ ] Videos/posters render without blank frames or aspect-ratio jumps.

## Phase 7 - Accessibility And Resilience

- [x] Keyboard-only tab switching.
- [x] Visible focus state on tabs, cover CTAs, planner and FAQ.
- [x] Semantic tabs/tabpanels or equally valid accessible pattern.
- [x] Screen-reader labels identify Bandhan vs SwarnaNidhi.
- [x] `prefers-reduced-motion` verified.
- [ ] Contrast, heading order and meaningful alt text verified.
- [ ] Slow network, blocked autoplay, missing poster and API error states tested.
- [ ] Browser console has zero page-caused errors/warnings.

## Phase 8 - Required Automated Gates

- [x] Fix the current web test regex so it validates stop-payment copy without false failure.
- [x] Add scheme-switch disappearance regression test.
- [x] `npm test --workspace apps/web`
- [x] `npm run build --workspace apps/web`
- [x] `npm run lint --workspace apps/web`
- [x] `npm test --workspace apps/api`
- [x] `npm run build --workspace apps/api`
- [x] `npm run lint --workspace apps/api`
- [x] `npm run lint --workspaces --if-present`
- [x] `npm run eval:real-world`: bug 0.
- [x] `npm run eval:real-customer`: bug 0.
- [x] Fresh 1,000 QA smoke: bug 0, review 0, accepted true.
- [x] Targeted scheme route tests for Bandhan, SwarnaNidhi, missed payment, premature closure and stop-payment benefit.
- [x] `git diff --check` on every touched Gold Scheme/API/KB file.

## Day-End Acceptance Gate

- [x] Selecting either scheme never makes content disappear.
- [ ] Covers are stacked, uncropped and professional on all required screens.
- [x] SwarnaNidhi selected-customer stop-payment benefit is accurate and safely scoped.
- [x] Bandhan and SwarnaNidhi facts do not cross-contaminate.
- [x] Video feels purposeful, loads safely and does not hurt mobile performance.
- [ ] Motion feels premium without hiding or delaying essential information.
- [x] All known automated-gate bugs fixed; BUG=0 and REVIEW=0 in affected release gates.
- [x] User receives live preview for final visual approval.
- [ ] No `git add` or commit unless explicitly requested.

## Files Most Likely In Scope

- `apps/web/src/site/InfoPages.tsx`
- `apps/web/src/site/goldSchemeContent.ts`
- `apps/web/src/site/GoldSchemePage.test.tsx`
- `apps/web/src/site/goldSchemeContent.test.ts`
- `apps/web/src/site/site.css`
- `apps/web/src/ui/publicMotion.ts`
- `apps/web/public/site/video/`
- `apps/api/src/services/publicTemplateBrain.ts`
- `apps/api/src/services/publicIntentService.ts`
- `apps/api/src/services/publicAnswerLocalizationService.ts`
- `apps/api/src/services/publicTerminologyService.ts`
- `apps/api/src/services/siteContentDefaults.ts`
- `apps/api/src/services/siteContentService.ts`
- `apps/api/src/tests/`
- `data/sunaar_kb.jsonl`
- `data/sunaar_testset.jsonl`
