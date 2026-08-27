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
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

WORKDIR /app/apps/backend

EXPOSE 3000

# Applies pending migrations before the app starts — safe to run on every
# boot since `migrate deploy` is a no-op when the schema is already current.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main"]
