# Sunaar Bot Architecture

## Purpose

Sunaar Bot is a company intelligence system for Sunaar The Jeweller. It serves two modes:

- Public mode for customers, store FAQs, offer guidance, appointments, leads, complaints, and WhatsApp handoff.
- Internal mode for authenticated staff and management, with role-aware RAG, document search, SOP support, and read-only analytics.

## System Components

1. React web app
   - Public floating chatbot widget.
   - Internal login, chat, document admin, leads, analytics, and audit views.

2. Express API
   - Public routes under `/api/public`.
   - Internal routes under `/api/internal`.
   - JWT authentication and role-aware authorization.

3. SQLite + local vector collection
   - SQLite stores business metadata, users, leads, chat history, ingestion jobs, audit logs, and chunk provenance.
   - `data/chroma/<collection>.json` stores local persistent vector records for development without Docker.
   - Metadata filtering prevents public mode from retrieving internal data.

4. Ingestion pipeline
   - Validates file type and size.
   - Extracts text from PDF, DOCX, CSV, Excel, JSON, TXT, Markdown.
   - Normalizes and chunks content.
   - Generates embeddings.
   - Stores document metadata and chunk-level provenance.

5. RAG service
   - Embeds the user query.
   - Applies access-level filters for public/internal role.
   - Runs vector search with keyword fallback.
   - Builds a compact prompt with citations.
   - Refuses company-specific answers when verified context is missing.

6. Analytics service
   - Allows only named read-only templates.
   - Uses parameterized SQL, row limits, and timeouts.
   - Logs every analytics query.

## Trust Boundaries

Public requests are unauthenticated but rate-limited and can only retrieve `public` documents. Internal requests require JWT authentication and are filtered by role. Owner/admin documents are not visible to lower roles. Write actions are limited to leads, feedback, ingestion metadata, and document activation controls.

## Access Levels

- `public`: customer-facing content only.
- `staff`: general staff SOPs and training.
- `manager`: showroom and operational reports.
- `owner`: owner-only reports, sensitive summaries.
- `admin_only`: system settings and administrative data.

## Data Flow

1. Admin uploads a file with category, business area, and access level.
2. API creates an ingestion job and document record.
3. Worker extracts text, chunks it, embeds chunks, and stores metadata.
4. User asks a question.
5. RAG retrieves only permitted chunks.
6. Answer is generated or safely refused.
7. Chat messages, citations, confidence, and feedback are stored.

## Current Implementation Scope

This scaffold is designed for production hardening but runs locally with SQLite, local vector storage, and a synchronous ingestion worker for simplicity. The service interfaces are isolated so a queue, managed object storage, PostgreSQL/pgvector, Chroma Cloud, or Qdrant can be added later without rewriting API routes.
