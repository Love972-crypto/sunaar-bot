# Sunaar Bot Production Readiness Runbook

Last updated: 2026-08-27

## Current Readiness

- Code QA state is green from the latest Day 10 and post-Day-10 bug-hunt reports.
- Website chat, WhatsApp simulation, Facebook DM simulation, and Instagram DM simulation are code-ready in dry-run/offline mode.
- Live channel go-live is not claimed until real Meta/WhatsApp credentials, public HTTPS webhook URL, permissions, and live inbound/outbound tests are complete.
- Current API database implementation supports SQLite only. Do not deploy with `DATABASE_PROVIDER=postgres` until the app has a real Postgres implementation.

## Required Secrets

Set these before production:

```env
NODE_ENV=production
PORT=4000
WEB_ORIGIN=https://your-web-origin.example
PUBLIC_API_ORIGIN=https://api.your-domain.example
DATABASE_PROVIDER=sqlite
SQLITE_DB_PATH=/data/sunaar-bot.sqlite
UPLOAD_DIR=/data/uploads
SITE_MEDIA_DIR=/data/site-media
CHROMA_PATH=/data/chroma
JWT_SECRET=replace-with-a-long-random-production-secret
GOLD_RATE_FALLBACK_MODE=disabled
PUBLIC_RATE_LIMIT_PER_MINUTE=30
PUBLIC_READ_RATE_LIMIT_PER_MINUTE=3000
INTERNAL_RATE_LIMIT_PER_MINUTE=120
WEBHOOK_RATE_LIMIT_PER_MINUTE=3000
TRUST_PROXY_HOPS=1
HTTP_REQUEST_TIMEOUT_MS=30000
EMBEDDING_CANARY_TIMEOUT_MS=90000
PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS=120000
HTTP_HEADERS_TIMEOUT_MS=15000
HTTP_KEEP_ALIVE_TIMEOUT_MS=5000
SHUTDOWN_GRACE_MS=35000
WHATSAPP_HANDOFF_URL=https://wa.me/
RAG_ANSWER_MODE=deterministic
AI_PROVIDER=local
EMBEDDING_PROVIDER=transformers
AI_EMBEDDING_MODEL=Xenova/bge-m3
AI_EMBEDDING_REVISION=replace-with-40-or-64-character-model-commit-sha
AI_EMBEDDING_ARTIFACT_DIGEST=sha256:replace-with-64-character-model-artifact-digest
```

`AI_EMBEDDING_REVISION` must be a commit SHA, not `main`, `production`, or a tag. The artifact digest must identify the exact model bytes used to build every persisted vector index. Changing either value requires rebuilding the customer KB and document vectors before release.

`RAG_ANSWER_MODE=deterministic` with `AI_PROVIDER=local` is supported. If `RAG_ANSWER_MODE=llm`, use an implemented provider (`openai`, `gemini`, or `ollama`) with an explicit model and required credentials. Preflight validates configuration only; actual LLM endpoint/network health remains a separate controlled live readiness check.

Gold rates published by an owner through the Internal admin are the production source for all three purities (24kt, 22kt, and 18kt). Keep `GOLD_RATE_FALLBACK_MODE=disabled` after `sunaarbystj.com` is cut over to this application; otherwise the API could read its own public page as a circular legacy source. When the owner rate is missing or older than its validity window, the public experience deliberately shows the safe ask-for-verified-rate state. `official_site` is available only as an explicit local/dev/test fallback while validating the legacy parser.

For WhatsApp Cloud API:

```env
WHATSAPP_VERIFY_TOKEN=replace-with-meta-webhook-verify-token
WHATSAPP_APP_SECRET=replace-with-meta-app-secret
WHATSAPP_ACCESS_TOKEN=replace-with-whatsapp-access-token
WHATSAPP_PHONE_NUMBER_ID=replace-with-phone-number-id
WHATSAPP_GRAPH_API_VERSION=replace-with-current-supported-version
WHATSAPP_SEND_MODE=dry_run
```

For Facebook and Instagram DM:

```env
META_VERIFY_TOKEN=replace-with-meta-webhook-verify-token
META_APP_SECRET=replace-with-meta-app-secret
META_PAGE_ACCESS_TOKEN=replace-with-page-access-token
META_GRAPH_API_VERSION=replace-with-current-supported-version
META_SEND_MODE=dry_run
CHANNEL_SEND_TIMEOUT_MS=5000
CHANNEL_SEND_MAX_ATTEMPTS=2
CHANNEL_SEND_RETRY_DELAY_MS=250
```

Move `WHATSAPP_SEND_MODE` and `META_SEND_MODE` from `dry_run` to `cloud` only after live credential checks and a controlled live E2E test pass.
Before every live release, set both Graph API version variables explicitly to versions currently supported by the connected Meta app; the live preflight rejects missing or malformed values.
Cloud outbound calls use bounded retries and a per-attempt timeout. Final cloud delivery failures return a retryable webhook error instead of silently acknowledging a lost reply.

Use dedicated test recipients for the controlled live E2E run:

```env
LIVE_WHATSAPP_TEST_RECIPIENT=replace-with-opted-in-test-number
LIVE_FACEBOOK_TEST_RECIPIENT=replace-with-facebook-test-psid
LIVE_INSTAGRAM_TEST_RECIPIENT=replace-with-instagram-test-igsid
```

Synthetic probes validate endpoint wiring only. They are never accepted as live release evidence. For release evidence, send one real inbound customer message on each provider and wait for the corresponding real outbound delivery or read receipt. Then record the provider-originated inbound message IDs and confirmations:

```env
LIVE_WHATSAPP_INBOUND_MESSAGE_ID=replace-with-real-provider-message-id
LIVE_FACEBOOK_INBOUND_MESSAGE_ID=replace-with-real-provider-message-id
LIVE_INSTAGRAM_INBOUND_MESSAGE_ID=replace-with-real-provider-message-id
LIVE_WHATSAPP_WEBHOOK_SUBSCRIPTION_CONFIRMED=1
LIVE_FACEBOOK_WEBHOOK_SUBSCRIPTION_CONFIRMED=1
LIVE_INSTAGRAM_WEBHOOK_SUBSCRIPTION_CONFIRMED=1
LIVE_WHATSAPP_RECIPIENT_CONFIRMED=1
LIVE_FACEBOOK_RECIPIENT_CONFIRMED=1
LIVE_INSTAGRAM_RECIPIENT_CONFIRMED=1
```

Set confirmation flags to `1` only after a human has verified the provider subscription and controlled recipient. Do not use synthetic, test, or debug event IDs; the evidence audit rejects them.

## Deployment Order

1. Install dependencies with Node 24 or newer.
2. Set production environment variables.
3. Mount a durable volume for SQLite, document uploads, Website Admin media, and vector data. Ensure `SQLITE_DB_PATH`, `UPLOAD_DIR`, `SITE_MEDIA_DIR`, and `CHROMA_PATH` exist with read/write access for the non-root application user. New Docker volumes are seeded with `/data/uploads`, `/data/site-media`, and `/data/chroma`; existing volumes may need a one-time ownership/directory repair.
4. Build once, then use the compiled production commands that remain available after `npm prune --omit=dev`:

```bash
npm run build
npm run db:migrate:prod --workspace apps-api
npm run kb:build:prod --workspace apps-api
npm run vectors:rebuild:prod --workspace apps-api
```

5. Seed or rotate the admin user:

```bash
SEED_ADMIN_PASSWORD='replace-with-strong-password' npm run db:seed:prod --workspace apps-api
```

6. Run the compiled preflight before opening traffic, then start through the production bootstrap entrypoint:

```bash
npm run preflight:production:prod --workspace apps-api -- --target=live --out=/data/production-preflight-live.md
npm start --workspace apps-api
```

The production start script runs `dist/productionEntrypoint.js`, which applies pending migrations and verifies/builds the customer KB index before importing the HTTP server. Do not bypass it by starting `dist/server.js` directly.

The preflight performs non-destructive filesystem write probes, SQLite `quick_check`, privileged-admin/default-password checks, a real embedding-model canary, persisted vector metadata/database consistency checks, and customer-KB index compatibility checks. A missing, unreadable, or unwritable vector directory is a hard failure. The preflight does not call an LLM endpoint and does not claim LLM network readiness.

7. Serve the web app from a static host or reverse proxy the built web app separately.
   - Same-origin deployment: proxy `/api/*` to the API; no `VITE_API_BASE` value is needed.
   - Separate API origin: build the web app with `VITE_API_BASE=https://api.your-domain.example`.
8. Put API behind HTTPS before enabling live webhooks.
   - Bind the app port to loopback/private networking only.
   - Set `TRUST_PROXY_HOPS` to the exact trusted reverse-proxy hop count.
   - Never expose the trusted-proxy app port directly to the public internet.
9. Configure Meta webhook URLs:
   - WhatsApp: `${PUBLIC_API_ORIGIN}/api/whatsapp/webhook`
   - Facebook/Instagram DM: `${PUBLIC_API_ORIGIN}/api/meta/webhook`
10. Keep `SUNAAR_QA_OFFLINE=1` only for QA runs, not live production.
11. Keep `CHANNEL_EVENT_STALE_AFTER_SECONDS` longer than normal request processing time so only genuinely abandoned webhook events are reclaimed.

Runtime probes:

- `/health/live` is a lightweight public liveness probe.
- `/health/ready` and `/health` are minimal public readiness probes and return HTTP 503 when the database or vector canary is unhealthy.
- `/api/internal/health` exposes detailed diagnostics only after internal authentication.
- Every response includes an `X-Request-Id`; error payloads include `request_id`, and production 5xx failures emit a structured log without request bodies or authorization headers.
- The production container runs as the non-root `node` user with a read-only root filesystem; writable database, uploads, vector, model-cache, and temporary paths must stay on the configured volumes/tmpfs.

## Final Smoke Commands

Run these before a production release:

```bash
npm run preflight:production -- --target=dry_run --out=output/production-preflight-dry-run.md
cd apps/api && npm run build && npm test
cd apps/web && npm run build && npm test
npm run lint --workspaces --if-present
npm run eval:real-world
npm run eval:real-customer
npm run qa:today-100k -- --limit=1000 --round=prod-smoke
```

Before live WhatsApp/Facebook/Instagram go-live, set real cloud credentials, complete the real provider exchanges described above, and run:

```bash
npm run preflight:production -- --target=live --out=output/production-preflight-live.md
npm run audit:live-channels -- --observe-provider-events --out=output/live-channel-e2e-evidence.md --json-out=output/live-channel-e2e-evidence.json
```

The provider-observed audit does not manufacture traffic. It verifies the stored, signature-checked inbound events, bot replies, provider outbound IDs, and cryptographically verified delivery/read receipts for all three channels. It refuses to accept missing confirmations, synthetic IDs, or incomplete provider evidence.

An optional controlled synthetic send can be used before the real exchange to validate outbound wiring, but its result is always non-release evidence:

```bash
npm run audit:live-channels -- --synthetic-probe --execute --confirm-live-send --out=output/live-channel-synthetic-probe.md --json-out=output/live-channel-synthetic-probe.json
```

The preflight now includes SQLite file integrity evidence. The live preflight must exit successfully before switching traffic to real channels.

Inside a production image after development dependencies have been pruned, use:

```bash
npm run vectors:rebuild:prod --workspace apps-api
npm run preflight:production:prod --workspace apps-api -- --target=live --out=/data/production-preflight-live.md
```

The un-suffixed commands use `tsx` and are intended for a source checkout with development dependencies installed.

Run the full 100k gate when release time allows:

```bash
npm run qa:today-100k -- --limit=100000 --round=prod-full-100k
npm run audit:languages -- --summary=output/self-stress/sunaar-prod-full-100k-summary.json --out=output/language-readiness-audit.md --json-out=output/language-readiness-audit.json
npm run audit:release -- --target=dry_run --qa-summary=output/self-stress/sunaar-prod-full-100k-summary.json --language-audit=output/language-readiness-audit.json --out=output/release-readiness-audit.md --json-out=output/release-readiness-audit.json
npm run audit:scope -- --language-audit=output/language-readiness-audit.json --dry-run-release=output/release-readiness-audit.json --live-release=output/release-readiness-live.json --out=output/production-scope-audit.md --json-out=output/production-scope-audit.json
```

The language audit cross-checks the 100k summary against the enabled customer-ready language registry and fails if any ready language is missing minimum coverage, has BUG/REVIEW rows, or lacks required per-language safety categories.
The release audit combines the 100k QA summary, language audit, and production preflight into one final verdict. Use `--target=live` only when real cloud credentials and the public HTTPS webhook URL are ready.
For `--target=live`, pass `--live-evidence=output/live-channel-e2e-evidence.json`. Evidence must match `PUBLIC_API_ORIGIN`, be no older than 24 hours, and prove webhook verification, inbound processing, and outbound delivery for WhatsApp, Facebook, and Instagram.
The production scope audit is stricter than the release audit: it also checks the broader "all scheduled Indian languages" objective and fails until every scheduled Indian language is represented in the ready registry and live release evidence is accepted.

## Data And Backup

- Check SQLite integrity before backup or go-live:

```bash
npm run db:integrity -- --json
```

- Create a verified SQLite backup with:

```bash
npm run db:backup -- --out=output/backups/sunaar-prod-backup.sqlite
npm run db:backup:verify -- --file=output/backups/sunaar-prod-backup.sqlite
```

- The backup command uses SQLite `VACUUM INTO`, then runs `PRAGMA quick_check`, writes a manifest, and records a SHA-256 hash.
- Back up `UPLOAD_DIR`, `SITE_MEDIA_DIR`, and `CHROMA_PATH` alongside the verified SQLite backup. Treat all four artifacts as one release snapshot so database media references and vector metadata cannot drift apart during restore.
- To back up a side-by-side clean/recovered database instead of the configured `SQLITE_DB_PATH`, pass `--source=<path>`.
- If the current DB is corrupted or intentionally being rebuilt, prepare a clean migrated DB side-by-side first:

```bash
npm run db:prepare-clean -- --out=output/backups/sunaar-clean.sqlite
npm run db:integrity -- --file=output/backups/sunaar-clean.sqlite --json
```

- Plan a clean/recovered DB cutover without changing the live target:

```bash
npm run db:cutover -- --source=output/backups/sunaar-clean.sqlite --target=/data/sunaar-bot.sqlite --json
```

- Execute a cutover only after the API is stopped and the source DB has passed integrity checks:

```bash
npm run db:cutover -- --source=output/backups/sunaar-clean.sqlite --target=/data/sunaar-bot.sqlite --execute --confirm-api-stopped --json
```

- The cutover command copies the previous target SQLite family to `output/backups/cutovers` before replacing it, verifies the new target with `PRAGMA quick_check`, and attempts rollback if the replacement fails verification.
- For restore drills, stop the API first, verify the backup, copy the current database aside, restore the verified backup to `SQLITE_DB_PATH`, run `npm run db:migrate`, and start the API. Do not restore over a live database while the API is running.
- Do not commit SQLite files, WAL/SHM files, logs, generated answers, or generated question dumps.
- Keep only important QA summaries, bug reports, and release reports in git.
- Rotate tokens immediately if they are pasted into chat, logs, screenshots, or bug reports.

## Release Blockers

These are external or deployment blockers, not current dry-run code blockers:

- Real WhatsApp Cloud API token and phone number ID.
- Real Meta app secret, verify token, page token, and permissions.
- Public HTTPS webhook URL.
- Live inbound and outbound tests for WhatsApp, Facebook DM, and Instagram DM.
- Final decision on SQLite deployment volume/backups, or a future Postgres implementation.
- Docker/compose alignment: compose now starts the API with SQLite-backed durable volumes.
