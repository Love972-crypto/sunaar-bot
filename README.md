# Sunaar Bot

Sunaar Bot is a production-oriented RAG chatbot scaffold for Sunaar The Jeweller. It includes document ingestion, local vector retrieval, role-aware public/internal chat APIs, lead capture, safe analytics templates, audit logs, and React UI surfaces.

## Quick Start

1. Copy `.env.example` to `.env`, set a strong `JWT_SECRET` and `SEED_ADMIN_PASSWORD`, then review the provider settings.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run migrations and seed an admin user:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Start the API and web app in separate terminals:
   ```bash
   npm run dev:api
   npm run dev:web
   ```

The API runs on `http://localhost:4000`. The web app runs on `http://localhost:5173`.

The default configuration uses local `Xenova/bge-m3` transformer embeddings and deterministic, verified public-answer templates. LLM answer mode is optional and requires a configured provider plus a successful production canary.

Local metadata is stored in `data/sunaar-bot.sqlite`. Local vector records are stored in `data/chroma`.

The optional [observe-only learning engine](docs/LEARNING_ENGINE_GUIDE.md) uses accepted QA evidence to train a shadow intent classifier and discover REVIEW clusters. It cannot change live answers or promote customer chat into the knowledge base.

## Admin Bootstrap

Set `SEED_ADMIN_PASSWORD` to a unique value of at least 12 characters before running the seed command. `SEED_ADMIN_EMAIL` defaults to `admin@sunaar.local`; no built-in password is accepted. The web admin uses an HttpOnly session cookie, while Bearer JWT support remains available for trusted automation clients.

## Project Layout

- `apps/api`: Express + TypeScript API, RAG, ingestion, analytics, auth, migrations.
- `apps/web`: React chatbot widget and internal admin shell.
- `docs`: Architecture, ingestion, security, vector, deployment, API, admin guides.
- `docs/JEWELLERY_DATA_CHECKLIST.md`: Columns and files needed for sales, stock, kitty, and customer analytics.
