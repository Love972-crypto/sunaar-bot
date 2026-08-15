# Sunaar Website Admin - Implementation and Final QA Report

Date: 2026-08-15

## Final Verdict

**LOCAL RELEASE / CODE READINESS: READY**

- Known application bugs: 0
- Final 100k BUG: 0
- Final 100k REVIEW: 0
- Independent audit violations: 0
- No git add or commit was performed.
- Public internet deployment is not claimed by this report. VPS secrets, persistent media storage, HTTPS, backups, and production monitoring still belong to deployment operations.

## Delivered Website Admin

The existing `/internal` workspace now contains a dedicated Website Admin module with:

- Dashboard
- Website Pages
- Collections
- Media Library
- Offers & Business Facts
- Stores & Contact
- Gold Rates
- Preview & Publish
- Version History
- Bot, Leads & Documents links

The editor workflow is:

1. Upload or select media.
2. Save a private draft.
3. Preview the exact draft website on desktop or mobile.
4. Validate content, media, protected facts, and bot-shared fields.
5. Publish all changes atomically.
6. Review immutable version history or roll back to a previous published revision.

## Data and Versioning

New migrations:

- `apps/api/migrations/012_website_admin.sql`
- `apps/api/migrations/013_site_content_schema_state.sql`
- `apps/api/migrations/014_site_media_mobile_focal.sql`

The implementation includes:

- Private draft and published snapshots.
- Immutable page revision history.
- Atomic publish and rollback transactions.
- Exact before/after audit data with actor and timestamp.
- Seeded fallback content matching the existing public website.
- Safe public fallback content when the published-content API is unavailable.

## Permissions and Security

- Owner/Super Admin: edit, publish, and rollback.
- Manager: upload media, edit drafts, and validate; cannot publish.
- Staff: read-only Website Admin access.
- Unauthenticated draft preview is rejected.
- Public callers cannot read draft media.
- Public lead requests cannot write CRM-only source/status fields.
- Every Website Admin mutation is written to the audit trail.

## Media Safety

- Persistent media location is outside `dist` and Git runtime output.
- File extension alone is not trusted; magic bytes and actual image dimensions are checked.
- Only approved image/video MIME types are accepted.
- Oversized, invalid, executable, or malformed uploads are rejected.
- Images receive WebP and thumbnail derivatives.
- Desktop and mobile focal points are stored independently.
- Alt text is required where applicable.
- Video poster and supported-format validation are enforced.
- Media referenced by published or draft content cannot be deleted silently.

## Website and Bot Canonical Facts

Published Website Admin content is now the canonical source for:

- Stores, address, phone, timing, visibility, and pincode.
- Public WhatsApp and CRM contact numbers.
- 0% making offer.
- Diamond-value offer.
- Jewellery GST fact.
- Owner-verified 24kt, 22kt, and 18kt gold rates.

Bot-shared protected facts cannot be published while hidden or disconnected from bot sync. Public answers use the published canonical facts while preserving safe compiled fallbacks.

Jaipur is canonicalized as:

- Name: `Jaipur showroom`
- Address includes: `C Scheme`
- Address: Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001
- Phone: +91 9875932144

## Bugs Found and Fixed During Final QA

### 1. Customer gold estimates could drift by Rs.1

Cause: a purity-adjusted per-10g value was rounded before multiplying by the customer weight.

Fix: the full purity ratio is now preserved and rounding happens only once on the final metal value. An explicitly owner-published purity rate still takes priority.

Regression proof at the QA rate of Rs.97,400 per 10g 22kt:

- 25g 18kt: Rs.1,99,227
- 100g 18kt: Rs.7,96,909
- 2.5g 14kt: Rs.15,495
- 100g 14kt: Rs.6,19,818

The four former wrong Rs.1 variants occur zero times in the final raw 100k answers.

### 2. Stale Jaipur QA matcher

Cause: one old rule required the combined phrase `Jaipur C Scheme` even though the approved title is `Jaipur showroom` and `C Scheme` belongs in the address.

Fix: the grader now independently requires `Jaipur showroom` and `C Scheme`.

Final raw proof: 216/216 Jaipur showroom question rows contain both canonical facts.

### 3. Out-of-network showroom answers

Faridabad and other unsupported-city questions no longer dump the full showroom network. They ask for a useful nearby city/pincode while preserving verified public details.

## Automated Gates

- API focused calculator/template/parallel-route tests: 1,241/1,241 pass.
- API full tests: 76 files, 3,115/3,115 pass.
- Web full tests: 17 files, 82/82 pass.
- API production build: pass.
- Web production build: pass; 1,604 modules and 20 public routes plus 404 metadata prerendered.
- Workspace TypeScript lint: pass.
- Strict real-world eval: 890/890 pass, BUG 0.
- Real-customer eval: 1,000/1,000 pass, BUG 0.
- Final smoke: 1,000/1,000 pass, BUG 0, REVIEW 0, accepted true.

## Final 100k Proof

Round: `website-admin-final-postfix-100k-20260815`

- QA schema: 7
- Total/completed: 100,000/100,000
- PASS: 100,000
- BUG: 0
- REVIEW: 0
- Accepted: true
- Source stable: true
- Offline network guard: true
- Source SHA-256: `aefdb0af264e6d5c4342f9f2223e664581b7d0e97aeb647abad708b07eb191d6`
- Independent audit: 100,000 pass, 0 fail, 0 violations
- Declared-status mismatch: 0
- UTF-8 valid: true
- Negative-fixture discrimination: pass

Raw independent recount:

- Parsed answer rows: 100,000
- PASS rows: 100,000
- Rows with reasons: 0
- U+FFFD/undefined/NaN/template-token rows: 0

Important evidence:

- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-summary.json`
- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-integrity.json`
- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-bug-report.md`
- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-independent-audit.json`
- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-independent-audit.md`
- `output/self-stress/sunaar-website-admin-final-postfix-100k-20260815-independent-audit-failures.csv`

## Browser and Responsive QA

- Public site and authenticated `/internal` Website Admin render successfully.
- Draft Website Admin navigation, Stores editor, exact canonical fields, and public site content were rechecked in the live browser.
- Public route coverage in this implementation cycle included all public routes, direct loading, and responsive layouts.
- Website Admin desktop/tablet overflow was corrected with a dedicated internal breakpoint.
- Test device emulation was cleared after QA.
- The final calculator fix was API-only and did not change public layout code.

## Backup and Restore Proof

Backup:

- `output/backups/website-admin-final-20260815.sqlite`
- Manifest: `output/backups/website-admin-final-20260815.sqlite.manifest.json`
- Bytes: 4,419,584
- SHA-256: `7c42f3ecac38c0f98250126e1696256a8c6d1f279c283e9adc78c3bf094f654c`
- SQLite quick check: ok
- Schema objects: 125
- Applied migrations: 14

The backup was copied to an isolated restore-rehearsal database, opened successfully, and passed integrity verification. The live database was not replaced.

## Recommended Commit Set

Commit the goal-specific source and tests together:

- Website Admin migrations 012-014.
- `apps/api/src/routes/websiteAdminRoutes.ts` and Website Admin route wiring.
- Site content, media, version-signal, public-business-facts, and gold-value services.
- Public/internal API integration files touched by canonical content.
- Website Admin API, service, media, bot-sync, and calculator tests.
- `apps/web/src/ui/WebsiteAdmin.tsx`, Internal navigation/styles, SiteContext integration, public page consumers, and their tests.
- Package manifests/lockfile only where required by these source changes.
- This implementation report and the six small final 100k summary/audit artifacts listed above.

Do not commit by default:

- `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`.
- The 215 MB QA database.
- The 113 MB answers CSV and 180 MB answers JSON.
- Generated question dumps, `dist`, caches, logs, temporary calibration files, or restore-rehearsal copies.
- Old superseded QA rounds and unrelated historical output folders.

Human decision before staging:

- Existing collection images, brand videos, and other large public media: commit only if Git remains the chosen permanent asset store; otherwise migrate them to persistent object/VPS storage.
- The worktree contains older frontend/bot work mixed into some modified files. Review the release diff as one coherent current-product baseline or split it carefully; do not blindly stage every historical output artifact.

## Remaining Deployment Operations

These are external deployment tasks, not known code bugs:

- Configure production secrets and owner credentials.
- Mount and back up persistent `data/site-media` and database storage.
- Configure HTTPS, reverse proxy, process supervision, firewall, and health monitoring.
- Run a production backup/restore drill on the target VPS.
- Run final owner UAT against the deployed domain before DNS cutover.
