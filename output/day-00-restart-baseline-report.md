# Day 00 Restart Baseline Report

Generated: 2026-07-01T04:34:23.884Z
Workspace: `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot`

## Final Verdict

**safe to start Day 1**

Reason: all required baseline commands exited with code `0`; English, Hinglish, and Hindi are stable in the current regression suites; Punjabi is explicitly fallback-level and should not be treated as native customer-ready.

## Command Proof

| Command | Status | Exit code | Log |
|---|---|---:|---|
| `git status` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\git_status.log` |
| `npm run test --workspace apps/api` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_test_--workspace_apps_api.log` |
| `npm run eval:public` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_eval_public.log` |
| `npm run eval:sunaar` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_eval_sunaar.log` |
| `npm run eval:real-customer` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_eval_real-customer.log` |
| `npm run eval:real-world` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_eval_real-world.log` |
| `npx tsc -p apps/api/tsconfig.json --noEmit` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npx_tsc_-p_apps_api_tsconfig.json_--noEmit.log` |
| `npm run build --workspaces` | PASS | 0 | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-00-baseline-logs\npm_run_build_--workspaces.log` |

### Exact Result Lines

- `npm run test --workspace apps/api`: `Test Files 14 passed (14)` and `Tests 576 passed (576)`.
- `npm run eval:public`: `Public golden eval passed: 112/112`.
- `npm run eval:sunaar`: `Sunaar KB eval passed. Wrote ...\qa_report.md`.
- `npm run eval:real-customer`: `total: 1000`, `pass: 1000`, `bug: 0`.
- `npm run eval:real-world`: `total_cases: 820`, `pass: 820`, `bug: 0`.
- `npx tsc -p apps/api/tsconfig.json --noEmit`: exit code `0`, no TypeScript errors.
- `npm run build --workspaces`: API TypeScript build passed; web TypeScript + Vite build passed.

## Current Supported Languages

The current language registry contains: `en`, `hi`, `hinglish`, `pa`, `gu`, `mr`, `bn`, `ta`, `te`, `kn`, `ml`, `ur`.

Runtime response modes currently supported safely: `en`, `hi`, `hinglish`.

## Language Readiness Matrix

| Language | Registry status | Current behavior | Readiness | Tests | Pass | Bugs | Notes |
|---|---|---|---|---:|---:|---:|---|
| English | Enabled | Native/template + KB routes | Customer-ready stable | 254 | 254 | 0 | English customer route tests pass. |
| Hinglish | Enabled | Native Roman Hinglish templates | Customer-ready stable | 304 | 304 | 0 | Hinglish customer route tests pass. |
| Hindi | Enabled | Native Devanagari templates | Production-copy ready for covered routes | 202 | 202 | 0 | Includes 52 copy-quality tests and 0 forbidden phrase failures. |
| Punjabi | Registry present, enabled=false | Gurmukhi detection/normalization with English/Hinglish fallback | Fallback-level, not native customer-ready | 60 | 60 | 0 | 47 English fallback + 13 Hinglish fallback; no native Punjabi answer pack. |
| Gujarati | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Gujarati route tests. |
| Marathi | Registry present, enabled=false | Detection/fallback only; Devanagari can be confused with Hindi | Not customer-ready | 0 | 0 | 0 | Needs separate Marathi pack and tests. |
| Bengali | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Bengali route tests. |
| Tamil | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Tamil route tests. |
| Telugu | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Telugu route tests. |
| Kannada | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Kannada route tests. |
| Malayalam | Registry present, enabled=false | Detection/fallback only | Not customer-ready | 0 | 0 | 0 | No native Malayalam route tests. |
| Urdu | Registry present, enabled=false | RTL detection/fallback only | Not customer-ready | 0 | 0 | 0 | Needs RTL UI/copy work and native Urdu pack. |

## Current Test Counts By Language

From `npm run eval:real-world`:

| Language | Total | Pass | Bugs |
|---|---:|---:|---:|
| English | 254 | 254 | 0 |
| Hinglish | 304 | 304 | 0 |
| Hindi | 202 | 202 | 0 |
| Punjabi | 60 | 60 | 0 |
| Gujarati | 0 | 0 | 0 |
| Marathi | 0 | 0 | 0 |
| Bengali | 0 | 0 | 0 |
| Tamil | 0 | 0 | 0 |
| Telugu | 0 | 0 | 0 |
| Kannada | 0 | 0 | 0 |
| Malayalam | 0 | 0 | 0 |
| Urdu | 0 | 0 | 0 |

Additional Hindi proof:

- Hindi native answer count: `202`
- Hindi copy-quality tests: `52`
- Hindi forbidden phrase failures: `0`
- Hindi to Hinglish fallback count: `0`
- Hindi to English fallback count: `0`

## Current Test Counts By Route

From `npm run eval:real-world`:

| Route | Total | Pass | Bugs |
|---|---:|---:|---:|
| public_template_brain | 789 | 789 | 0 |
| public_chat_auto_capture | 27 | 27 | 0 |
| exact_customer_kb | 1 | 1 | 0 |
| customer_kb_hybrid | 1 | 1 | 0 |
| rag_fallback | 1 | 1 | 0 |
| low_confidence_fallback | 1 | 1 | 0 |

## Real-Customer Eval Baseline

From `npm run eval:real-customer`:

| Category | Total | Bugs |
|---|---:|---:|
| repeated_greeting | 151 | 0 |
| callback_urgency | 422 | 0 |
| frustrated_customer | 182 | 0 |
| design_image_request | 25 | 0 |
| app_or_technical_support | 25 | 0 |
| job_or_hr_query | 25 | 0 |
| wrong_number_or_code | 25 | 0 |
| old_gold_exchange | 120 | 0 |
| showroom_city_needed | 25 | 0 |

Overall: `1000/1000` pass, `0` bugs.

## Git Status Snapshot

Captured before this Day 00 report file was generated.

```text
===== git status =====
 M apps/api/package.json
 M apps/api/src/scripts/runPublicGoldenEval.ts
 M apps/api/src/scripts/runSelfStressEval.ts
 M apps/api/src/services/chatService.ts
 M apps/api/src/services/publicIntentService.ts
 M apps/api/src/services/publicTemplateBrain.ts
 M apps/api/src/tests/chatService.test.ts
 M apps/api/src/tests/publicIntentService.test.ts
 M apps/api/src/tests/publicTemplateBrain.test.ts
 M apps/api/src/types.ts
 M data/sunaar_kb.jsonl
 M package.json
 M qa_report.md
?? apps/api/src/scripts/buildRealCustomerIntentBank.ts
?? apps/api/src/scripts/runRealCustomerEval.ts
?? apps/api/src/scripts/runRealWorldCustomerQa.ts
?? apps/api/src/scripts/runSelfStressFast.ts
?? apps/api/src/services/languageService.ts
?? apps/api/src/tests/languageService.test.ts
?? data/real_customer_eval_set.jsonl
?? data/real_customer_intent_patterns.jsonl
?? docs/SUNAAR_BOT_FULL_PROJECT_DOCUMENTATION.md
?? output/hindi-copy-polish-report.md
?? output/hindi-native-template-readiness-report.md
?? output/multilingual-audit-report-2026-06-30.md
?? output/multilingual-audit-report.md
?? output/production-readiness-gap-report.md
?? output/real-customer-analysis-summary.json
?? output/real-customer-eval-results.csv
?? output/real-customer-eval-results.json
?? output/real-customer-eval-summary.json
?? output/real-customer-style-100-bot-answers.txt
?? output/real-world-testing/
?? output/self-stress/correction-fixed-answers.csv
?? output/self-stress/correction-fixed-summary.json
?? output/self-stress/correction.csv
?? output/self-stress/sunaar-self-stress-round-category-check-answers.csv
?? output/self-stress/sunaar-self-stress-round-category-check-answers.json
?? output/self-stress/sunaar-self-stress-round-category-check-questions.txt
?? output/self-stress/sunaar-self-stress-round-category-check-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day3-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day3-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day3-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day3-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day4-typo-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day4-typo-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day4-typo-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day4-typo-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day5-typo-mutated-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day5-typo-mutated-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day5-typo-mutated-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-day5-typo-mutated-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-fast-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-fast-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-fast-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-50000-fast-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-day5-typo-smoke-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-day5-typo-smoke-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-day5-typo-smoke-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-day5-typo-smoke-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-random-post-correction-smoke-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-random-post-correction-smoke-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-random-post-correction-smoke-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-random-post-correction-smoke-summary.json
?? output/self-stress/sunaar-self-stress-round-customer-typo-50000-fast-answers.csv
?? output/self-stress/sunaar-self-stress-round-customer-typo-50000-fast-answers.json
?? output/self-stress/sunaar-self-stress-round-customer-typo-50000-fast-questions.txt
?? output/self-stress/sunaar-self-stress-round-customer-typo-50000-fast-summary.json
?? output/strict-real-world-correction-report.md
EXIT_CODE=0
```

## Stability Confirmation

1. English stable: yes. `254/254`, bug `0`.
2. Hinglish stable: yes. `304/304`, bug `0`.
3. Hindi stable: yes. `202/202`, bug `0`; copy-quality tests `52/52`; forbidden phrase failures `0`.
4. Punjabi status: fallback-level only, not native customer-ready. Punjabi/Gurmukhi input coverage is passing, but answer modes are fallback: `punjabi_to_english_fallback` and `punjabi_to_hinglish_fallback`.
5. Gujarati/Marathi/Bengali/Tamil/Telugu/Kannada/Malayalam/Urdu: registry/detection foundation only; not customer-ready.

## Known Risks

1. Worktree is dirty with many modified and untracked files; checkpoint before Day 1 is strongly recommended.
2. Punjabi is not native customer-ready; it is fallback-level despite passing fallback tests.
3. Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, and Urdu have no native customer route test coverage yet.
4. Urdu needs RTL UI and copy review before any customer pilot.
5. Marathi uses Devanagari script and may need separate detection from Hindi.
6. New language packs can accidentally disturb English/Hinglish/Hindi if not gated by regression tests.
7. Deterministic no-LLM routing still depends on curated templates and synonym coverage for novel phrasing.
8. Real customer eval is slow and DB-backed; run it sequentially to avoid SQLite lock noise.
9. Several output/self-stress artifacts are untracked; repo hygiene is needed before a clean branch checkpoint.
10. Business rule changes must remain locked and separately tested during language expansion.

## Recommended Git Checkpoint

Recommended branch/checkpoint name:

`checkpoint/day-00-restart-baseline-2026-07-01`

Recommended tag after commit:

`day-00-restart-baseline-green-2026-07-01`

## Day 1 Start Decision

**safe to start Day 1**

Conditions:

- Start from this dirty-but-green baseline.
- Do not rewrite stable English/Hinglish/Hindi behavior.
- Treat Punjabi and all other languages as future language-pack work, not currently production-ready native languages.
