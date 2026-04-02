const http = require('http');

// Azure App Service injects PORT; fall back to 8080 then 3001 for local dev
const PORT = process.env.PORT || 8080;

const options = {
  host: 'localhost',
  port: PORT,
  path: '/health',
  timeout: 3000,
};

const request = http.request(options, (res) => {
  console.log(`Health check status: ${res.statusCode}`);
  process.exit(res.statusCode === 200 ? 0 : 1);
});

request.on('error', (err) => {
  console.error('Health check failed:', err.message);
  process.exit(1);
});

request.end();
