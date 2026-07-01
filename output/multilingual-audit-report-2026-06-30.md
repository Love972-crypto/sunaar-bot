# Sunaar Bot Multilingual And Real-World QA Proof Report

Generated: 2026-06-30

## Verdict

Current status: **demo-level multilingual / controlled-demo ready**.

The bot is not production-ready multilingual yet because only English and Hinglish have full response-template coverage. Hindi/Devanagari and Punjabi/Gurmukhi are detected and normalized for key routes, but do not yet have complete native-language template packs. Other Indian scripts are detected for route safety and fallback behavior, but answer output falls back to English unless a route has explicit mapped wording.

## Files Changed In This Pass

- `apps/api/src/services/publicTemplateBrain.ts`
- `apps/api/src/services/chatService.ts`
- `apps/api/src/services/languageService.ts`
- `apps/api/src/scripts/runRealWorldCustomerQa.ts`
- `output/strict-real-world-correction-report.md`
- `output/real-world-testing/real-world-test-report.md`
- `output/real-world-testing/real-world-test-results.json`
- `output/real-world-testing/real-world-test-results.csv`
- `output/real-world-testing/*.log`

Note: the repository already contains other uncommitted project work from earlier phases. This report focuses on the latest strict QA/multilingual correction pass.

## Multilingual Bugs Found

1. Gurmukhi/Punjabi Chandigarh branch text normalized to the correct city but previously dumped all showrooms.
2. `Vishal Enclave store number` was treated too broadly instead of mapping only to Rajouri Garden.
3. `cricket score` was falsely normalized from `score` to `store`, causing showroom answers.
4. Hinglish callback/escalation prompts such as `abhi call karwa do`, `staff rude tha`, and `jhootha vaada kiya` sometimes returned English or generic contact answers.
5. English not-sold-metal answer contained Hindi fragments like `sirf` / `offer nahi karta`.
6. English privacy refusal contained Hindi phrase `Share nahi kiya ja sakta`.
7. `the` was incorrectly treated as a Hinglish marker, causing normal English sentences to render Hinglish.
8. Invalid callback phone follow-up with city/name could be hijacked by showroom routing instead of asking for a valid phone.
9. The 520-case evaluator allowed false PASS cases because it lacked strict branch-scope, out-of-scope, and language assertions.

## Bugs Fixed

- Added strict branch-scope checks for Chandigarh, Rajouri/Vishal Enclave, Lajpat, Pitampura, and Delhi-list cases.
- Protected `score` from fuzzy store normalization so out-of-scope sports questions stay out-of-scope.
- Added Vishal Enclave / Metro Pillar 403 aliases to Rajouri Garden branch routing.
- Added Gurmukhi Chandigarh normalization for branch-specific routing.
- Expanded Hinglish detection for real-customer phrases: callback, rude staff, false promise, code/passcode, design-photo, and privacy probes.
- Cleaned English not-sold-metal and privacy templates so English answers remain English.
- Tightened unsupported-language fallback: Punjabi/Gurmukhi is detected for routing, but response fallback remains English until a Punjabi template pack exists.
- Added lead-capture handling for invalid phone attempts and name/city follow-ups without a valid phone.
- Added strict real-world report generation with artificial variant count, route coverage gaps, language breakdown, branch-scope failures, and gold-rate sanity checks.

## Languages Working Now

- **English:** working for current public template, pricing, showroom, policy, contact/escalation, lead capture, KB, and safety routes.
- **Hinglish/Roman Hindi:** working for current public template, pricing, showroom, policy, contact/escalation, lead capture, KB, and safety routes.

## Languages Partially Working

- **Hindi/Devanagari:** detected and routed for many supported intents; output often uses Hinglish-style or mixed templates, not full polished Hindi everywhere.
- **Punjabi/Gurmukhi:** detected and normalized for key jewellery/showroom terms; output falls back to English. This is partial, not native Punjabi.
- **Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Urdu:** script/language registry exists and selected route probes are covered, but broad production-grade native responses are not implemented.

## Test Counts By Language

- Real-world strict suite:
  - English: 241/241 passed.
  - Hinglish: 279/279 passed.
- API language helper/unit coverage:
  - `languageService.test.ts`: 69 tests passed.
  - `publicTemplateBrain.test.ts`: 345 tests passed, including multilingual route probes for Hindi/Devanagari, Punjabi/Gurmukhi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, and Urdu script inputs.
- Real-customer eval:
  - 1000/1000 passed. This eval is categorized by intent, not by language.

## Commands Run

| Command | Result |
|---|---|
| `npm run eval:real-world` | PASS: 520/520, bug 0 |
| `npm run test --workspace apps/api` | PASS: 576/576 tests |
| `npx tsc -p apps/api/tsconfig.json --noEmit` | PASS |
| `npm run eval:public` | PASS: 112/112 |
| `npm run eval:sunaar` | PASS |
| `npm run build --workspaces` | PASS |
| `npm run eval:real-customer` | PASS: 1000/1000 |

## Final Reports

- Strict real-world correction report: `output/strict-real-world-correction-report.md`
- Real-world detailed report: `output/real-world-testing/real-world-test-report.md`
- Real-world JSON: `output/real-world-testing/real-world-test-results.json`
- Real-customer summary: `output/real-customer-eval-summary.json`
- This multilingual audit report: `output/multilingual-audit-report-2026-06-30.md`

## Route Coverage Truth

The latest real-world strict suite covered:

- `public_template_brain`: 497 pass / 0 bug
- `public_chat_auto_capture`: 23 pass / 0 bug

The same suite did **not** exercise these routes:

- `exact_customer_kb`
- `customer_kb_hybrid`
- `rag_fallback`
- `low_confidence_fallback`

Those routes are covered by other API/KB tests, but the real-world strict suite should be expanded later to include them directly.

## Top 10 Remaining Risks

1. Full native Punjabi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, and Urdu answer packs are not implemented.
2. Hindi output is not fully polished native Hindi across every route.
3. Real-world route coverage is heavily template-brain biased; KB/RAG fallback needs direct real-world route probes.
4. Weak pass count remains 10 in strict suite, all security/privacy low-confidence style passes.
5. No live production monitoring/alerting loop is proven in these tests.
6. Real-customer Excel-derived eval is deterministic and sanitized; live unseen customer slang can still break routing.
7. Callback auto-capture depends on local DB write success; external CRM integration is not verified.
8. No third-party LLM means answer fluency remains template-bound.
9. Script detection works, but transliteration coverage is incomplete for long Punjabi/Gujarati/etc. sentences.
10. UI multilingual controls/template pack selection are not production-grade yet.
