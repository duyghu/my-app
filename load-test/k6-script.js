// k6 load test script — Stretch Goal
// Run with: k6 run load-test/k6-script.js
// Or via Docker Compose: see docker-compose.load-test.yml

import http from 'k6/http';
import { sleep, check } from 'k6';

// ── Configuration ──────────────────────────────────────────
const BASE_URL = __ENV.TARGET_URL || 'http://localhost:3000';

export const options = {
  stages: [
    { duration: '30s', target: 10 },   // Ramp up to 10 users
    { duration: '1m',  target: 50 },   // Ramp up to 50 users
    { duration: '2m',  target: 100 },  // Hold at 100 users (triggers autoscale)
    { duration: '30s', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests under 2s
    http_req_failed:   ['rate<0.05'],  // Less than 5% errors
  },
};

// ── Test Scenarios ─────────────────────────────────────────
export default function () {
  // 1. Homepage (frontend)
  const homeRes = http.get(`${BASE_URL}/`);
  check(homeRes, { 'homepage 200': (r) => r.status === 200 });

  // 2. Products API (backend via /api/*)
  const productsRes = http.get(`${BASE_URL}/api/products`);
  check(productsRes, {
    'products api 200': (r) => r.status === 200,
    'has products':     (r) => JSON.parse(r.body).products !== undefined,
  });

  // 3. Health check
  // NOTE: App Gateway routes /api/* to the backend, but /health is NOT under /api.
  // The backend exposes GET /health directly. App Gateway must have a custom probe
  // that hits the backend origin on port 8080 at path /health (not via /api/health).
  // From the load-test client's perspective (going through App Gateway), the health
  // endpoint is NOT publicly routable — so we skip it here and rely on App Gateway
  // health probes internally. If you expose a public /health route on the gateway,
  // update the path below accordingly.
  // const healthRes = http.get(`${BASE_URL}/api/health`); // ← wrong path
  // Alternatively test the backend health probe path if you expose it:
  // const healthRes = http.get(`${BASE_URL}/health`);
  // For now we do an extra products call to keep load realistic:
  const healthRes = http.get(`${BASE_URL}/api/products?limit=1`);
  check(healthRes, { 'products ping ok': (r) => r.status === 200 });

  sleep(1);
}
