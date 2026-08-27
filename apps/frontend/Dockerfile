FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/frontend/package.json ./apps/frontend/package.json

RUN npm install --workspace=@odosms/frontend --include-workspace-root

COPY apps/frontend ./apps/frontend

WORKDIR /app/apps/frontend

# Next.js inlines NEXT_PUBLIC_* vars into the client bundle at build time —
# they must be supplied as build args, not just runtime env vars.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN npm run build


FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# The standalone output re-creates the monorepo path structure it was
# traced from (outputFileTracingRoot in next.config.ts) — apps/frontend
# nesting below is intentional, not a mistake.
COPY --from=builder /app/apps/frontend/.next/standalone ./
COPY --from=builder /app/apps/frontend/.next/static ./apps/frontend/.next/static
COPY --from=builder /app/apps/frontend/public ./apps/frontend/public

EXPOSE 3001
ENV PORT=3001
ENV HOSTNAME=0.0.0.0

CMD ["node", "apps/frontend/server.js"]
