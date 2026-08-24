# 20 — Logging & Monitoring Documentation

## 20.1 Current Logging Implementation

The backend uses NestJS's built-in `Logger` class exclusively — no third-party logging library (Winston, Pino, etc.) is installed. Log output goes to stdout/stderr only, in Nest's default human-readable console format (not structured JSON).

| File | What it logs |
|---|---|
| `main.ts` | Bootstrap line: resolved CORS origins, listening port. |
| `events/events.service.ts` | RabbitMQ connection lifecycle (connect, publish, disconnect/reconnect). |
| `rentals/processors/rental-polling.processor.ts` | Each poll cycle's outcome (code found / still waiting / rental expired). |
| `provider/provider-router.service.ts` | Active-provider selection decisions. |
| `provider/adapters/sms-man.adapter.ts` | Outbound SMS-Man API call failures. |

No request-level access logging (method, path, status, latency per HTTP request) is implemented — Nest does not log this by default and no logging middleware/interceptor has been added.

## 20.2 What Is NOT Implemented

- **Structured/JSON logging** — not implemented. All log lines are plain text, not machine-parseable without a regex.
- **Centralized log aggregation** (e.g. shipping container stdout to a log platform) — not implemented; logs currently only exist as `docker compose logs` output, lost on container removal.
- **Metrics/APM** (request rate, error rate, latency percentiles, queue depth) — not implemented. No Prometheus exporter, no `/metrics` endpoint, no APM agent (Datadog, New Relic, etc.) is wired into any service.
- **Alerting** — not implemented. No threshold-based alert (error-rate spike, queue backlog, provider balance low) exists; the admin dashboard's `GET /admin/overview` provider `healthStatus` field is the only "health" signal, and it is pull-based (an admin must look), not push-based (nothing pages anyone).
- **Distributed tracing** — not implemented; not currently justified given the modular-monolith architecture (single backend process for most request paths).

## 20.3 Health Check

`GET /health` (API-070) returns `{ status: "ok", service: "backend", time }` unconditionally once the process is up — it does **not** verify database, Redis, or RabbitMQ connectivity. A backend process that is running but has lost its database connection would still report `status: "ok"`. **Clarification Required (C-18)**: confirm whether a deeper health check (verifying dependency connectivity) is required before production, since the current endpoint only proves the HTTP server itself is responsive.

## 20.4 Audit Trail (distinct from operational logging)

Business-level audit logging **is** implemented and is durable (unlike console logs): every admin state-changing action writes an `AdminAuditLog` database row (§14.15, BR-050/BR-051). This is a permanent, queryable record — distinct from the ephemeral console logging described above, and not affected by the gaps in §20.2.

## 20.5 Recommendations (do not alter current implementation)

- **Recommendation**: before production deployment, ship container stdout to a log aggregation service (even a minimal one) — without it, any incident investigation is limited to whatever log lines still exist in a running container's buffer.
- **Recommendation**: add a deep health check variant (e.g. `GET /health/ready` checking DB/Redis/RabbitMQ) for use by an orchestrator's readiness probe, keeping the existing `GET /health` as a lightweight liveness check.
- **Recommendation**: add basic request logging (method, path, status, duration) via a Nest interceptor — currently the only way to know a request even happened is if it triggered one of the specific log lines in §20.1.
- **Recommendation**: define alert thresholds once real traffic exists (e.g. provider balance below N, webhook signature-failure rate above N/hour) — deferred here as no target values are approved (mirrors C-14 in `22-performance-scalability.md`).
