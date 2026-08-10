# Sunaar Bot - Full Project Documentation

Generated: 2026-06-29  
Project root: `C:\Users\lenovo\Documents\Codex\2026-06-20\kya-hu\outputs\sunaar-bot`

## 1. Project Summary

Sunaar Bot is a local-first customer and internal assistant for Sunaar The Jeweller. It is built as an Express + React TypeScript app with:

- Public customer chatbot.
- Internal admin dashboard.
- SQLite metadata database.
- Local Chroma-style vector store.
- Local multilingual BGE-M3 embeddings.
- Deterministic template brain for common customer journeys.
- Customer KB fallback.
- RAG fallback over verified chunks.
- Lead capture and internal lead dashboard.
- Health checks, audit logs, analytics, and regression eval scripts.

The project currently runs without Docker/Postgres and without any third-party LLM/API. The bot is designed to answer only verified Sunaar information and safely hand off uncertain or live-business cases to call/WhatsApp/CRM.

## 2. Current Runtime Stack

| Layer | Current Choice |
| --- | --- |
| API | Express + TypeScript |
| Web | React + Vite |
| Package manager | npm workspaces |
| Node requirement | Node.js `>=20` |
| Metadata DB | SQLite at `data/sunaar-bot.sqlite` |
| Vector store | Chroma-style local data at `data/chroma` |
| Embeddings | Local transformers, `Xenova/bge-m3`, 1024 dimensions |
| Answer generation | Deterministic templates + KB/RAG formatting |
| LLM/API | Not used |
| Public API port | `4000` |
| Web port | `5173` |

Important environment defaults live in `.env.example` and `apps/api/src/config.ts`.

Key local config:

```env
DATABASE_PROVIDER=sqlite
SQLITE_DB_PATH=data/sunaar-bot.sqlite
VECTOR_PROVIDER=chroma
CHROMA_PATH=data/chroma
CHROMA_COLLECTION=sunaar_document_chunks
EMBEDDING_PROVIDER=transformers
AI_EMBEDDING_MODEL=Xenova/bge-m3
EMBEDDING_DIMENSIONS=1024
RAG_ANSWER_MODE=deterministic
```

## 3. Repository Layout

```text
sunaar-bot/
  apps/
    api/                 Express API, services, routes, tests, scripts
    web/                 React public widget and internal dashboard
  data/                  SQLite DB, KB files, guardrails, vector/model cache
  docs/                  Product, architecture, security, ingestion docs
  evals/                 Evaluation assets
  output/                Generated reports, eval results, PDFs, answer files
  uploads/               Uploaded document storage
  qa_report.md           Latest customer KB QA report
  package.json           Root workspace scripts
```

Important API service files:

- `apps/api/src/services/chatService.ts`: chat orchestration, background activity, contextual follow-ups, public chat auto-lead capture.
- `apps/api/src/services/publicTemplateBrain.ts`: deterministic public intent/entity brain and answer templates.
- `apps/api/src/services/customerKbService.ts`: customer KB exact/hybrid fallback.
- `apps/api/src/services/ragService.ts`: final verified RAG fallback.
- `apps/api/src/services/retrievalService.ts`: hybrid retrieval over chunks/vectors.
- `apps/api/src/services/vectorStore.ts`: vector upsert/search/health.
- `apps/api/src/services/embeddingService.ts`: local BGE-M3 embedding path and fallback functions.
- `apps/api/src/services/liveGoldRateService.ts`: Sunaar website gold-rate fetch, sanity checks, cache/LKG.
- `apps/api/src/services/ingestionService.ts`: document ingestion into SQLite + vector store.
- `apps/api/src/services/languageService.ts`: language detection and fallback policy.

Important web files:

- `apps/web/src/ui/PublicWidget.tsx`: public chatbot UI, callback form, background activity panel.
- `apps/web/src/ui/InternalApp.tsx`: internal dashboard, leads, analytics, documents, admin chat.

## 4. Local Setup

From project root:

```bat
copy .env.example .env
npm install
npm run db:migrate
REM Set SEED_ADMIN_PASSWORD in .env before seeding.
npm run db:seed
npm run kb:build
npm run vectors:rebuild
```

Start app in two terminals:

```bat
npm run dev:api
npm run dev:web
```

Open:

```text
http://localhost:5173
```

API health:

```text
http://localhost:4000/health
```

Seeded admin email defaults to:

```text
admin@sunaar.local
```

There is no built-in password. Set a unique `SEED_ADMIN_PASSWORD` of at least 12 characters before running the seed command.

## 5. Public Bot Brain Flow

Current public answer flow:

```mermaid
flowchart TD
  A["User message"] --> B["Session + chat history"]
  B --> C["Follow-up rewrite"]
  C --> D["Language + entity extraction"]
  D --> E["Exact Customer KB match"]
  E -->|match| Z["Final answer"]
  E -->|no match| F["Public Template Brain"]
  F -->|direct route| Z
  F -->|no route| G["Customer KB hybrid retrieval"]
  G -->|confident| Z
  G -->|low confidence| H["RAG fallback"]
  H --> I["Vector/keyword retrieval"]
  I --> J["Confidence guard"]
  J --> Z
  Z --> K["Save chat message + background activity"]
```

Direct template brain handles most public customer journeys first so common queries do not depend on vector retrieval.

## 6. Public Template Brain Coverage

The public template brain currently covers:

- Greetings, thanks, identity, bot capability, Sunaar overview.
- Showroom details, branch-specific phone/address, timings, directions.
- Nearest showroom by pincode/city/region.
- Out-of-network city handling.
- Live 22K gold rate.
- 22K/18K/14K rough price estimates.
- 24K / pure gold manual CTA.
- Tola conversion using business standard: `1 tola = 10g`.
- Making charges: 0% on gold jewellery.
- GST bill.
- Payment modes.
- Old gold exchange.
- GRN/SEP return/exchange policy.
- Diamond certificate, diamond pricing guardrails, diamond offer details.
- Antique/Kundan/Polki/custom design pricing.
- HUID/BIS hallmark explanation and verification.
- Kitty/Bhandhan scheme.
- Loyalty badge program.
- Product collections: Daily Bling, Bridal, Luxe Gents, etc.
- Repair/service/care queries.
- App/OTP/passcode support.
- Job/HR queries.
- Wrong-number/code messages.
- Private/internal/security probes.
- Silver/chandi/platinum/white gold not-offered guard.
- Real-customer style callback, complaint, escalation, design-photo, and support routing.

## 7. Contact & Escalation Brain

The newest contact/escalation fix splits broad callback/frustration into seven deterministic sub-intents:

| Intent | Example | Phone Route |
| --- | --- | --- |
| `manager_escalation` | `manager se baat karni hai` | CRM `8968827022` |
| `broken_promise` | `false promise mila hai` | CRM `8968827022` |
| `bad_service` | `service bahut bekaar hai` | CRM `8968827022` |
| `delay_no_response` | `koi response nahi de raha` | CRM `8968827022` |
| `human_agent` | `human se baat karwa do` | WhatsApp/call `+91 7028970289` |
| `urgent_callback` | `mujhe call karo urgent` | WhatsApp/call `+91 7028970289` |
| `generic_callback` | `callback chahiye` | WhatsApp/call `+91 7028970289` |

The bot no longer says `Main details capture kar dunga` unless details are actually saved. If a callback/escalation context exists and the customer provides name + phone, `chatService.ts` inserts a lead into the `leads` table and returns a reference id.

If name or phone is missing, the bot asks for the missing detail and does not claim capture.

## 8. Lead Capture

Lead capture has two paths:

1. Public lead form in `PublicWidget.tsx`.
2. Public chat auto-capture in `chatService.ts` for callback/escalation context only.

Lead table stores:

- `name`
- `phone`
- `city`
- `interest_category`
- `budget_range`
- `preferred_visit_date`
- `preferred_showroom`
- `message`
- `source_page`
- `consent_flag`
- `created_at`

Internal dashboard shows public callback leads in `InternalApp.tsx`.

Auto-capture safety:

- Only triggered in callback/escalation context.
- Requires clear phone and clear name.
- Does not save arbitrary phone numbers from unrelated public chat.
- On DB failure, it does not pretend capture succeeded.

## 9. Customer Knowledge Base

Customer KB files:

- `data/sunaar_kb.jsonl`
- `data/guardrails.json`
- `data/sunaar_testset.jsonl`
- `qa_report.md`

Customer KB contains source-backed customer-safe facts from Sunaar owner documents:

- Company/showrooms.
- Pricing and making rules.
- Gold purity/HUID/BIS.
- Old gold exchange.
- Exchange/return policies.
- Diamond certification.
- Custom jewellery.
- Kitty scheme.
- Loyalty program.
- Payment modes.
- Complaint handling.
- Not-sold metal scope.

Internal-only codes, staff SOPs, CRM notes, and private data are excluded from public answers.

Latest KB QA status:

```text
KB entries: 24
Eval cases: 26
Failures: 0
Status: PASS
```

## 10. Real-Customer Pattern Bank

Real customer workbook source:

```text
C:\Users\lenovo\OneDrive - anvatrix.org\Sunaar The Jeweller\Whatsapp-DM (Chat Bot)\Whatsapp-DM (Chat Bot).xlsx
```

Workbook summary:

- Sheets: `Whatsapp-DM (Chat Bot)`, `New Leads`
- Total rows analyzed: `4533`
- Sanitized generated eval cases: `1000`

Generated files:

- `data/real_customer_intent_patterns.jsonl`
- `data/real_customer_eval_set.jsonl`
- `output/real-customer-analysis-summary.json`
- `output/real-customer-eval-results.csv`
- `output/real-customer-eval-results.json`
- `output/real-customer-eval-summary.json`

Real customer categories:

- Repeated greeting.
- Callback urgency.
- Frustrated customer.
- Design/image request.
- App or technical support.
- Job/HR query.
- Wrong-number/code.
- Old gold exchange.
- Showroom/city needed.

PII policy:

- Customer names, phone numbers, CRM owner names, and raw escalation notes are not inserted into public KB.
- The Excel is used as sanitized intent/eval signal, not as raw public knowledge.

Latest real-customer eval:

```text
Total: 1000
Pass: 1000
Bug: 0
```

## 11. RAG / Vector Pipeline

The app separates structured facts and unstructured retrieval:

- SQLite stores metadata, documents, chunks, chat, leads, users, settings, audit logs.
- Local vector store stores chunk embeddings and metadata.
- BGE-M3 embeddings create multilingual 1024-dimension vectors.
- Retrieval combines vector/keyword/topic logic.
- RAG fallback is used only when direct templates and customer KB do not answer.

Ingestion flow:

```mermaid
flowchart TD
  A["Upload/source document"] --> B["Extract text"]
  B --> C["Chunk content"]
  C --> D["Save document/chunk metadata in SQLite"]
  C --> E["Generate BGE-M3 embeddings"]
  E --> F["Upsert vectors into local vector store"]
  D --> G["Searchable verified KB/RAG"]
  F --> G
```

Vector metadata includes document/chunk IDs, access level, category, source file, active status, and versioning fields.

## 12. Gold Rate and Price Logic

Locked pricing behavior:

- 22K live rate comes from Sunaar website route.
- 18K and 14K rough estimates are formula-based from the 22K live rate.
- 24K / pure gold is never calculated; it returns manual confirmation CTA.
- Tola uses Sunaar business standard: `1 tola = 10g`.
- Silver/chandi, platinum, and white gold are not offered.
- Diamond product price is not calculated by gold weight.

Gold-rate safety:

- Stores last-known-good style cache.
- Uses sanity band checks.
- Rejects impossible scrape values.
- Stale/unsafe rate avoids giving a misleading estimate.

Typical answer wording:

- For 22K/18K/14K: rough pre-GST metal value.
- Caveats: final price depends on exact weight, purity, GST, stone/design/product details.
- For 24K: manual CTA.

## 13. Showroom Knowledge

Verified customer showroom network:

| Branch | Address | Phone |
| --- | --- | --- |
| Chandigarh | Sector 22D, SCF 22, Jewellery Market | `+91 86997-77022` |
| NAC Manimajra / Panchkula side | SCO 821, Sector 13 | `+91 90565-55022` |
| New Delhi Lajpat Nagar | E 23 A Central Market, Lajpat Nagar-2 | `+91 90569-04615` |
| New Delhi Rajouri Garden | A-21, Block D, Opp. Metro Pillar 403, Vishal Enclave, New Delhi | `+91 9875929296` |
| New Delhi Pitampura | 35, Nishant Kunj, Metro Pillar 334, North EX, Pitampura, Delhi-34 | `+91 90569-05222` |

Important rules:

- Panchkula side maps to NAC Manimajra customer showroom option.
- Mohali is treated as head office/corporate context, not customer showroom unless later confirmed.
- Generic `showrooms kahan hain` can list all showrooms.
- Branch-specific query returns only that branch.
- Out-of-network city query says no showroom in that city and suggests practical options.
- Exact map distance requires Maps/geocoding integration; currently not used.

## 14. Language Handling

Current language behavior:

- English input -> English answer.
- Hinglish/Roman Hindi input -> Hinglish answer.
- Devanagari Hindi is detected and normalized; most runtime templates still use Hinglish fallback.
- Contact/escalation family has local Hindi response support.
- Future language registry includes `en`, `hi`, `hinglish`, `pa`, `gu`, `mr`, `bn`, `ta`, `te`, `kn`, `ml`, `ur`.

Current language layer files:

- `apps/api/src/services/languageService.ts`
- `apps/api/src/tests/languageService.test.ts`

## 15. Public API Endpoints

Main public routes:

- `POST /api/public/chat`
- `POST /api/public/leads`
- `GET /api/public/bot-settings`

Auth:

- `POST /api/auth/login`

Health:

- `GET /health`

Internal routes include document ingestion, internal chat, analytics, leads, vector rebuild, business data, feedback, and admin operations. These are guarded by auth/role checks.

## 16. Public Widget UI

Public UI includes:

- Sunaar brand/context panel.
- Chat widget.
- Suggested question chips.
- Request callback lead form.
- WhatsApp handoff button.
- Background activity / process flow visibility.
- Public/Internal mode toggle.

Current public widget sends chat to:

```text
POST /api/public/chat
```

Lead form sends to:

```text
POST /api/public/leads
```

## 17. Internal Dashboard

Internal dashboard includes:

- Admin login.
- Internal chat.
- Documents/knowledge management.
- Lead list.
- Analytics summary.
- Bot settings and public submissions.

The admin login uses the configured seeded account and an HttpOnly session cookie. No reusable JWT is stored in browser local storage.

## 18. Security and Guardrails

Implemented public safety:

- Prompt-injection guard.
- Abuse/out-of-scope deflection.
- Internal/private data refusal.
- Customer/staff/supplier/margin/sales/profit/private probe refusal.
- OTP/passcode/confirmation-code safety.
- Public access-level filtering.
- Internal role/access ranking.
- Rate limits configured for public/internal APIs.
- No internal showroom codes in public answers.
- No raw CRM/customer summary ingestion into public KB.

Important public refusal behavior:

- If verified data is missing, bot gives safe CTA.
- If data is private/internal, bot refuses and redirects to public help.
- If live data is needed and unavailable/stale, bot avoids stale numbers.

## 19. Evaluation and Tests

Main commands:

```bat
npm run test --workspace apps/api
npm run eval:public
npm run eval:sunaar
npm run eval:real-customer
npm run build --workspaces
```

Latest verified results:

```text
API tests: 569 passed / 569
Public golden eval: 112 passed / 112
Sunaar KB eval: PASS, failures 0
Real-customer eval: 1000 passed / 1000, bug 0
Build: PASS
```

Additional generated stress outputs exist under:

```text
output/self-stress/
```

Recent 100 real-customer-style bot answer sample:

```text
output/real-customer-style-100-bot-answers.txt
```

## 20. Important Scripts

Root scripts:

```bat
npm run dev:api
npm run dev:web
npm run build
npm run test
npm run db:migrate
npm run db:seed
npm run vectors:rebuild
npm run kb:build
npm run eval:public
npm run eval:sunaar
npm run real-customer:build
npm run eval:real-customer
npm run samples:public
```

API scripts:

```bat
npm run test --workspace apps/api
npm run build --workspace apps/api
npm run real-customer:build --workspace apps/api
npm run eval:real-customer --workspace apps/api
```

## 21. Current Business Rules Locked

Do not change unless owner explicitly says so:

- 22K live rate remains the canonical website rate.
- 18K/14K are sold and rough estimates remain active.
- 24K is manual CTA only.
- 1 tola = 10 grams.
- Silver/chandi, platinum, white gold are not offered.
- Gold jewellery has 0% making charges.
- Custom design is showroom-only, 5% making, 15-30 days.
- Antique/Kundan/Polki pricing rules remain source-backed.
- Diamond jewellery has IGI certificate.
- Old gold exchange is value toward new Sunaar purchase only, no cash payout.
- EMI is not available.
- Complaint escalation uses CRM helpline `8968827022`.
- Generic sales/callback uses `+91 7028970289`.

## 22. Known Boundaries / Future Work

Recommended next improvements:

- Production hosting with a real domain and HTTPS.
- Backup strategy for SQLite and vector data.
- Production secret rotation and recovery-owner process.
- Optional maps/geocoding integration for exact nearest showroom distance.
- Owner-confirmed policy additions if new rules change.
- More UI polish for public widget and internal dashboard.
- Live WhatsApp/Facebook/Instagram credential, permission, and provider-observed delivery proof.
- Business-approved documents for the optional internal document-RAG corpus.
- Monitoring for gold-rate scrape failures and stale cache alerts.

Current non-goals:

- No model fine-tuning.
- No public access to internal sales/customer/stock data.
- No fake live stock confirmation.

## 23. Deployment Notes

For another Windows machine:

```bat
git clone <repo-url>
cd sunaar-bot
copy .env.example .env
npm install
npm run db:migrate
REM Set SEED_ADMIN_PASSWORD in .env before seeding.
npm run db:seed
npm run kb:build
npm run vectors:rebuild
npm run dev:api
npm run dev:web
```

For production:

- Set strong `JWT_SECRET`.
- Set a unique `SEED_ADMIN_PASSWORD` and seed at least one recovery admin.
- Configure `WEB_ORIGIN`.
- Keep `.env` out of git.
- Back up `data/sunaar-bot.sqlite`.
- Back up `data/chroma` and `data/model-cache` if needed.
- Run `npm run build --workspaces`.
- Serve API and web through a process manager/reverse proxy.

## 24. Handover Checklist

Before pushing or deploying:

- [ ] `git status` reviewed.
- [ ] `.env` not committed.
- [ ] `npm run test --workspace apps/api` passes.
- [ ] `npm run eval:public` passes.
- [ ] `npm run eval:sunaar` passes.
- [ ] `npm run eval:real-customer` passes.
- [ ] `npm run build --workspaces` passes.
- [ ] Public widget smoke-tested.
- [ ] `/health` checked.
- [ ] Internal login checked.
- [ ] Lead form checked.
- [ ] Chat auto-lead capture checked.

## 25. Quick Demo Questions

Use these for a quick manual smoke:

```text
hi
manager se baat karni hai
false promise mila hai
koi response nahi de raha
mujhe call karo urgent
nearest showroom from jaipur
Panchkula side showroom details
aaj sone ka rate kya hai
10 gram 18kt chain price
24kt gold rate batao
making charges kitni hai?
purana sona exchange karwana hai
diamond certificate milega?
kitty scheme kya hai?
UPI payment accept karte ho?
EMI available hai?
silver rate kya hai?
app login issue aa raha hai
job vacancy hai kya?
facebook confirmation code aaya
```

## 26. Most Important Files for Future Engineers

- `apps/api/src/services/publicTemplateBrain.ts`
- `apps/api/src/services/chatService.ts`
- `apps/api/src/services/customerKbService.ts`
- `apps/api/src/services/liveGoldRateService.ts`
- `apps/api/src/services/languageService.ts`
- `apps/api/src/routes/publicRoutes.ts`
- `apps/web/src/ui/PublicWidget.tsx`
- `apps/web/src/ui/InternalApp.tsx`
- `data/sunaar_kb.jsonl`
- `data/real_customer_intent_patterns.jsonl`
- `data/real_customer_eval_set.jsonl`
- `qa_report.md`

## 27. Final Status

Current project status is stable for local demo and continued development:

- Public chatbot is working.
- Internal dashboard exists.
- Local SQLite + vector store are active.
- Customer KB and real-customer eval loops are in place.
- No LLM/API required.
- Latest API/eval/build checks are green.
