import http from 'node:http';
import health from './api/health.js';
import earthquakes from './api/earthquakes.js';

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/health') return health(req, res);
  if (path === '/api/earthquakes') return earthquakes(req, res);
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});
const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`Trove Earthquake API listening on http://localhost:${port}`));
