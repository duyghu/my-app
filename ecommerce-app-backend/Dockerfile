# =============================================================
# Stage 1: Build (needs devDependencies for TypeScript)
# =============================================================
FROM node:18-alpine AS builder

WORKDIR /app

COPY package*.json ./
# Install ALL deps (devDeps required for tsc)
RUN npm ci

COPY . .
RUN npm run build

# =============================================================
# Stage 2: Production image — minimal, non-root, Azure-ready
# =============================================================
FROM node:18-alpine AS production

# Security: non-root user
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Pull compiled JS from builder
COPY --from=builder /app/dist ./dist
COPY healthcheck.js ./

# Azure App Service sets PORT env var (typically 8080).
# The app reads process.env.PORT so it binds to the right port automatically.
EXPOSE 8080

USER appuser

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node healthcheck.js

CMD ["node", "dist/server.js"]
