# Project Overview

## Executive Summary

DiceSMS is a virtual phone-number rental marketplace for SMS/OTP verification. A user rents a temporary phone number tied to a specific online service (WhatsApp, Telegram, Facebook, etc.), receives the verification code sent to it, and is only charged if that code actually arrives. The platform is a **reseller** — it sources numbers wholesale from a backend SMS provider and resells access at a retail price; revenue is the margin between the two.

The codebase is a monorepo with three deployable applications sharing one PostgreSQL database: a NestJS backend, a single Next.js frontend (public site + client dashboard + admin dashboard via role-based route groups), and an Express backend-for-frontend scaffold for a future mobile app.

| | |
|---|---|
| **Project name** | DiceSMS (package name in code: `odosms`, `@odosms/backend`, `@odosms/frontend`) |
| **Version** | `0.1.0` (backend `0.0.1`, frontend `0.1.0`) — pre-1.0, active development |
| **Current stage** | MVP built and manually verified in a local Docker environment; **not yet deployed to a production domain** |
| **Repository** | monorepo, npm workspaces (`apps/*`) |

## Business Problem

Signing up for many online services requires a real phone number, which exposes users to spam, privacy loss, and account-security risk. Existing number-rental services in this market are historically unreliable — numbers going "dead" with no refund, or the service itself shutting down without notice.

## Business Solution

DiceSMS addresses this with one rule: **a rental is only charged once a verification code actually arrives.** If nothing arrives within the rental window, the rental expires automatically and the user is never charged. This removes the user's entire downside risk in a "get a number, hope it works" transaction.

## Product Vision

A phone-number rental platform reliable and transparent enough that a developer can build production automation on top of it (via the API) and an individual user can trust it for one-off account verification, without either ever worrying about being charged for a number that didn't work.

## Target Users

| User type | Description |
|---|---|
| Individual user | Rents one or a few numbers for personal account verification |
| Developer / automation user | Rents numbers programmatically in bulk via the API / API key |
| Admin / staff | Operates the platform — services, pricing, users, providers, payments, content |

## Target Market

General consumers and developers who need disposable phone numbers for SMS/OTP verification when signing up for third-party services, plus resellers who build their own tools on top of the API.

## Main Features

- Rent a number for a specific service; live status polling; auto-refund on timeout
- Wallet: crypto deposit (USDT, Bitcoin), peer-to-peer transfer, full transaction ledger
- Referral program with commission, cap, and attribution window
- Email+password and Google OAuth login, with optional 2FA (TOTP + QR)
- A full admin console (14 backend modules) covering services, users, providers, payments, and a CMS (blog, FAQ, features, static pages, announcement banner)
- A legacy, sms-activate/DaisySMS-compatible API surface for existing automation scripts
- A public marketing site with live pricing, blog, FAQ, and legal pages

## Key Benefits / Core Value Proposition

- **No code, no charge** — zero financial risk on a failed rental
- **Two API surfaces** — a modern session-based API for the dashboard, and a drop-in-compatible legacy API for scripts already written against the sms-activate/DaisySMS convention
- **Full operational control** — every user-facing action (ban, refund, price change) is mirrored to an audit log

## What This Document Set Covers

See [`README.md`](../README.md) at the root of `docs/` for the full documentation index. This section (`01-overview`) is the entry point; `02-business` through `12-reference` go progressively deeper into requirements, architecture, data, APIs, operations, and reference material.
