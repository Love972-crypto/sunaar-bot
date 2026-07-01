# Day 02 Language Detection Report

Generated: 2026-07-01T07:10:00Z  
Workspace: `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot`

## Final Verdict

**Day 2 pass**

Reason: language detection was hardened, required detection tests were added, and all required regression commands exited with code `0`. English, Hinglish, Hindi, and Punjabi fallback regression suites remained green.

## Files Changed

Source/test changes:

- `apps/api/src/services/languageService.ts`
- `apps/api/src/tests/languageService.test.ts`

Generated proof artifacts:

- `output/day-02-language-detection-logs/`
- `output/day-02-language-detection-report.md`

No vector/chunk/RAG files were changed.

## Detection Rules Added

- Added `normalizedText` and `responseMode` to `LanguageDetection`.
- Added common UTF-8 mojibake script detection for garbled examples from copied docs/prompts.
- Switched script detection from first-match to dominant-script counting.
- Added Roman Punjabi detector for:
  - `sona da rate`
  - `gold da rate`
  - `showroom kithe hai`
  - `Chandigarh showroom daso`
  - `rate dasso`
  - `call karwa do ji`
  - `complaint karni aa`
  - `purana sona exchange karna`
  - `making charge kinni hai`
  - `payment kiven kar sakde haan`
  - `paaji gold rate daso`
  - `bill milda hai?`
  - `EMI hai?`
  - `manager naal gal karni aa`
- Added Marathi-marker detection only when clear Marathi words appear in Devanagari input. Otherwise Devanagari remains Hindi.
- Added English false-positive guard for isolated technical English phrases such as `par value report`, `SE certificate status`, `H rate card`, and `ka code sample`.

## Detection Output

`detectInputLanguage(text)` now returns:

- `language`
- `confidence`
- `script`
- `normalizedText`
- `responseMode`

Confidence remains heuristic and is not presented as model certainty.

## Tests Added

Language detection test coverage now includes:

| Test bucket | Count |
|---|---:|
| English detection | 30 |
| Roman Hinglish detection | 50 |
| Hindi Devanagari detection | 50 |
| Punjabi/Gurmukhi + Roman Punjabi detection | 50 |
| Gujarati detection | 10 |
| Bengali detection | 10 |
| Tamil detection | 10 |
| Telugu detection | 10 |
| Kannada detection | 10 |
| Malayalam detection | 10 |
| Urdu detection | 10 |
| Negative false-positive detection | 15 |
| Mojibake repair/detection | 9 |

Targeted language-service proof:

- Command: `npm run test --workspace apps/api -- src/tests/languageService.test.ts`
- Result: `346/346` tests passed.

Full API test count:

- Day 1: `579`
- Day 2: `853`
- Net added through Day 2: `274`

## False Positives Fixed

Detection-level false positives fixed:

- `the gold price` stays English, not Hinglish.
- `par value report` stays English.
- `SE certificate status` stays English.
- `H rate card` stays English.
- `ka code sample` stays English.
- `score/store` negative checks remain non-showroom at language-normalization level.
- `kharab` no longer normalizes to or implies `Kharar`.

Route-level risks discovered but not changed because Day 2 was detection-only:

- `golden temple kaha hai` can still route into showroom logic in template brain.
- `cricket ka score kya hai` variants may need stronger route-level out-of-scope guards.
- `Kharar service hai?` and `service kharab hai` need separate route-level coverage in a later routing day.

## False Negatives Fixed

- Roman Punjabi inputs now detect as `pa` instead of English/Hinglish fallback.
- Copied mojibake examples such as garbled Hindi/Punjabi/Gujarati/Bengali/Tamil/Telugu/Kannada/Malayalam/Urdu now map to the intended script/language bucket.
- Mixed Latin + native-script inputs now use dominant native-script detection.
- Roman Hinglish phrases such as `complaint number do` are now detected as Hinglish.
- Standalone Hindi/Hinglish `kharab` is now detected as Hinglish without being confused with `Kharar`.

## Script Detection Results

| Script/language | Status |
|---|---|
| English / Latin | Passed |
| Hinglish / Roman Hindi | Passed |
| Hindi / Devanagari | Passed |
| Punjabi / Gurmukhi | Passed |
| Roman Punjabi | Passed as `pa`, response fallback `en` |
| Gujarati | Passed, detection-only |
| Marathi | Marker-based only; detection-only |
| Bengali | Passed, detection-only |
| Tamil | Passed, detection-only |
| Telugu | Passed, detection-only |
| Kannada | Passed, detection-only |
| Malayalam | Passed, detection-only |
| Urdu / Arabic script | Passed, detection-only, RTL in registry |

## Support-Level Confirmation

| Language | Code | Support level after Day 2 |
|---|---|---|
| English | `en` | `customer_ready` |
| Hinglish | `hinglish` | `customer_ready` |
| Hindi | `hi` | `production_copy_ready` |
| Punjabi | `pa` | `fallback_level` |
| Gujarati | `gu` | `detection_only` |
| Marathi | `mr` | `detection_only` |
| Bengali | `bn` | `detection_only` |
| Tamil | `ta` | `detection_only` |
| Telugu | `te` | `detection_only` |
| Kannada | `kn` | `detection_only` |
| Malayalam | `ml` | `detection_only` |
| Urdu | `ur` | `detection_only` |

Punjabi was not marked customer-ready. Detection improved, but native Punjabi answers were not added.

## Regression Results

From `npm run eval:real-world`:

| Expected language | Total | Pass | Bugs |
|---|---:|---:|---:|
| English | 254 | 254 | 0 |
| Hinglish | 304 | 304 | 0 |
| Hindi | 202 | 202 | 0 |
| Punjabi fallback checks | 60 | 60 | 0 |

Overall real-world result:

- Total deterministic customer-style cases: `820`
- Passed: `820`
- Bugs: `0`
- Hindi copy-quality failures: `0`

Real-customer eval:

- Total: `1000`
- Pass: `1000`
- Bug: `0`

## Business-Rule Confirmation

No locked Sunaar business rule was changed.

Untouched:

- 22K live website rate remains canonical.
- 18K/14K rough estimates remain active.
- 24K/pure gold remains manual confirmation CTA.
- 1 tola = 10g.
- 0% making charges on gold jewellery.
- EMI remains unavailable.
- Old gold exchange remains no-cash/new-purchase only.
- Silver/chandi, platinum, and white gold remain not offered.
- Complaint helpline remains `8968827022`.
- Callback number remains `+91 70289 70289`.
- Showroom addresses and phone numbers were not changed.

## Vector/Chunk/RAG Architecture Confirmation

The following files were not modified:

- `apps/api/src/services/vectorStore.ts`
- `apps/api/src/services/embeddingService.ts`
- `apps/api/src/services/retrievalService.ts`
- `apps/api/src/services/ingestionService.ts`
- `apps/api/src/services/chunkService.ts`

## Command Pass/Fail Proof

| Command | Status | Exit code | Exact proof | Log |
|---|---|---:|---|---|
| `git status --short` | PASS | 0 | Changed files captured; vector/chunk/RAG files not modified. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\git_status.log` |
| `npm run test --workspace apps/api` | PASS | 0 | `Test Files 14 passed (14)` / `Tests 853 passed (853)` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_test_--workspace_apps_api.log` |
| `npm run eval:public` | PASS | 0 | `Public golden eval passed: 112/112` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_eval_public.log` |
| `npm run eval:sunaar` | PASS | 0 | `Sunaar KB eval passed` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_eval_sunaar.log` |
| `npm run eval:real-customer` | PASS | 0 | `total 1000`, `pass 1000`, `bug 0` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_eval_real-customer.log` |
| `npm run eval:real-world` | PASS | 0 | `total_cases 820`, `pass 820`, `bug 0`; English/Hinglish/Hindi/Punjabi fallback counts green. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_eval_real-world.log` |
| `npx tsc -p apps/api/tsconfig.json --noEmit` | PASS | 0 | Exit code 0; no TypeScript errors. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npx_tsc_-p_apps_api_tsconfig.json_--noEmit.log` |
| `npm run build --workspaces` | PASS | 0 | API TypeScript build passed; web TypeScript + Vite build passed; Vite `built in 23.87s`. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-02-language-detection-logs\npm_run_build_--workspaces.log` |

## Known Risks

1. Day 2 improved detection only; it did not add native Punjabi templates.
2. Route-level false positives from `golden temple kaha hai` and broader cricket/score variants remain separate routing work.
3. Marathi detection is marker-based and still needs proper Marathi test packs before customer use.
4. Urdu is RTL detection-only; UI/copy work is still required.
5. Mojibake detection maps common script prefixes but is still heuristic.
6. Language detection confidence is heuristic, not a model confidence score.
7. Future language packs must stay isolated behind `supportLevel` and regression tests.

## Day 2 Decision

**Day 2 pass.**

Safe to continue to the next day, with route-level false-positive hardening scheduled separately from language detection.
