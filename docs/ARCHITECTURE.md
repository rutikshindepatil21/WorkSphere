# WorkSphere Architecture

## Service boundaries

- **Next.js**: presentation, client-side state, and browser-safe API proxy behavior.
- **Express**: authoritative business API for organizations, memberships, projects, tasks, comments, activity, and audit events.
- **PostgreSQL**: system of record.
- **FastAPI**: independently deployable analytics and grounded AI processing.
- **Redis/BullMQ**: optional caching and retry-safe notification/work jobs.
- **Python processor**: streaming CSV/JSON export processing.

## Request flow

```text
Browser
  -> Next.js
  -> /api/v1/auth or /api/v1 resources
  -> Express
     -> PostgreSQL
     -> Redis/BullMQ (optional)
     -> FastAPI analytics/AI
  -> consistent JSON response
```

## Authorization

Every protected Express route requires a short-lived access token. Organization ID comes from verified JWT membership claims, never from a client organization header. Resource repositories must also check organization ownership.

## Concurrency

Projects and tasks use optimistic version numbers. A stale update receives HTTP 409 instead of silently overwriting the current record. Production PostgreSQL updates should use `WHERE id = ? AND organization_id = ? AND version = ? RETURNING *` inside a transaction.

## Idempotency

Mutating background operations use a stable idempotency key derived from organization, entity, operation, and version. Activity events and notifications use that key to prevent duplicate retries.

## Graceful degradation

AI failures return safe fallback answers or HTTP 503 without breaking project and task APIs. The core Express API does not require FastAPI, Redis, or a model provider to process ordinary operations.
