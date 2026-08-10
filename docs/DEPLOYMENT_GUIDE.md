# Deployment Guide

## Local

Use Node 24 or newer. Install dependencies, run SQLite migrations, seed admin, then start API and web app. Docker is not required for the default local setup.

## Production

The current app runtime is SQLite-only. For production, mount durable storage for the SQLite database, uploads, and vector JSON store. Set strong secrets, configure CORS with the real website origin, and keep WhatsApp/Meta send modes in `dry_run` until live webhook tests pass. PostgreSQL/pgvector is a future migration path, not a supported deployment target in this build.

The web build uses same-origin `/api` requests by default. Route `/api/*` from the public HTTPS origin to the API service. If the website and API use different origins, set `VITE_API_BASE=https://api.your-domain.example` while building `apps/web`; this is a build-time value, not an API runtime secret.

## Commands

```bash
npm install
npm run db:migrate
# Set SEED_ADMIN_PASSWORD in .env before this command.
npm run db:seed
npm run build --workspaces
npm run dev:api
npm run dev:web
```

The Vite development server proxies `/api/*` to `http://127.0.0.1:4000`, so local browser traffic uses the same request paths as production.

Docker compose starts the API with SQLite-backed durable volumes:

```bash
JWT_SECRET='replace-with-a-long-random-production-secret' docker compose up --build
```

Compose binds the API to `127.0.0.1` by default. Put a trusted HTTPS reverse proxy in front of it and set `TRUST_PROXY_HOPS` to the exact proxy-hop count. Do not expose port 4000 directly while trusting forwarded client IP headers.

## Required Environment

See `.env.example`. `JWT_SECRET` and a unique `SEED_ADMIN_PASSWORD` are mandatory before admin bootstrap. No default admin password is accepted. `AI_API_KEY` is required only when the selected provider/path uses it.
