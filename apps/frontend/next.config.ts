import type { NextConfig } from "next";
import path from "node:path";

/**
 * Sent on every response. The NestJS backend runs `helmet`, but that only
 * covers API responses — the HTML documents the browser actually loads are
 * served by this app and had no security headers at all.
 *
 * Deliberately conservative on CSP: `frame-ancestors` / `base-uri` /
 * `form-action` are safe to lock down and close real vectors (clickjacking,
 * <base> href injection, cross-origin form posting). A `script-src` /
 * `style-src` policy is intentionally *not* set here — doing it properly for
 * a Next.js + Google Identity Services app needs per-request nonces wired
 * through the proxy/middleware, which is a separate change; a naive
 * `'unsafe-inline'` policy would be security theatre.
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // Ignored by browsers over plain HTTP (local dev), enforced once behind
  // TLS in production.
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  // Monorepo root — without this, the standalone file tracer can pick the
  // wrong workspace root and omit files the production server needs.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // krustykrab (react-select-async-paginate's own debounce dependency, used
  // by the Rent Number modal's "Select Website" search) ships ESM-only.
  // next/jest derives its own transformIgnorePatterns from this same list
  // (see jest.config.ts — a plain jest.config override can only append to
  // that array, never replace its blanket node_modules-is-ignored entry),
  // so this one line fixes both the real build and the Jest run.
  transpilePackages: ["krustykrab"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
