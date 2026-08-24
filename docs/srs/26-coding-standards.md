# 26 — Coding Standards & Development Guidelines

## 26.1 Language & Type Safety

- TypeScript across all three apps (backend, frontend, mobile-bff) — no plain JavaScript source files.
- Backend `tsconfig` uses `isolatedModules` + `emitDecoratorMetadata`; this has a concrete, non-optional consequence developers must know: any type used only as a type in a decorated method/parameter signature (a controller method, a DTO field) **must** be imported with `import type`, not a plain `import` — otherwise the build fails with TS1272. This is not a style preference, it is a compiler requirement enforced by the current config.

## 26.2 Linting & Formatting

| App | Linter | Formatter | Key rule deviations from defaults |
|---|---|---|---|
| `apps/backend` | ESLint (`@eslint/js` + `typescript-eslint` recommended-type-checked) + `eslint-plugin-prettier` | Prettier (`singleQuote: true`, `trailingComma: "all"`) | `@typescript-eslint/no-explicit-any` disabled; `no-floating-promises` and `no-unsafe-argument` set to `warn` (not `error`) |
| `apps/frontend` | ESLint (`eslint-config-next` core-web-vitals + typescript) | — (no separate Prettier config found; relies on `eslint-config-next` defaults) | none beyond Next.js's own defaults |

**Note on the backend's relaxed rules**: `no-explicit-any` being off and the two `no-floating-promises`/`no-unsafe-argument` rules being warnings rather than errors were pragmatic choices for MVP velocity — they are not a statement that `any` or unhandled promises are encouraged; a developer should still avoid them where reasonably possible. **Clarification Required (C-23)**: confirm whether these should be tightened to `error` before a wider team works on the codebase, since a `warn` is easy to ignore in CI unless CI is explicitly configured to fail on lint warnings (`18-cicd.md`).

## 26.3 Backend Architectural Conventions (mandatory, not optional)

1. **Controller → Service → Prisma** layering (`13-backend-technical.md` §13.3) — a controller must never call Prisma directly, and business logic must never live in a controller.
2. **Provider Abstraction Layer** — code must never import a concrete `ProviderAdapter` implementation (e.g. `SmsManAdapter`) outside of `ProviderRouterService` and the provider module's own registration — always depend on the `ProviderAdapter` interface / go through the router (`23-third-party-integration.md` §23.2).
3. **Money is always integer cents** — never a float — in every layer (database column, DTO, API response). This is a structural rule, not a formatting suggestion (`07-database-design.md` Design Decisions).
4. **The ledger (`Transaction` table) is append-only** — no code path may `UPDATE` or `DELETE` an existing `Transaction` row (`03-business-logic.md` BR-040).
5. **DTOs use `class-validator` decorators** for every field a client can set; the global `ValidationPipe`'s `forbidNonWhitelisted: true` means an undeclared field is a hard rejection, not a silent pass-through — new endpoints must declare their full accepted shape in the DTO, not rely on TypeScript typing alone.

## 26.4 Frontend Architectural Conventions

1. **One Next.js app, three route groups** (`(public)`, `(client)`, `(admin)`) — never create a second Next.js app for a new audience; add a new route group instead (ADR-002, `06-system-architecture.md`).
2. **Server Component fetch → Client Component interactivity** pattern (`12-frontend-technical.md` §12.3) is the standard shape for a new page; deviate only with a specific reason.
3. **The JWT never touches client-side JavaScript** — no code may read the `odosms_token` cookie from a Client Component or store a token in `localStorage`/`sessionStorage` (§12.4).

## 26.5 Commit Message Convention

[Conventional Commits](https://www.conventionalcommits.org/) — `type(scope): description`, e.g. `feat(admin-dashboard): add services CRUD table`, `fix(backend): correct balance rounding`. Full branch/scope conventions are in `27-development-workflow.md`.

## 26.6 Testing Convention

New service-layer logic touching money (`WalletService`) or the core rental flow (`RentalsService`) should follow the existing pattern in those two spec files: instantiate the service directly with manually-constructed `jest.fn()` mocks for its dependencies, rather than bootstrapping a full `@nestjs/testing` `TestingModule` — this keeps unit tests fast and focused on business-rule branches (`15-testing.md` has the full rationale and test inventory).

## 26.7 What Is Deliberately Not Standardized Yet

- No enforced code-review checklist beyond what a PR template would imply (no PR template file exists in the repo).
- No enforced minimum test-coverage percentage/threshold in CI (`18-cicd.md`).
- No shared frontend error-display component convention yet (C-22, `25-error-handling.md`).

These are flagged rather than silently assumed, per the documentation package's own ground rule against inventing unstated standards.
