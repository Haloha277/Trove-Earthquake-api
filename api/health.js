import { cors, json } from '../lib/earthquake.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET, OPTIONS' });
  return json(res, 200, { ok: true, service: 'Trove Earthquake API', version: '1.0.0', timestamp: new Date().toISOString() });
}
