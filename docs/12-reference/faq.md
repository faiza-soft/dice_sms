# FAQ

## Technical

**Why are there two different API base URLs on the frontend (`NEXT_PUBLIC_API_URL` and `CORE_API_URL`)?**
`NEXT_PUBLIC_API_URL` is what the *browser* uses directly (must be a publicly reachable address); `CORE_API_URL` is used *server-side only* by Next.js Route Handlers and Server Components (can be an internal Docker-network hostname). Mixing them up is a common deployment misconfiguration — see [`../11-maintenance/troubleshooting.md`](../11-maintenance/troubleshooting.md).

**Why does the legacy API return plain text instead of JSON?**
Because it's deliberately compatible with the existing sms-activate/DaisySMS API convention, so scripts already written against that convention work here unmodified — see [`../05-api/endpoints.md#legacy-api`](../05-api/endpoints.md).

**Why is the frontend one app instead of three (public / client / admin)?**
An earlier version of this repo did split them into three separate Next.js apps; the team decided against it for a small-team 2-week MVP timeline — one build, one deploy, shared components, with route groups providing the internal separation instead. Full rationale is in the existing `docs/ARCHITECTURE_DECISIONS.md` at the repository root (ADR-002).

**Is transferring balance between users actually usable?**
No — see [`../11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md). It's fully built and tested but the flag that enables it (`transfersEnabled`) can't currently be turned on by anyone.

**Why does 2FA generate a QR code without an image ever hitting the network?**
The backend returns an `otpauthUrl` string; the `qrcode` npm package renders it into a QR image entirely in the browser — the TOTP secret is never sent anywhere except that one API response.

## Business

**Is DiceSMS profitable per-rental by design?**
Revenue is the margin between wholesale provider cost and retail price, set per-service by an admin — see [`../01-overview/business-requirements.md`](../01-overview/business-requirements.md). No target margin percentage is defined in the codebase itself; that's a business decision made through the admin console's pricing, not something enforced in code.

**What happens if a provider goes down?**
`ProviderRouterService` is architected to fail over to the next active, priority-ordered provider automatically. In practice, only one provider is typically configured active at a time in the current deployment — see [`../11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md) for what that means operationally.

**Can users pay by card?**
Not yet — deposits are crypto-only (USDT TRC-20, Bitcoin) today. Card/PayPal are shown in the product as "Coming Soon."

## Documentation

**Why does this document set sometimes say a feature "is not implemented" when older project docs said otherwise?**
Several of the project's earlier planning documents (`docs/srs/*`, `docs/MASTER_PLAN.md`) predate a large amount of work that has since shipped — they describe referrals, 2FA, the blog CMS, and automated tests as unbuilt when they now exist. This document set (`docs/01-overview/` through `docs/12-reference/`) was written by inspecting the current code directly, specifically to correct that drift. If you find a further inconsistency, trust the code (and file an issue/update this doc), not the older planning files.

**Where do I find the original architecture decision records (ADRs)?**
`docs/ARCHITECTURE_DECISIONS.md` at the repository root — this document set doesn't duplicate them, only references them where relevant (see [`system-architecture.md`](../03-architecture/system-architecture.md) and this FAQ).
