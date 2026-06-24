# Sunaar Bot

Sunaar Bot is a production-oriented RAG chatbot scaffold for Sunaar The Jeweller. It includes document ingestion, local vector retrieval, role-aware public/internal chat APIs, lead capture, safe analytics templates, audit logs, and React UI surfaces.

## Quick Start

1. Copy `.env.example` to `.env` and fill `JWT_SECRET` plus optional AI provider settings.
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

If `AI_API_KEY` is not set, the app uses deterministic local embeddings and a development answer adapter. Add a real provider key before production use.

Local metadata is stored in `data/sunaar-bot.sqlite`. Local vector records are stored in `data/chroma`.

## Default Admin

The seed script creates `admin@sunaar.local` with password `ChangeMe123!`. Change it before using real data.

## Project Layout

- `apps/api`: Express + TypeScript API, RAG, ingestion, analytics, auth, migrations.
- `apps/web`: React chatbot widget and internal admin shell.
- `docs`: Architecture, ingestion, security, vector, deployment, API, admin guides.
- `docs/JEWELLERY_DATA_CHECKLIST.md`: Columns and files needed for sales, stock, kitty, and customer analytics.
