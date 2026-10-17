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
ARG NEXT_PUBLIC_TAWKTO_PROPERTY_ID
ENV NEXT_PUBLIC_TAWKTO_PROPERTY_ID=$NEXT_PUBLIC_TAWKTO_PROPERTY_ID
ARG NEXT_PUBLIC_TAWKTO_WIDGET_ID
ENV NEXT_PUBLIC_TAWKTO_WIDGET_ID=$NEXT_PUBLIC_TAWKTO_WIDGET_ID

RUN npm run build


FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# The standalone output re-creates the monorepo path structure it was
# traced from (outputFileTracingRoot in next.config.ts) — apps/frontend
# nesting below is intentional, not a mistake.
# --chown so the standalone server owns its own tree (it may write a small
# .next/cache at runtime) instead of running everything as root.
COPY --from=builder --chown=node:node /app/apps/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/frontend/.next/static ./apps/frontend/.next/static
COPY --from=builder --chown=node:node /app/apps/frontend/public ./apps/frontend/public

USER node

EXPOSE 3001
ENV PORT=3001
ENV HOSTNAME=0.0.0.0

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:3001/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/frontend/server.js"]
