# Deployment Guide

## Local

Use Node 24 or newer. Install dependencies, run SQLite migrations, seed admin, then start API and web app. Docker is not required for the default local setup.

## Production

The current app runtime is SQLite-only. For production, mount durable storage for the SQLite database, document uploads, Website Admin media, and vector JSON store. Set strong secrets, configure CORS with the real website origin, and keep WhatsApp/Meta send modes in `dry_run` until live webhook tests pass. PostgreSQL/pgvector is a future migration path, not a supported deployment target in this build.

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

## Hostinger VPS Release Layout

Use one release directory plus an atomic `current` symlink:

```text
/opt/sunaar/releases/<git-sha>/
/opt/sunaar/current -> /opt/sunaar/releases/<git-sha>/
/var/backups/sunaar/
```

1. Copy `deploy/production.env.template` to `.env` on the VPS and replace every `CHANGE_ME` value.
2. Build the web and API from the exact release commit.
3. Start the API with Docker Compose; port `4000` remains loopback-only.
4. Copy `apps/web/deploy/nginx-spa-routes.conf` to `/etc/nginx/snippets/sunaar-spa-routes.conf`.
5. Install `apps/web/deploy/sunaarbystj.conf.example` as the site configuration, then run `nginx -t` before reload.
6. Run migrations, seed the owner only for a fresh database, rebuild vectors, and execute production preflight.
7. Switch the `current` symlink only after `/health/live`, `/health/ready`, the homepage, `/internal`, and a public chat request pass.

```bash
npm ci
npm run build --workspaces
docker compose up -d --build api
docker compose exec api npm run db:migrate:prod --workspace apps-api
# Fresh database only:
docker compose exec api npm run db:seed:prod --workspace apps-api
docker compose exec api npm run vectors:rebuild:prod --workspace apps-api
docker compose exec api npm run preflight:production:prod --workspace apps-api -- --target=live
curl --fail http://127.0.0.1:4000/health/live
curl --fail http://127.0.0.1:4000/health/ready
```

Before migration or publish operations, back up `/data/sunaar-bot.sqlite`, `/data/site-media`, `/data/uploads`, and `/data/chroma`. Rollback means restoring the previous `current` symlink and, when a data migration changed state, restoring its matching backup as one unit.

## Required Environment

See `.env.example` and `deploy/production.env.template`. `JWT_SECRET` and a unique `SEED_ADMIN_PASSWORD` are mandatory before admin bootstrap. No default admin password is accepted. `AI_API_KEY` is required only when the selected provider/path uses it. `SQLITE_DB_PATH`, `UPLOAD_DIR`, `SITE_MEDIA_DIR`, and `CHROMA_PATH` must be absolute durable paths in live production.
