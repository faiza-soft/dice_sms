FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/mobile-bff/package.json ./apps/mobile-bff/package.json

RUN npm install --workspace=@odosms/mobile-bff --include-workspace-root

COPY apps/mobile-bff ./apps/mobile-bff

WORKDIR /app/apps/mobile-bff

RUN npm run build


FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json* ./
COPY apps/mobile-bff/package.json ./apps/mobile-bff/package.json

RUN npm install --workspace=@odosms/mobile-bff --include-workspace-root --omit=dev

COPY --from=builder /app/apps/mobile-bff/dist ./apps/mobile-bff/dist

WORKDIR /app/apps/mobile-bff

USER node

EXPOSE 4001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:4001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
