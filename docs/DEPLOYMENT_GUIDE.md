# Deployment Guide

## Local

Install dependencies, run SQLite migrations, seed admin, then start API and web app. Docker is not required for the default local setup.

## Production

For production, use managed PostgreSQL/pgvector or a managed vector database once data volume and uptime requirements grow. Set strong secrets, configure CORS with the real website origin, and use durable upload storage. Run ingestion workers separately once upload volume grows.

## Commands

```bash
npm install
npm run db:migrate
npm run db:seed
npm run build --workspaces
npm run dev:api
npm run dev:web
```

## Required Environment

See `.env.example`. `JWT_SECRET` is mandatory for real deployments. `AI_API_KEY` is required for production-quality model answers and embeddings.
