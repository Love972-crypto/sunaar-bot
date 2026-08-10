# Shadow Learning Engine

## Purpose

The learning engine learns from accepted QA evidence and carefully selected public-chat outcomes without changing customer answers, routing, business facts, or the knowledge base.

The adaptive loop is deliberately conservative:

1. The deterministic bot answers the customer.
2. The active model predicts the route in a non-blocking shadow queue.
3. Agreements and uncertain cases are recorded without raw customer text.
4. Only eligible agreements or authenticated reviewer corrections can enter a later training run.
5. A challenger becomes the single active shadow model only after the full evidence, privacy, integrity, and model-quality gates pass.

## Algorithms

- Pinned BGE-M3 embeddings for multilingual semantic representation.
- Deterministic signed feature projection before classifier training.
- Multiclass softmax logistic regression for intent prediction.
- Cosine k-nearest exemplars and class centroids for agreement and out-of-distribution checks.
- HDBSCAN on bounded REVIEW candidates for offline topic discovery.

The classifier uses separate training, calibration, and test splits. Confidence thresholds are selected on the calibration split. Acceptance metrics are calculated on the untouched test split.

## Safety Boundary

- Only schema-6-or-newer QA evidence with `accepted=true`, `BUG=0`, `REVIEW=0`, a stable source fingerprint, and a valid answers-CSV SHA-256 may supply labels.
- Accepted activation requires a complete 100,000-case QA run; smoke evidence cannot activate a model.
- Current source must match the evidence fingerprint for an accepted learning audit.
- Customer text is redacted for phone numbers, email addresses, explicit names, OTP/security codes, and customer identifiers before embedding or artifact writing.
- Remote embedding providers are blocked. The learning audit supports the pinned local transformer or deterministic test embeddings.
- A disagreement is a REVIEW candidate, not proof that the live bot is wrong.
- Automatic pseudo-labels require an eligible deterministic answer and agreement with the current route. They are capped per route and cannot create a new route label.
- Corrections require an authenticated internal reviewer and an explicit corrected route.
- Model and summary hashes are verified before loading. Exactly one accepted model can have `shadow_active` status.
- The live shadow queue is bounded, non-blocking, disabled during tests/offline QA, and safely drained during shutdown.
- `promotionAllowed` and `productionRoutingEnabled` are always `false` in schema 1.
- Model artifacts and learning tables contain hashes, vectors, route metadata, and metrics, not raw public questions.

## Database Observability

Migration `010_learning_observability.sql` links each assistant message to its user message and stores:

- route and resolved intent;
- answer source and confidence;
- customer and response languages;
- language fallback reason.

Legacy messages without stored intent are re-routed only for offline comparison and are marked `recomputed_intent`.

Migration `011_shadow_learning_loop.sql` adds:

- `learning_models`: immutable model registry and shadow activation history;
- `learning_shadow_predictions`: route comparison and retraining eligibility;
- `learning_review_decisions`: authenticated human corrections;
- `learning_automation_runs`: startup, interval, and manual run history.

## Run

Apply migrations first:

```powershell
npm run db:migrate
```

Run against a fresh accepted QA summary whose source fingerprint matches the current checkout:

```powershell
npm run learning:audit -- --summary=output/self-stress/<round>-summary.json --out-dir=output/learning-engine/runs/<run-name>
```

Activate the challenger in shadow mode only when all gates pass:

```powershell
npm run learning:audit -- --summary=output/self-stress/<round>-summary.json --out-dir=output/learning-engine/runs/<run-name> --activate-shadow
```

Useful bounded options:

```text
--max-per-label=40
--min-per-label=10
--max-observations=500
--cluster-min-size=4
```

`--allow-stale-evidence` exists only for rejected development diagnostics. A run using it cannot become accepted while source fingerprints differ.

Run one safe automation cycle:

```powershell
npm run learning:auto
```

The automation process selects the latest accepted full 100k evidence, prevents overlapping runs, forces offline QA/network settings, applies a timeout, records the outcome, and activates only an accepted challenger.

## Runtime Configuration

Shadow collection and scheduled audits are opt-in:

```dotenv
LEARNING_SHADOW_ENABLED=1
LEARNING_SHADOW_QUEUE_MAX=250
LEARNING_MODEL_CACHE_TTL_MS=30000
LEARNING_PSEUDO_LABEL_MAX_PER_ROUTE=5

LEARNING_AUTOMATION_ENABLED=1
LEARNING_AUTOMATION_RUN_ON_START=0
LEARNING_AUTOMATION_INTERVAL_MINUTES=1440
LEARNING_AUTOMATION_TIMEOUT_MS=1800000
```

Keep startup retraining disabled unless the deployment has enough startup budget. A daily interval is safer for the local server.

## Internal Review API

Authenticated rank-2-or-higher users can inspect learning status and record reviews:

```text
GET  /api/internal/learning/status
GET  /api/internal/learning/reviews?filter=pending&limit=50&offset=0
POST /api/internal/learning/reviews
```

Supported review filters are `pending`, `review`, `trusted`, `disagree`, `reviewed`, and `all`.
The queue response contains server-redacted customer text plus structured bot and ML decision signals:

- deterministic route, answer source, language selection, and answer confidence;
- shadow prediction, model confidence, nearest similarity, decision score, and out-of-distribution status;
- the safety-gate result that decides whether a signal is trusted or requires review;
- the latest authenticated review decision.

These fields are operational trace metadata. The API does not expose private chain-of-thought or raw model reasoning.

The Internal dashboard presents the same information in the **Learning Review** workspace. A reviewer can:

1. approve the deterministic bot route;
2. enter and save a corrected route;
3. reject a signal from automatic learning;
4. inspect reviewed items and current queue/model health.

An `incorrect` decision must include `correctedRoute`. Reviews apply only to public assistant messages and are audit-logged.
Customer questions and answers are redacted again on the server before they reach the dashboard.

## Artifacts

Each run writes UTF-8 artifacts under the ignored `output/learning-engine/runs` directory:

- `model.json`
- `observations.json`
- `clusters.json`
- `summary.json`
- `report.md`
- `integrity.json`

Failure also writes `failure.json` and `report.md`. A failed or rejected run exits non-zero.

## Promotion Policy

This version cannot be placed in the customer answer path. Shadow activation is not production routing. Any future routing promotion requires a separate implementation and release decision with fresh accepted 100k QA evidence, model acceptance, privacy violations `0`, manual disagreement review, security review, canary rollout, and automatic rollback.
