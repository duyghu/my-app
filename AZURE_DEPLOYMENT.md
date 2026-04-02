# Azure Deployment Guide — 3-Tier Ecommerce App

## Architecture Overview

```
Internet
   │
   ▼
Application Gateway (WAF v2) — Public IP only
   ├── /        → Frontend App Service (React, port 8080)
   └── /api/*   → Backend App Service  (Express, port 8080)
                        │
                        ▼
              Azure SQL Database
              (Private Endpoint, public access OFF)
```

---

## Prerequisites
- Azure CLI installed and logged in (`az login`)
- Docker installed
- Azure Container Registry (ACR) created

---

## Step 1 — Build & Push Docker Images

```bash
# Set your ACR name
ACR=<your-acr-name>.azurecr.io

# Log in to ACR
az acr login --name <your-acr-name>

# Build and push BACKEND
docker build -t $ACR/ecommerce-backend:latest ./ecommerce-app-backend
docker push $ACR/ecommerce-backend:latest

# Build and push FRONTEND
# REACT_APP_API_URL must be /api (relative) so App Gateway routing works
docker build \
  --build-arg REACT_APP_API_URL=/api \
  -t $ACR/ecommerce-frontend:latest \
  ./ecommerce-app-frontend
docker push $ACR/ecommerce-frontend:latest
```

---

## Step 2 — Azure SQL Database

1. Create Azure SQL Server + Database in the Azure Portal
2. **Disable public network access** → Networking → Public access: Disabled
3. Add a **Private Endpoint** in your VNet (data subnet)
4. Create a **Private DNS Zone**: `privatelink.database.windows.net`
5. Run the schema:
   ```bash
   # From a VM/jumpbox inside the VNet:
   sqlcmd -S <server>.database.windows.net -d ecommerce \
          -U <user> -P <password> \
          -i ecommerce-app-backend/src/scripts/init-database.sql
   ```

---

## Step 3 — Backend App Service

1. Create App Service (Linux, Docker container)
2. Set container image: `<your-acr>.azurecr.io/ecommerce-backend:latest`
3. **Disable public access** → Networking → Public Access: Off
4. Enable **VNet Integration** → select your backend subnet
5. Set these **Application Settings** (env vars):

| Setting | Value |
|---------|-------|
| `PORT` | `8080` |
| `NODE_ENV` | `production` |
| `DB_SERVER` | `<server>.database.windows.net` |
| `DB_NAME` | `ecommerce` |
| `DB_USER` | `<sql-admin>` |
| `DB_PASSWORD` | `<password>` |
| `JWT_SECRET` | `<long-random-string>` |
| `FRONTEND_URL` | `https://<app-gateway-ip>` |
| `CORS_ORIGIN` | `https://<app-gateway-ip>` |

6. Set **Health check path**: `/health`

---

## Step 4 — Frontend App Service

1. Create App Service (Linux, Docker container)
2. Set container image: `<your-acr>.azurecr.io/ecommerce-frontend:latest`
3. **Disable public access** → Networking → Public Access: Off
4. Enable **VNet Integration**
5. Set **Application Settings**:

| Setting | Value |
|---------|-------|
| `PORT` | `8080` |

6. Set **Health check path**: `/`

---

## Step 5 — Application Gateway (WAF v2)

Create Application Gateway with these routing rules:

| Rule | Path | Backend Pool | Port |
|------|------|-------------|------|
| frontend-rule | `/` | Frontend App Service | 8080 |
| api-rule | `/api/*` | Backend App Service | 8080 |

**Health Probes:**
- Frontend probe: `GET /` → expect 200  
- Backend probe: custom probe targeting the **backend App Service origin directly** on port 8080 at path `/health`  
  ⚠️ **Important:** The backend's health endpoint is `/health` (not `/api/health`). App Gateway must be configured with a **custom health probe** that overrides the path to `/health` and targets the backend pool. The path `/api/health` does **not** exist and will fail the probe.

---

## Step 6 — Monitoring

1. Enable **Application Insights** on both App Services
2. Create **Log Analytics Workspace** and connect both services
3. Create **Alert Rules** (minimum 3 required):
   - HTTP 5xx errors > 10 in 5 minutes
   - Response time p95 > 3 seconds
   - CPU > 80% for 5 minutes (triggers autoscale review)

---

## Step 7 — Autoscaling

Configure autoscale on both App Service Plans:
- **Scale out**: CPU > 70% for 5 minutes → add 1 instance
- **Scale in**: CPU < 30% for 10 minutes → remove 1 instance
- **Min instances**: 1, **Max instances**: 5

---

## Local Development

```bash
# Copy and fill in your Azure SQL credentials
cp .env.example .env

# Run locally against Azure SQL
docker compose up --build

# Frontend: http://localhost:3000
# Backend:  http://localhost:8080/api
```

---

## Load Testing (Stretch Goal)

```bash
# Install k6: https://k6.io/docs/get-started/installation/
k6 run load-test/k6-script.js

# Or via Docker with multiple workers (include the protocol in the URL):
TARGET_URL=https://<your-app-gateway-ip> \
  docker compose -f docker-compose.load-test.yml up --scale loadgen=5
```
