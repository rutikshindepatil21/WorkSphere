# Incident Exercises

## Cross-tenant task update

1. Obtain a valid token for organization A.
2. Attempt to update a task ID owned by organization B.
3. Verify the API returns HTTP 404 or 403 and creates no update/activity event.
4. Inspect logs using the request ID and verify secrets are absent.

## Concurrent task update

1. Load task version 1.
2. Send two updates with `expectedVersion: 1`.
3. The first succeeds and increments the version.
4. The second returns HTTP 409.
5. Verify exactly one activity event and notification key.

## Provider outage

1. Disable AI credentials or stop FastAPI.
2. Verify `/api/v1/ai/answer` returns a safe 503 or deterministic fallback.
3. Verify project and task endpoints remain available.

## Redis outage

Core project APIs should continue. Queue submissions must be recorded or rejected safely; no job is retried without an idempotency key.

## Stale task update

Inspect the version conflict, reload the resource, merge the intended fields, and retry with the latest version.
