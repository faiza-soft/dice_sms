FROM node:20-alpine AS builder

# Alpine ships no OpenSSL CLI by default — Prisma's engine-detection script
# needs it to pick the right libquery_engine-linux-musl-openssl-3.0.x.so.node
# binary. Without this it silently falls back to an openssl-1.1.x build,
# which then fails at runtime with "Error loading shared library libssl.so.1.1".
RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/backend/package.json ./apps/backend/package.json

RUN npm install --workspace=@odosms/backend --include-workspace-root

COPY apps/backend ./apps/backend

WORKDIR /app/apps/backend

RUN npx prisma generate
RUN npm run build


FROM node:20-alpine AS runner

RUN apk add --no-cache openssl

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json* ./
COPY apps/backend/package.json ./apps/backend/package.json

RUN npm install --workspace=@odosms/backend --include-workspace-root --omit=dev

COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
# Includes prisma/tsconfig.seed.json — the standalone config `prisma db seed`
# (via ts-node, see package.json's "prisma.seed") needs to compile seed.ts;
# it's separate from the main tsconfig.json used by `nest build` above.
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

WORKDIR /app/apps/backend

# Drop root — everything below only reads the (root-owned, world-readable)
# install and generated client; the app logs to stdout and uploads go
# through in-memory multer, so nothing needs write access to the image.
USER node

EXPOSE 3000

# GET /health is served by AppController. node's global fetch keeps this
# dependency-free (no curl/wget in the alpine image).
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Applies pending migrations before the app starts — safe to run on every
# boot since `migrate deploy` is a no-op when the schema is already current.
# Seed is upsert-based (fixed IDs for singleton/reference rows — see
# prisma/seed.ts), so it's equally safe to run on every boot. Never let it
# block startup though: if it fails (e.g. a transient DB hiccup), log it and
# boot anyway — it'll just retry on the next restart/deploy.
CMD ["sh", "-c", "npx prisma migrate deploy && (npx prisma db seed || echo 'Seed step failed — continuing boot without blocking the app.') && node dist/src/main"]
