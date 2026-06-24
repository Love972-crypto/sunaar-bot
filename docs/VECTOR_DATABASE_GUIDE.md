# Vector Database Guide

Sunaar Bot uses local Chroma-style persistent vector storage by default for Windows development without Docker.

## Storage

Embeddings are stored under `data/chroma/<collection>.json`. SQLite stores document and chunk metadata, including source file, category, business area, access level, page or row number, version, and active status.

## Search

The retrieval layer applies role filters before ranking. It uses cosine similarity over local embeddings and SQLite keyword fallback. Public mode is always restricted to `access_level = 'public'`.

## Indexes

The migration creates SQLite indexes for access level, active status, document ID, leads, and chat sessions. Production pgvector indexing can be added later if PostgreSQL is adopted.

## Provider Configuration

Embedding provider and model are configured with:

- `AI_PROVIDER`
- `AI_API_KEY`
- `AI_EMBEDDING_MODEL`
- `EMBEDDING_DIMENSIONS`
- `VECTOR_PROVIDER`
- `CHROMA_PATH`
- `CHROMA_COLLECTION`

If no API key is configured, the local deterministic embedding adapter is used for development and tests.
