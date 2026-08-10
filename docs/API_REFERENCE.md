# API Reference

## Public

`POST /api/public/chat`

Body:
```json
{ "message": "What offers are available?", "sessionId": "optional" }
```

Returns public-safe answer, suggested questions, lead capture flag, WhatsApp handoff status, and citations.

`POST /api/public/leads`

Creates a lead with name, phone, city, interest category, budget range, visit date, showroom, message, source page, and consent flag.

`GET /api/public/bot-settings`

Returns public bot display settings and WhatsApp handoff URL.

## Internal

Internal routes require `Authorization: Bearer <token>`.

- `POST /api/internal/chat`
- `GET /api/internal/chat-sessions`
- `GET /api/internal/chat-sessions/:id`
- `POST /api/internal/documents/upload`
- `GET /api/internal/documents`
- `PATCH /api/internal/documents/:id`
- `DELETE /api/internal/documents/:id`
- `POST /api/internal/documents/:id/reprocess`
- `GET /api/internal/analytics/summary`
- `POST /api/internal/analytics/query`
- `GET /api/internal/leads`
- `GET /api/internal/audit-logs`
- `POST /api/internal/feedback`

## Auth

`POST /api/auth/login`

Body:
```json
{ "email": "admin@sunaar.local", "password": "<configured-admin-password>" }
```

On success the API sets the `sunaar_session` HttpOnly cookie and returns the user profile. Browser clients send the cookie with `credentials: include`; the reusable JWT is not returned in JSON.

- `GET /api/auth/session`: returns the current authenticated user.
- `POST /api/auth/logout`: clears the session cookie.
- Trusted non-browser automation may still send `Authorization: Bearer <token>`.
