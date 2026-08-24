# 16 — QA & Bug Management Documentation

## 16.1 QA Approach Used to Date

No formal bug-tracking tool (Jira, Linear, GitHub Issues, etc.) has been set up for this project yet — all QA to date has been conducted as live verification against a running Docker Compose stack during development, with fixes made directly rather than logged and triaged separately. **Clarification Required (C-24)**: confirm which bug-tracking tool (if any) should be adopted before a wider team or external testers are involved; until then, this document records what QA process was actually followed rather than presuming a tool that does not exist.

## 16.2 Bug Log (Found & Fixed During MVP Build — Historical Record)

These were found through real Docker Compose execution (not code review alone) while verifying the end-to-end signup → login → rent → poll → charge flow and the legacy API, then fixed immediately in the same session:

| # | Bug | Root cause | Fix |
|---|---|---|---|
| 1 | npm `ERESOLVE` errors on install | Several `@nestjs/*` packages predated Nest 11 peer-dependency support | Bumped to Nest-11-compatible versions (`@nestjs/bullmq@^11.0.5`, `@nestjs/config@^4.0.4`, `@nestjs/jwt@^11.0.2`, `@nestjs/passport@^11.0.5`, `@nestjs/swagger@^11.4.7`, `@nestjs/throttler@^6.5.0`) |
| 2 | Prisma schema validation failure | `/** ... */` block comment used before a model — invalid Prisma syntax | Changed to `///` doc-comment syntax |
| 3 | ~15 TypeScript TS1272 errors | `isolatedModules` + `emitDecoratorMetadata` require `import type` for types used only in decorated signatures | Converted affected imports to `import type` across ~10 files |
| 4 | Prisma JSON field type errors | `AdminAuditService.log`'s `meta` param and DTO instances weren't directly assignable to Prisma's `InputJsonValue` type | Cast with `as Prisma.InputJsonValue`; spread DTOs into plain objects before passing as `meta` |
| 5 | amqplib type mismatch | `amqp.connect()` resolves `ChannelModel`, not the declared `Connection` type | Corrected the declared type in `events.service.ts` and `pushConsumer.ts` |
| 6 | Prisma runtime crash on Alpine (`libssl.so.1.1` missing) | Alpine has no `openssl` CLI by default, so Prisma's engine-detection picked the wrong binary target | Added `RUN apk add --no-cache openssl` to `Dockerfile.dev` before `prisma generate` |
| 7 | Redis port conflict on host `6379` | An unrelated project's Redis container already held that host port | Remapped to `6380:6379` in `docker-compose.yml` (internal Docker-network address unaffected) |
| 8 | `mobile-bff` push consumer permanently failed to connect to RabbitMQ | No retry existed on the *initial* connect failure — only on a later disconnect — and RabbitMQ wasn't guaranteed ready first | Added retry-with-backoff on initial connect; changed `depends_on` to `condition: service_healthy` for `rabbitmq` |

All eight were structural/build/runtime issues, not business-logic defects — no incorrect balance calculation, no incorrect rental-state transition, and no security bypass was found among them.

## 16.3 Bug Severity Classification (proposed convention, not yet formally adopted)

| Severity | Definition | Example from this project's context |
|---|---|---|
| Critical | Data loss, security bypass, or incorrect money movement | A transfer that double-credits, or a webhook forgeable without a valid signature |
| High | A core flow (signup, login, rent, deposit) fails entirely | `getNumber` throwing an unhandled 500 |
| Medium | A non-core flow fails, or a core flow fails only on an edge case | Admin service-edit form rejecting a valid input |
| Low | Cosmetic, or a stub/deferred feature behaving as documented (not a real defect) | A stub page rendering its placeholder text |

**Clarification Required (C-24, cont.)**: this severity table is proposed for adoption, not an already-agreed team standard — flagged as a Recommendation rather than asserted as policy.

## 16.4 Regression Prevention

The 21 unit tests in `15-testing.md` §15.2 are the current regression-prevention mechanism for the two highest-risk modules (Wallet, Rentals) — a change that breaks one of the documented business rules (e.g. allowing a transfer past `transfersEnabled: false`) will now fail a test rather than only being caught by manual re-verification.

## 16.5 Recommendations (do not alter current implementation)

- **Recommendation**: adopt a lightweight issue tracker (even a `docs/BUGS.md` running log, if a full tool is out of scope) once QA moves beyond a single developer verifying their own work, so defects are visible and don't rely on being remembered.
- **Recommendation**: formalize §16.3's severity table as an actual team convention once more than one person is triaging bugs.
