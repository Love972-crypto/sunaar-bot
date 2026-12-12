# Sunaar Bot

The customer chatbot, public website and staff dashboard for **Sunaar The Jeweller**. A TypeScript monorepo: an **Express API** with a safety-first answer "brain" (fixed verified templates, a customer knowledge base and local RAG search) and a **React website** with a floating chat widget, an internal staff app and a small website CMS. It runs without any paid AI service by default.

![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/API-Express%204-000000?logo=express&logoColor=white)
![React](https://img.shields.io/badge/Web-React%2018%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/DB-SQLite%20%28node%3Asqlite%29-003B57?logo=sqlite&logoColor=white)
![Transformers.js](https://img.shields.io/badge/Embeddings-BGE--M3%20via%20Transformers.js-FFD21E?logo=huggingface&logoColor=black)
![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)
![Docker](https://img.shields.io/badge/deploy-Docker%20Compose-2496ED?logo=docker&logoColor=white)

---

## What problem it solves

A jewellery business gets the same customer questions all day, on the website and on WhatsApp / Instagram / Facebook: *today's gold rate, how much will a 10 g 22K chain cost, making charges, old gold exchange, hallmark / HUID, savings schemes, which showroom is nearest, can someone call me back.* Wrong answers about price or policy are costly, so a free-form AI chatbot is risky.

Sunaar Bot answers these questions **only from verified business facts**, in the customer's language (English, Hinglish and many Indian languages), and hands off to a human (call / WhatsApp / callback form) whenever it is not sure. Behind it, staff get a login-protected dashboard to manage documents, gold rates, leads, business data and the public website content.

**Who uses it**

| User | What they do |
| --- | --- |
| Customers | Browse the public website and chat with the floating assistant; leave a callback request. |
| Staff / managers | Log in at `/internal` to ask internal questions, upload documents, see leads, run read-only analytics, review chat history. |
| Owner / admin | Publish verified gold rates, edit website pages, media, collections, stores and business facts, publish or roll back website versions. |

---

## Features

| Feature | What it does |
| --- | --- |
| Public chat API | `POST /api/public/chat` returns a public-safe answer, suggested questions, citations, a lead-capture flag and WhatsApp hand-off info. Sessions are protected with a signed session token. |
| Template "brain" first | `publicTemplateBrain.ts` + `publicIntentService.ts` detect intent and entities (karat, grams, city, branch, etc.) and answer common journeys with fixed, owner-approved wording: showrooms, timings, gold rate, rough price estimates, making charges, GST bill, payment modes, old gold exchange, return / exchange policy, hallmark / HUID, diamond certificates, custom design, savings schemes, loyalty, collections, repairs, app / OTP help, jobs, and "not sold" items. |
| Customer knowledge base | `data/sunaar_kb.jsonl` + `data/guardrails.json`: exact match first, then hybrid dense + sparse search over the KB (`customerKbService.ts`). |
| Local RAG fallback | When templates and KB do not answer, `ragService.ts` searches verified document chunks (topic + keyword + vector), applies a confidence guard, and either answers with citations or safely says it does not know. |
| Gold rate and price estimates | Owner-published 24K / 22K / 18K rates are the primary source (`/api/internal/gold-rates`, owner rank). 18K / 14K rough estimates are derived; 24K returns a "please confirm in store" message. Rates have sanity checks and go stale instead of showing a wrong number. An optional website-rate fallback exists for development. |
| Multilingual answers | `languageService.ts` detects English, Hinglish (Roman Hindi), Devanagari and many Indian scripts; `nativeAnswer*` files hold native-language answer copy; answers are localised before sending. |
| Safety guardrails | Refuses prompt-injection, private / internal data probes (staff codes, margins, sales, customer data), OTP / passcode sharing, and off-topic abuse. Public mode can only ever retrieve `public` documents. |
| Lead capture | Callback form (`POST /api/public/leads`, consent required) and safe auto-capture in chat when a callback / escalation request includes a clear name and phone. Leads show in the staff dashboard. |
| WhatsApp, Facebook, Instagram | Webhooks at `/api/whatsapp/webhook` and `/api/meta/webhook` verify the Meta signature (HMAC-SHA256), de-duplicate events, run the same chat brain and send replies through a delivery outbox with retries. Send modes: `dry_run` (default), `cloud`, `disabled`. |
| Staff dashboard (`/internal`) | Cookie-based login, internal role-aware chat, document ingestion, leads, analytics, business data upload, chat history, background activity, verified gold rates, learning review, and the Website Admin. |
| Role-based access | 9 user roles mapped to access ranks; documents have access levels `public`, `staff`, `manager`, `owner`, `admin_only`; each user only retrieves levels at or below their rank. |
| Document ingestion | Upload PDF, DOCX, CSV, XLSX / XLS, JSON, TXT or Markdown; text is extracted, chunked, embedded and stored with provenance. Interrupted ingestions and vector syncs are recovered on startup. |
| Business data + analytics | Upload sales, stock, kitty (savings scheme) and customer sheets into typed tables. Analytics runs only **named, parameterised, read-only SQL templates** (for example leads by city, sales by showroom) with row limits, and every query is logged. |
| Website + CMS | The React app is the full public website (home, collections, stores, savings schemes, guides, blog, testimonials, legal pages) with SEO metadata pre-rendered at build time. Website Admin edits pages, media (resized to WebP with `sharp`), collections, stores and business facts, with preview, validation, publish and rollback. |
| Audit log | Logins, uploads, document changes, analytics queries and admin actions are written to `audit_logs`. |
| Shadow learning engine (optional, off by default) | Trains a small intent classifier from accepted QA evidence and runs it **in the background only** to spot disagreements and new topic clusters. It can never change live answers. See `docs/LEARNING_ENGINE_GUIDE.md`. |
| Production hardening | Helmet headers, strict CORS, separate rate limits, request / header / keep-alive timeouts, graceful shutdown, health endpoints, startup migrations, SQLite backup / verify / integrity / cutover scripts, production preflight and release audits. |

---

## How it works

```mermaid
flowchart LR
    U["Customer<br/>website widget"] --> API["Express API<br/>/api/public/chat"]
    WA["WhatsApp / Facebook /<br/>Instagram webhooks"] --> ING["Verify signature<br/>de-duplicate event"]
    ING --> API
    API --> LEAD{"Callback request<br/>with name and phone?"}
    LEAD -- "Yes" --> L["Save lead<br/>return reference"]
    LEAD -- "No" --> TB{"Template brain<br/>matched intent?"}
    TB -- "Yes" --> OUT["Localise answer<br/>apply published facts"]
    TB -- "No" --> KB{"Customer KB<br/>exact or hybrid match?"}
    KB -- "Yes" --> OUT
    KB -- "No" --> RAG["RAG over public chunks<br/>topic, keyword, vector"]
    RAG --> OUT
    OUT --> DB["SQLite<br/>chat log, route, language"]
    OUT --> R["Reply to widget<br/>or channel outbox"]
    ADM["Staff app /internal"] --> INT["Internal API<br/>JWT cookie + role rank"]
    INT --> DOCS["Docs, leads, analytics,<br/>gold rates, website CMS"]
```

Step by step for one public message (`apps/api/src/services/chatService.ts`):

1. **Receive.** The widget (or a channel webhook) sends the message. Webhooks are checked against the Meta app secret and stored as channel events so retries are not answered twice.
2. **Session and context.** A chat session is found or created. Short follow-ups such as *"and in Delhi?"* are rewritten using recent messages so the brain sees a complete question.
3. **Lead check.** If the conversation is a callback / complaint / escalation and the message has a clear name and phone, a lead is saved and the customer gets a reference. If something is missing, the bot asks for it and never claims it saved details it did not save.
4. **Template brain.** Language and entities are extracted and the intent router tries a deterministic, verified template (gold rate, estimates, showrooms, policies, refusals...). Most questions end here.
5. **Customer KB.** If no template fits, the KB is searched by exact question match, then by hybrid dense (BGE-M3) + sparse scoring (`KB_HYBRID_ALPHA`, `KB_MIN_CONFIDENCE`).
6. **RAG fallback.** Still nothing? `retrievalService.ts` combines topic routing, keyword scoring and vector search over chunks the caller is allowed to see (public mode = `public` only). In the default `deterministic` mode the answer is assembled from the retrieved, cited text; with `RAG_ANSWER_MODE=llm` a configured provider (Ollama, OpenAI or Gemini) writes it. Low confidence produces a safe hand-off message.
7. **Finish.** The answer is localised to the customer's language, owner-published business facts are applied, and the message is stored with its route, intent, language and confidence. Public replies are reduced to public-safe fields.

Document ingestion (`ingestionService.ts`): upload → validate type / size → extract text → chunk → embed (BGE-M3, 1024 dimensions) → save metadata and chunks in SQLite → upsert vectors into the local JSON vector store (`data/chroma/<collection>.json`) with access level, category and version.

---

## Tech stack

| Part | Technology |
| --- | --- |
| Runtime | Node.js 24+ (uses the built-in `node:sqlite`) |
| Monorepo | npm workspaces (`apps/api`, `apps/web`) |
| API | Express 4, TypeScript, Zod validation, Helmet, CORS, express-rate-limit, Multer uploads |
| Auth | bcryptjs password hashes, JWT in an HttpOnly cookie (Bearer token also accepted for automation) |
| Database | SQLite via `node:sqlite`, SQL migrations in `apps/api/migrations` |
| Vector store | Local file-backed store (Chroma-style JSON) |
| Embeddings | `Xenova/bge-m3` with `@huggingface/transformers` (ONNX, quantised); optional Ollama / OpenAI / deterministic providers |
| Optional LLM | Ollama, OpenAI or Gemini (off by default) |
| File parsing | pdf-parse, mammoth (DOCX), SheetJS `xlsx`, csv-parse |
| Images | sharp (Website Admin media) |
| Learning engine | Softmax logistic regression, k-NN checks, `hdbscan-ts` clustering |
| Web | React 18, React Router 7, Vite, GSAP animations, lucide-react icons |
| Tests | Vitest + Supertest (API), Vitest + Testing Library + jsdom (web) |
| Deploy | Dockerfile (Node 24 Alpine), Docker Compose (API), Nginx config examples, `vercel.json` for the web build |

---

## Run it locally

### Prerequisites

- **Node.js 24 or newer** and npm.
- Free disk space for the BGE-M3 embedding model, which is downloaded on first use and cached under `data/model-cache`.
- Internet the first time (npm packages and the BGE-M3 model).

### Steps

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env          # Windows: copy .env.example .env
# Edit .env: set a long random JWT_SECRET and a unique SEED_ADMIN_PASSWORD (12+ characters)

# 3. Database and first admin
npm run db:migrate
npm run db:seed

# 4. Build the customer KB index and document vectors
npm run kb:build
npm run vectors:rebuild

# 5. Start (two terminals)
npm run dev:api               # API on http://localhost:4000  (tsx watch)
npm run dev:web               # Website on http://localhost:5173 (Vite, proxies /api to :4000)
```

Open `http://localhost:5173` for the website and chat widget, and `http://localhost:5173/internal` for the staff app (log in with the seeded admin). Health check: `http://localhost:4000/health`.

### Useful scripts (run from the repo root)

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check and build API (`tsc`) and web (`vite build` + metadata pre-render). |
| `npm test` | Run all API and web tests. |
| `npm run lint` | Type-check both workspaces. |
| `npm run db:migrate` / `db:seed` | Apply migrations / create or reset the `super_admin` user from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. |
| `npm run db:backup`, `db:backup:verify`, `db:integrity`, `db:prepare-clean`, `db:cutover` | SQLite backup, verification, integrity check and safe database swap. |
| `npm run kb:build` | Build the customer KB vector index. |
| `npm run vectors:rebuild` | Re-embed all active document chunks. |
| `npm run eval:public`, `eval:sunaar`, `eval:real-customer`, `eval:real-world` | Golden-answer and real-customer-style evaluations. |
| `npm run qa:today-100k`, `qa:million` | Large offline question sweeps. |
| `npm run audit:release`, `audit:scope`, `audit:languages`, `audit:regression-file`, `audit:live-channels` | Release-readiness and coverage audits. |
| `npm run preflight:production` | Checks a target deployment before go-live. |
| `npm run learning:audit`, `learning:auto` | Run the shadow learning engine once. |
| `npm run samples:public` | Generate sample public answers. |

---

## Configuration

Copy `.env.example` to `.env`. All variables are validated in `apps/api/src/config.ts`. Values are never committed; only names are listed here.

**Server and security**

| Variable | Meaning |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production`. |
| `PORT` | API port (default 4000). |
| `WEB_ORIGIN` | Allowed browser origin for CORS. |
| `PUBLIC_API_ORIGIN` | Public URL of the API. |
| `JWT_SECRET` | Secret for signing session tokens; known weak values are rejected in production. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin account for `db:seed` (password required, 12+ characters). |
| `PUBLIC_RATE_LIMIT_PER_MINUTE`, `PUBLIC_READ_RATE_LIMIT_PER_MINUTE`, `WEBHOOK_RATE_LIMIT_PER_MINUTE`, `INTERNAL_RATE_LIMIT_PER_MINUTE` | Per-IP request limits for each route group. |
| `TRUST_PROXY_HOPS` | Number of reverse proxies in front of the API (for correct client IPs). |
| `HTTP_REQUEST_TIMEOUT_MS`, `HTTP_HEADERS_TIMEOUT_MS`, `HTTP_KEEP_ALIVE_TIMEOUT_MS`, `SHUTDOWN_GRACE_MS` | HTTP server timeouts and graceful-shutdown window. |

**Storage**

| Variable | Meaning |
| --- | --- |
| `DATABASE_PROVIDER` | `sqlite` (the only supported runtime today). |
| `SQLITE_DB_PATH` | Path to the SQLite file. |
| `DATABASE_URL` | Reserved for a future Postgres option. |
| `VECTOR_PROVIDER`, `CHROMA_PATH`, `CHROMA_COLLECTION` | Vector store type, folder and collection file name. |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Where uploaded documents go and the size limit. |
| `SITE_MEDIA_DIR` | Where Website Admin media is stored. |

**Answers, embeddings and AI**

| Variable | Meaning |
| --- | --- |
| `RAG_ANSWER_MODE` | `deterministic` (default, no LLM) or `llm`. |
| `AI_PROVIDER`, `AI_CHAT_MODEL`, `AI_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_BASE_URL` | Optional LLM provider (`local`, `ollama`, `openai`, `gemini`) and its model / key / URL. |
| `RAG_LLM_TEMPERATURE`, `RAG_MAX_CONTEXT_CHUNKS`, `RAG_REQUIRE_USED_SOURCES`, `RAG_MIN_CONFIDENCE`, `VECTOR_TOP_K` | RAG tuning and safety thresholds. |
| `KB_MIN_CONFIDENCE`, `KB_HYBRID_ALPHA`, `KB_TOP_K` | Customer KB matching thresholds. |
| `EMBEDDING_PROVIDER`, `AI_EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` | Embedding backend (`transformers`, `deterministic`, `openai`, `ollama`), model and vector size. |
| `AI_EMBEDDING_REVISION`, `AI_EMBEDDING_ARTIFACT_DIGEST`, `AI_EMBEDDING_RUNTIME_IDENTITY` | Pin the exact model commit / file hash / runtime (required in production so vectors stay consistent). |
| `LOCAL_EMBEDDING_POOLING`, `LOCAL_EMBEDDING_DTYPE` | Pooling (`cls` / `mean`) and quantisation for local embeddings. |
| `EMBEDDING_REQUEST_TIMEOUT_MS`, `EMBEDDING_CANARY_TIMEOUT_MS`, `PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS` | Timeouts for embedding calls, health canary and preflight. |
| `GOLD_RATE_FALLBACK_MODE` | `disabled` (production default) or `official_site` (development default) for the gold-rate fallback. |

**Learning engine (optional)**

| Variable | Meaning |
| --- | --- |
| `LEARNING_SHADOW_ENABLED`, `LEARNING_SHADOW_QUEUE_MAX`, `LEARNING_MODEL_CACHE_TTL_MS` | Turn on background shadow predictions and size their queue / cache. |
| `LEARNING_PSEUDO_LABEL_MAX_PER_ROUTE`, `LEARNING_QA_MAX_PER_ROUTE` | Limits on training examples per route. |
| `LEARNING_AUTOMATION_ENABLED`, `LEARNING_AUTOMATION_RUN_ON_START`, `LEARNING_AUTOMATION_START_DELAY_MS`, `LEARNING_AUTOMATION_INTERVAL_MINUTES`, `LEARNING_AUTOMATION_TIMEOUT_MS` | Scheduled background training / audit runs. |

**Messaging channels**

| Variable | Meaning |
| --- | --- |
| `WHATSAPP_HANDOFF_URL` | Link used for "chat on WhatsApp" buttons. |
| `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_API_VERSION`, `WHATSAPP_SEND_MODE` | WhatsApp Cloud API webhook verification, signature secret, send credentials, API version and mode. |
| `META_VERIFY_TOKEN`, `META_APP_SECRET`, `META_PAGE_ACCESS_TOKEN`, `META_GRAPH_API_VERSION`, `META_SEND_MODE` | Same for Facebook Messenger / Instagram. |
| `CHANNEL_SEND_TIMEOUT_MS`, `CHANNEL_SEND_MAX_ATTEMPTS`, `CHANNEL_SEND_RETRY_DELAY_MS`, `CHANNEL_EVENT_STALE_AFTER_SECONDS` | Outbound delivery timeouts and retries. |
| `LIVE_*_TEST_RECIPIENT`, `LIVE_*_INBOUND_MESSAGE_ID`, `LIVE_*_WEBHOOK_SUBSCRIPTION_CONFIRMED`, `LIVE_*_RECIPIENT_CONFIRMED` | Evidence inputs for the live channel end-to-end audit only. |

**Web build and test-only**

| Variable | Meaning |
| --- | --- |
| `VITE_API_BASE` | Build-time API base URL when the website and API are on different origins (default: same-origin `/api`). |
| `VITE_API_PROXY_TARGET` | Where the Vite dev server proxies `/api` (default local API). |
| `API_BIND_HOST`, `API_PORT` | Host / port Docker Compose publishes the API on (loopback by default). |
| `SUNAAR_ENABLE_SIMULATED_CHANNELS` | `1` enables a fake channel endpoint outside production, for testing. |
| `SUNAAR_QA_OFFLINE` | Set by QA scripts to keep background learning out of test runs. |

---

## API overview

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /health`, `/health/live`, `/health/ready` | Public | Liveness, and readiness based on database, vector store, embedding canary, customer KB, gold rate and vector sync health. |
| `POST /api/public/chat` | Public | Ask the bot. |
| `POST /api/public/leads` | Public | Callback request (consent required). |
| `GET /api/public/bot-settings`, `/site-content`, `/site-context`, `/site-media/:id/:variant` | Public | Widget settings and published website content / media. |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session` | Public / user | Cookie login session. |
| `GET/POST /api/whatsapp/webhook`, `GET/POST /api/meta/webhook` | Meta | Webhook verification and signed events. |
| `/api/internal/chat`, `/chat-sessions` | Any logged-in user | Internal chat (answers limited to the user's access level) and history. |
| `/api/internal/documents...` | Manager+ | Upload, list, update, delete, reprocess documents. |
| `/api/internal/business-data...`, `/analytics...`, `/leads`, `/audit-logs`, `/learning...` | Manager+ | Business data, analytics templates, leads, audit, learning review. |
| `GET/PUT /api/internal/gold-rates` | Staff read, owner write | Verified gold rates. |
| `/api/internal/website-admin/...` | Staff read, manager+ write | Pages, media, collections, stores, business facts, publish and rollback. |

More detail: `docs/API_REFERENCE.md`.

---

## Tests

```bash
npm test                              # API + web
npm run test --workspace apps/api     # API only (Vitest, 30 s timeout)
npm run test --workspace apps/web     # Web only (Vitest + jsdom)
```

The API suite covers security and access control, chat routing, templates and localisation, KB and RAG retrieval, ingestion and vector sync, webhooks and delivery, gold-rate logic, analytics, the learning engine and its privacy redaction, health checks, packaging and release gates. The web suite covers the chat widget, internal app, site pages, SEO data, store finder and motion helpers.

---

## Deploy

- **API with Docker Compose.** `docker-compose.yml` builds the `api` target of the `Dockerfile` (Node 24 Alpine, non-root, read-only filesystem, health check on `/health/ready`). Data lives in the `sunaar_data` volume (`/data`: SQLite, vectors, uploads, site media) and models in `sunaar_model_cache`. `WEB_ORIGIN`, `PUBLIC_API_ORIGIN`, `JWT_SECRET` and `TRUST_PROXY_HOPS` must be set or Compose refuses to start. On start the container runs migrations, recovers interrupted jobs, ensures the KB index and then starts the server (`productionEntrypoint.ts`).
- **Website.** `npm run build --workspace apps/web` produces `apps/web/dist`. Serve it behind Nginx (examples in `apps/web/deploy/`) with `/api/*` proxied to the API, or deploy the web build with `vercel.json`.
- **Production template.** `deploy/production.env.template` lists every production setting with placeholders to replace.
- **Checklist.** Migrate → seed (fresh database only) → rebuild vectors → `preflight:production` → check `/health/live`, `/health/ready`, the homepage, `/internal` and a chat request. Keep channel send modes on `dry_run` until live webhook tests pass. Full guide: `docs/DEPLOYMENT_GUIDE.md` and `docs/PRODUCTION_READINESS_RUNBOOK.md`.

---

## Folder map

```text
sunaar-bot/
  apps/
    api/
      migrations/            Numbered SQL migrations (users, documents, chat, leads, business data,
                             channels, learning, website CMS tables)
      src/
        app.ts               Express app: middleware, CORS, rate limits, route mounting
        server.ts            HTTP server, timeouts, graceful shutdown, learning scheduler
        productionEntrypoint.ts  Migrate, recover jobs, ensure KB index, then start server
        config.ts            Zod-validated environment settings and production checks
        db.ts                node:sqlite connection and query helpers
        routes/              public, auth, internal, website-admin, whatsapp, meta, simulated channel routes
        security/            JWT/cookie auth, role ranks, access levels, public session tokens
        services/            Chat brain, templates, KB, RAG, retrieval, embeddings, vector store,
                             ingestion, gold rate, language, channels, analytics, CMS, learning, audits
        scripts/             CLI scripts behind the npm commands (migrate, seed, evals, audits, backups)
        tests/               Vitest suites
        utils/               Errors, paths, env loading, XLSX helpers
    web/
      src/ui/                App routes, PublicWidget (chat), InternalApp (staff), WebsiteAdmin (CMS)
      src/site/              Public website pages, stores, SEO, motion, content data
      public/                Static assets, fonts, media, sitemap, robots
      scripts/               Metadata pre-render and gallery asset curation
      deploy/                Nginx examples for SPA routes and the site
  data/                      Customer KB, guardrails, test sets, real-customer-style eval data
                             (runtime DB, vectors, model cache are created here and git-ignored)
  docs/                      Architecture, security, ingestion, vector, deployment, API, learning,
                             data onboarding packs and eval plans
  evals/                     Public golden evaluation snapshot
  deploy/                    Production env template
  training-data-factory/     Plans and JSON schemas for reviewed eval / feedback exports (no runtime code)
  tools/                     Python helper to render QA / workflow PDFs from eval output
  config.yaml                Locked customer-KB settings and validation rules
  Dockerfile, docker-compose.yml, vercel.json
  .env.example               All environment variable names with safe local defaults
```

---

## Good to know

- **Node 24 is required.** The database uses the built-in `node:sqlite` module.
- **Set secrets before seeding.** `db:seed` refuses to run without `SEED_ADMIN_PASSWORD` (12+ characters). In production a weak `JWT_SECRET` stops the server.
- **Run migrations first.** Seeding fails if the `roles` table does not exist yet.
- **First embedding call is slow.** The BGE-M3 ONNX model downloads and loads once, then is cached in `data/model-cache`.
- **Build the indexes.** Run `kb:build` and `vectors:rebuild` after changing `data/sunaar_kb.jsonl` or after changing the embedding model, revision or dtype. Vectors from a different model identity are not mixed.
- **No LLM by default.** `RAG_ANSWER_MODE=deterministic` and `AI_PROVIDER=local` mean nothing is sent to an external AI service.
- **Channels start in `dry_run`.** Nothing is sent to WhatsApp / Meta until you switch to `cloud` and provide all required credentials (production refuses to start otherwise).
- **SQLite is the only supported database** in this build. `DATABASE_URL` / `pgvector` are placeholders for a future migration.
- **Back up together.** The SQLite file, `chroma/`, `uploads/` and `site-media/` belong together; restore them as one unit.
- **Public mode can never see internal documents.** Access level filtering happens in retrieval, not only in the UI.
- **Git-ignored runtime data:** `.env`, `data/*.sqlite`, `data/chroma`, `data/model-cache`, `uploads/` and `output/`. The KB, guardrails and eval files in `data/` are tracked.
