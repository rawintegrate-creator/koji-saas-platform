# Production Dockerfile for KOJI SaaS Platform (Dokploy / Docker)
FROM node:22-alpine AS builder
WORKDIR /app

# Clean deterministic install (Vite 8 + esbuild ^0.28.0 resolves with zero workarounds)
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/src/data ./src/data
COPY --from=builder /app/docs/migrations ./docs/migrations

RUN mkdir -p /app/data /app/storage /app/uploads/products /app/uploads/wifi

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- http://127.0.0.1:3000/api/ready || exit 1

CMD ["npx", "tsx", "server.ts"]
