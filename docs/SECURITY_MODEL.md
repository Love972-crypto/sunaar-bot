# Security Model

## Principles

Sunaar Bot treats company knowledge as sensitive by default. Public users cannot retrieve internal documents. Internal users receive access based on role and document access level.

## Controls

- JWT authentication for internal APIs.
- Role-based access checks.
- Document-level access levels.
- Strict public/internal route separation.
- Upload type and size validation.
- Rate limiting.
- Parameterized analytics queries only.
- Audit logs for document, chat, analytics, and admin actions.
- No hardcoded secrets.
- Production error responses omit stack traces.

## Role Access

`super_admin` and `owner` can access owner-level content. `manager` and `showroom_manager` can access manager-level content. Staff teams can access staff-level content. Public mode only accesses public content.

## PII

Lead data contains PII and must be exported only by authorized internal users. Logs should reference record IDs rather than raw sensitive values where practical.
