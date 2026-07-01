# Day 01 Language Architecture Report

Generated: 2026-07-01T05:51:39Z  
Workspace: `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot`

## Base Checkpoint

- Branch: `checkpoint/day-00-restart-baseline-2026-07-01`
- Commit: `8824b958373b3ce0b75a59b2ec653e66c947226f`
- Short commit: `8824b95`
- Tag: `day-00-restart-baseline-green-2026-07-01`

## Final Verdict

**Day 1 pass**

Reason: the language architecture registry/helper layer was hardened, registry-focused tests were added, and every required regression command exited with code `0`. Existing English, Hinglish, and Hindi proof counts remained green.

## Files Changed

Intentional Day 1 source/test changes:

- `apps/api/src/services/languageService.ts`
- `apps/api/src/tests/languageService.test.ts`

Generated proof artifacts:

- `output/day-01-language-architecture-logs/`
- `output/day-01-language-architecture-report.md`

Validation commands also regenerated existing report outputs such as `qa_report.md`, `output/real-customer-eval-summary.json`, and `output/real-world-testing/real-world-test-report.md`. These are proof-run outputs, not Day 1 application-code changes.

## What Changed

- Added explicit `LanguageSupportLevel`, `LanguageDirection`, and `LanguageResponseMode` types.
- Expanded `LanguageConfig` so each registry entry now has:
  - `code`
  - `displayName`
  - `nativeName`
  - `script`
  - `direction`
  - `enabled`
  - `supportLevel`
  - `fallbackLanguage`
  - `responseMode`
  - `notes`
  - `detectionMarkers`
- Kept backwards-compatible aliases:
  - `name`
  - `scriptFamily`
- Added `SUPPORTED_LANGUAGE_CODES` as the canonical supported-code list.
- Kept existing answer behavior: no routing, pricing, showroom, KB, or business-rule logic was changed.

## Helper Functions Added

- `normalizeLanguageCode(input)`
- `isLanguageEnabled(code)`
- `getFallbackLanguage(code)`
- `getResponseMode(code)`
- `isRtlLanguage(code)`
- `getPublicEnabledLanguages()`
- `getSupportLevel(code)`
- `isCustomerReadyLanguage(code)`

Existing helpers preserved:

- `getLanguageConfig(code)`
- `detectInputLanguage(text)`
- `resolveResponseLanguage(detected)`
- `toTemplateLanguageMode(responseLanguage)`
- `detectTemplateLanguage(text)`
- `normalizeMultilingualInput(text)`

## Language Registry Table

| Code | Display | Native | Script | Direction | Enabled | Support level | Fallback | Response mode | Status |
|---|---|---|---|---|---|---|---|---|---|
| `en` | English | English | latin | ltr | true | customer_ready | en | en | Native customer-ready |
| `hinglish` | Hinglish | Hinglish | latin | ltr | true | customer_ready | hinglish | hinglish | Native customer-ready |
| `hi` | Hindi | हिन्दी | devanagari | ltr | true | production_copy_ready | hi | hi | Production-copy ready for covered routes |
| `pa` | Punjabi | ਪੰਜਾਬੀ | gurmukhi | ltr | true | fallback_level | en | en | Detection/fallback only; not native customer-ready |
| `gu` | Gujarati | ગુજરાતી | gujarati | ltr | false | detection_only | en | en | Detection foundation only |
| `mr` | Marathi | मराठी | devanagari | ltr | false | detection_only | en | en | Detection foundation only |
| `bn` | Bengali | বাংলা | bengali | ltr | false | detection_only | en | en | Detection foundation only |
| `ta` | Tamil | தமிழ் | tamil | ltr | false | detection_only | en | en | Detection foundation only |
| `te` | Telugu | తెలుగు | telugu | ltr | false | detection_only | en | en | Detection foundation only |
| `kn` | Kannada | ಕನ್ನಡ | kannada | ltr | false | detection_only | en | en | Detection foundation only |
| `ml` | Malayalam | മലയാളം | malayalam | ltr | false | detection_only | en | en | Detection foundation only |
| `ur` | Urdu | اردو | arabic | rtl | false | detection_only | en | en | RTL detection foundation only |

## Test Additions

Added 3 registry-focused test blocks in `apps/api/src/tests/languageService.test.ts`:

1. Complete registry entry test for all supported codes.
2. Honest support-level test for English, Hinglish, Hindi, Punjabi, and Urdu.
3. Helper-function contract test for normalization, fallback, response mode, RTL, support level, customer-ready status, and public enabled exposure.

Updated one existing config test into a stricter registry contract.

Observed test count change:

- Day 00 API tests: `576`
- Day 01 API tests: `579`
- Net new tests: `3`

Targeted language-service proof:

- `npm run test --workspace apps/api -- src/tests/languageService.test.ts`
- Result: `72/72` tests passed.

## Agent Review Loop

- Bohr: confirmed original registry/helper gaps.
- Harvey: proposed registry contract tests; incorporated the required assertions while keeping Punjabi as `fallback_level`.
- Ptolemy: reviewed regression risks around script detection, Hindi fallback, gold-rate routes, public intent fallback, and chat lead-capture language.
- Euler: provided proof-report checklist; report includes the requested command proof table and language readiness matrix.

## Regression Status

No business behavior was changed.

Locked behaviors not touched:

- 22K live website rate remains canonical.
- 18K/14K rough estimates remain active.
- 24K/pure gold remains manual confirmation CTA.
- 1 tola = 10g.
- 0% making charges on gold jewellery.
- EMI remains unavailable.
- Old gold exchange remains no-cash/new-purchase only.
- Silver/chandi, platinum, and white gold remain not offered.
- Complaint helpline remains `8968827022`.
- Generic callback number remains `+91 70289 70289`.
- Showroom data was not changed.

## English/Hinglish/Hindi Stability

From `npm run eval:real-world`:

| Language | Total | Pass | Bugs |
|---|---:|---:|---:|
| English | 254 | 254 | 0 |
| Hinglish | 304 | 304 | 0 |
| Hindi | 202 | 202 | 0 |
| Punjabi fallback checks | 60 | 60 | 0 |

Hindi copy-quality proof:

- Hindi copy-quality tests: `52`
- Hindi forbidden phrase failures: `0`
- Hindi native answer count: `202`

## Punjabi Status

Punjabi remains **fallback-level only**.

- Gurmukhi detection exists.
- Normalization/fallback checks pass.
- Response mode is English fallback (`en`).
- It is not marked `customer_ready`.
- No native Punjabi customer answer pack was added.

## Unsupported Language Status

Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, and Urdu remain **detection_only**.

- They are present in the registry.
- They are not public customer-ready.
- Response mode falls back safely to English.
- Urdu is correctly marked RTL.

## Command Pass/Fail Proof

| Command | Status | Exit code | Exact proof | Log |
|---|---|---:|---|---|
| `git status` | PASS | 0 | Exit code 0; status captured. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\git_status.log` |
| `npm run test --workspace apps/api` | PASS | 0 | `Test Files 14 passed (14)` / `Tests 579 passed (579)` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_test_--workspace_apps_api.log` |
| `npm run eval:public` | PASS | 0 | `Public golden eval passed: 112/112` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_eval_public.log` |
| `npm run eval:sunaar` | PASS | 0 | `Sunaar KB eval passed` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_eval_sunaar.log` |
| `npm run eval:real-customer` | PASS | 0 | `total 1000`, `pass 1000`, `bug 0` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_eval_real-customer.log` |
| `npm run eval:real-world` | PASS | 0 | `total_cases 820`, `pass 820`, `bug 0`, Hindi copy failures `0` | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_eval_real-world.log` |
| `npx tsc -p apps/api/tsconfig.json --noEmit` | PASS | 0 | Exit code 0; no TypeScript errors. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npx_tsc_-p_apps_api_tsconfig.json_--noEmit.log` |
| `npm run build --workspaces` | PASS | 0 | API TypeScript build passed; web TypeScript + Vite build passed; Vite `built in 19.04s`. | `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot\output\day-01-language-architecture-logs\npm_run_build_--workspaces.log` |

## Known Risks

1. Punjabi is fallback-level, not native customer-ready.
2. Future Gujarati/Marathi/Bengali/Tamil/Telugu/Kannada/Malayalam/Urdu packs need native copy and route tests before customer use.
3. Marathi and Hindi both use Devanagari; separate Marathi detection will need more than script detection.
4. Urdu needs RTL UI/copy work before native customer readiness.
5. `publicIntentService` still has many English/Hinglish fallback branches; covered Hindi routes depend on `publicTemplateBrain` staying first.
6. `chatService` has local lead-capture language detection; future Day work should decide whether to unify it with `languageService`.
7. New language packs must not alter locked business rules or pricing routes.
8. Generated eval outputs remain large and should not be blindly committed.

## Day 1 Decision

**Day 1 pass.**

Safe to continue to Day 2, with the constraint that future language packs must remain isolated behind `supportLevel`, `responseMode`, and route-specific tests.
