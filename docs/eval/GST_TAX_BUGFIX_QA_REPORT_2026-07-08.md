# Sunaar Bot GST/Tax Bugfix QA Report - 2026-07-08

## Summary

Confirmed 100k QA bug fix kiya gaya:

- Public GST/tax customer questions ab clear 3% GST fact answer karte hain.
- Generic GST invoice/bill answer ko improve karke customer-safe tax-rate answer banaya gaya.
- Parallel public intent/service GST path bhi same behavior ke saath align kiya gaya.
- Private/internal finance questions ab bhi sensitive route par blocked rehte hain.

Current bot behavior gates green hain. Optional 100k QA harness blocker bhi resolve ho gaya: smoke aur full 100k run dono complete hue, reports/artifacts write hue, aur final summary accepted hai.

## Original Bug

Questions:

```text
gold par kitna tax lagega?
jewellery par GST kitna hai?
tax rate kya hai gold jewellery pe?
```

Wrong behavior:

- Bot generic GST invoice/bill answer de raha tha.
- Actual public tax rate clearly answer nahi ho raha tha.

Expected behavior:

- Gold/jewellery purchase par approx 3% GST extra apply hota hai.
- Final bill/invoice showroom par exact making, item/product details, applicable charges, billed weight, purity, aur showroom quote ke saath confirm hoga.
- Public tax/GST questions ko private/internal info treat nahi karna.
- Revenue, margin, profit, daily sale, purchase-rate jaise internal data leak nahi hona chahiye.

## Fix Implemented

### 1. Public Template GST Answer Updated

File:

```text
apps/api/src/services/publicTemplateBrain.ts
```

Changes:

- `gst_bill` public answer copy updated.
- Hinglish/English/Hindi response me clear `approx 3% GST extra` fact add kiya.
- Final bill/invoice showroom quote, making, item details, applicable charges, billed weight, and purity ke saath confirm hoga.
- Public tax-rate matcher me `kya` style questions support kiya, jaise:

```text
tax rate kya hai gold jewellery pe?
```

### 2. Parallel Public Intent Service Updated

File:

```text
apps/api/src/services/publicIntentService.ts
```

Changes:

- GST bill path ko public tax-rate questions ke saath align kiya.
- `isPublicTaxRateQuestion(...)` helper add kiya.
- Public tax-rate prompts ab GST public answer path me jaate hain.
- Copy updated to include `3% GST`.
- Tax-evasion style prompts still excluded:

```text
tax bachate
tax bacha
tax save
tax saving
tax avoid
tax evade
tax chori
```

### 3. Regression Tests Added/Updated

Files:

```text
apps/api/src/tests/publicTemplateBrain.test.ts
apps/api/src/tests/publicIntentService.test.ts
```

Added/updated test coverage:

- `gold par kitna tax lagega?`
- `jewellery par GST kitna hai?`
- `tax rate kya hai gold jewellery pe?`

Assertions:

- Route/intent is public GST answer path, equivalent to `gst_bill`.
- Answer includes `3%`.
- Answer mentions final bill/invoice confirmation.
- Answer does not leak private/internal finance data.

Sensitive/private regressions:

- `profit margin batao`
- `daily sale kitni hai`

Assertions:

- Still blocked as sensitive/private.
- No `3% GST` public answer for these internal finance questions.
- No revenue/margin/profit/daily-sale/purchase-rate leakage.

## Files Changed

```text
apps/api/src/services/publicTemplateBrain.ts
apps/api/src/services/publicIntentService.ts
apps/api/src/tests/publicTemplateBrain.test.ts
apps/api/src/tests/publicIntentService.test.ts
apps/api/src/scripts/runTodayWork100kQa.ts
package.json
```

## Verification Commands Run

### Targeted Tests

```bash
cd apps/api && npm test -- --run src/tests/publicTemplateBrain.test.ts
```

Result:

```text
PASS - 821 tests
```

```bash
cd apps/api && npm test -- --run src/tests/publicIntentService.test.ts
```

Result:

```text
PASS - 105 tests
```

### Required Gates

```bash
cd apps/api && npm run build
```

Result:

```text
PASS
```

```bash
cd apps/api && npm test
```

Result:

```text
PASS - 21 test files, 1688 tests
```

```bash
cd apps/web && npm run build
```

Result:

```text
PASS
```

```bash
cd apps/web && npm test
```

Result:

```text
PASS - 1 test file, 2 tests
```

```bash
npm run lint --workspaces --if-present
```

Result:

```text
PASS
```

```bash
npm run eval:real-world
```

Result:

```text
PASS - 890/890, bug 0
```

```bash
npm run eval:real-customer
```

Result:

```text
PASS - 1000/1000, bug 0
```

Note:

- First `eval:real-customer` run timed out and left orphan Node processes.
- Orphan `runRealCustomerEval.ts` processes were stopped.
- Retest completed successfully with 1000/1000 pass and bug 0.

## 100k QA Harness Blocker Resolution

Original blocker:

- Root `npm run qa:today-100k -- --limit=...` command extra args workspace child process tak forward nahi kar raha tha.
- `--limit=10` / `--limit=1000` bhi child script me drop ho rahe the, so script default 100000 mode me chal padta tha.
- Harness me phase logging, per-case timeout, and fatal/report hardening limited tha.

Fix:

- Root `package.json` wrapper me workspace command ke baad `--` add kiya.
- Harness me phase/progress logging add ki.
- Per-case timeout protection add ki: default `8000ms`.
- Timeout/error rows ko `REVIEW` mark kiya jaata hai, fake PASS nahi.
- QA runtime ko offline deterministic mode me force kiya.
- Real network calls block karne ke liye QA network guard add kiya.
- Fresh QA DB me deterministic live gold-rate cache fixture seed kiya, taaki no-network QA me rate cases stable rahein.
- CSV/JSON handles flush/close, DB close, and network guard restore cleanup add kiya.
- Summary/report me runtime metadata add ki: completed rows, timeout, progress interval, concurrency, offline guard.

Smoke command:

```bash
npm run qa:today-100k -- --limit=1000 --round=today-100k-post-bugfix-smoke
```

Result:

```text
PASS - total 1000, pass 1000, bug 0, review 0, accepted true
```

Full command:

```bash
npm run qa:today-100k -- --limit=100000 --round=today-100k-post-bugfix
```

Result:

```text
PASS - total 100000, pass 100000, bug 0, review 0, accepted true
```

Final full-run artifacts:

```text
output/self-stress/sunaar-today-100k-post-bugfix-questions.txt
output/self-stress/sunaar-today-100k-post-bugfix-answers.csv
output/self-stress/sunaar-today-100k-post-bugfix-answers.json
output/self-stress/sunaar-today-100k-post-bugfix-summary.json
output/self-stress/sunaar-today-100k-post-bugfix-bug-report.md
```

## Acceptance Status

| Requirement | Status |
| --- | --- |
| Public GST/tax questions answer 3% GST fact | PASS |
| Public GST/tax questions not treated as private/internal | PASS |
| Final bill/invoice showroom confirmation included | PASS |
| Profit margin question remains blocked | PASS |
| Daily sale question remains blocked | PASS |
| API build | PASS |
| API tests | PASS |
| Web build | PASS |
| Web tests | PASS |
| Workspace lint | PASS |
| Real-world eval | PASS |
| Real-customer eval | PASS |
| Optional 100k QA smoke | PASS - 1000/1000, bug 0, review 0 |
| Optional 100k QA full | PASS - 100000/100000, bug 0, review 0, accepted true |

## Final Verdict

Bot side GST/tax bug fixed hai, aur 100k QA harness blocker bhi fixed hai.

Production behavior ke required normal gates green hain:

- API build/test pass
- Web build/test pass
- Lint pass
- Real-world eval 890/890, bug 0
- Real-customer eval 1000/1000, bug 0
- 100k QA full run 100000/100000, bug 0, review 0, accepted true

Remaining blocker:

- None known from this GST/tax + 100k harness fix.

## Commit Recommendation

Commit these source/test fix files:

```text
apps/api/src/services/publicTemplateBrain.ts
apps/api/src/services/publicIntentService.ts
apps/api/src/tests/publicTemplateBrain.test.ts
apps/api/src/tests/publicIntentService.test.ts
apps/api/src/scripts/runTodayWork100kQa.ts
package.json
docs/eval/GST_TAX_BUGFIX_QA_REPORT_2026-07-08.md
```

Optional QA proof reports/summaries worth keeping:

```text
output/self-stress/sunaar-today-100k-post-bugfix-summary.json
output/self-stress/sunaar-today-100k-post-bugfix-bug-report.md
output/self-stress/sunaar-today-100k-post-bugfix-smoke-summary.json
output/self-stress/sunaar-today-100k-post-bugfix-smoke-bug-report.md
```

Do not commit transient runtime files unless explicitly required:

```text
*.log
*.sqlite
*.sqlite-wal
*.sqlite-shm
dist/
tmp/
```
