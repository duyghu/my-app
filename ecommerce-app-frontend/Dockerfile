# =============================================================
# Stage 1: Build the React app
# =============================================================
FROM node:18-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# REACT_APP_API_URL is injected at build time via --build-arg.
# In Azure, traffic goes through App Gateway:
#   /      → frontend (this container)
#   /api/* → backend
# So the frontend must call /api (relative), not a hardcoded host.
ARG REACT_APP_API_URL=/api
ENV REACT_APP_API_URL=$REACT_APP_API_URL

RUN npm run build

# =============================================================
# Stage 2: Serve with Node.js (Azure App Service compatible)
# nginx doesn't work reliably on Azure App Service custom containers.
# We use the lightweight `serve` package instead.
# =============================================================
FROM node:18-alpine AS production

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Install `serve` globally to host the static build
RUN npm install -g serve && npm cache clean --force

COPY --from=builder /app/build ./build

# Azure App Service injects PORT (usually 8080)
EXPOSE 8080

USER appuser

# `serve` respects the PORT env var automatically when using -l
# -s = single-page app mode (all routes → index.html)
CMD ["serve", "-s", "build", "-l", "8080"]
