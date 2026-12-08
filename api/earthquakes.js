import { cors, json, normalizeUsgs, normalizeBmkg, parseQuery } from '../lib/earthquake.js';

const BMKG = {
  latest: 'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json',
  significant: 'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json',
  felt: 'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json'
};
const memoryCache = new Map();
const TTL_MS = 45_000;

async function fetchJson(url) {
  const cached = memoryCache.get(url);
  if (cached && Date.now() - cached.at < TTL_MS) return { data: cached.data, cached: true };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'Accept': 'application/json', 'User-Agent': 'TroveEarthquakeMonitor/1.0 (data aggregation)' } });
    if (!response.ok) throw new Error(`Upstream returned HTTP ${response.status}`);
    const data = await response.json();
    memoryCache.set(url, { at: Date.now(), data });
    return { data, cached: false };
  } finally { clearTimeout(timer); }
}

async function getUsgs({ days, minMagnitude, limit }) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86_400_000);
  const url = new URL('https://earthquake.usgs.gov/fdsnws/event/1/query');
  url.search = new URLSearchParams({ format: 'geojson', starttime: start.toISOString(), endtime: end.toISOString(), orderby: 'time', limit: String(Math.min(limit, 1000)), eventtype: 'earthquake', ...(minMagnitude === null ? {} : { minmagnitude: String(minMagnitude) }) }).toString();
  const result = await fetchJson(url.toString());
  const earthquakes = (result.data?.features ?? []).map(normalizeUsgs).filter(Boolean);
  return { earthquakes: earthquakes.slice(0, limit), cached: result.cached };
}

async function getBmkg() {
  const [latest, significant, felt] = await Promise.all([
    fetchJson(BMKG.latest), fetchJson(BMKG.significant), fetchJson(BMKG.felt)
  ]);
  const earthquakes = [
    ...normalizeBmkg(latest.data, 'latest'),
    ...normalizeBmkg(significant.data, 'significant'),
    ...normalizeBmkg(felt.data, 'felt')
  ];
  const unique = [...new Map(earthquakes.map(item => [item.id, item])).values()];
  return { earthquakes: unique, cached: latest.cached && significant.cached && felt.cached };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET, OPTIONS' });
  let query;
  try { query = parseQuery(new URL(req.url, 'http://localhost')); }
  catch (error) { return json(res, 400, { ok: false, error: error.message }); }

  const results = {};
  const errors = {};
  if (query.source === 'all' || query.source === 'usgs') {
    try { results.usgs = await getUsgs(query); }
    catch (error) { errors.usgs = error.name === 'AbortError' ? 'USGS request timed out' : error.message; }
  }
  if (query.source === 'all' || query.source === 'bmkg') {
    try { results.bmkg = await getBmkg(); }
    catch (error) { errors.bmkg = error.name === 'AbortError' ? 'BMKG request timed out' : error.message; }
  }
  const requested = query.source === 'all' ? 2 : 1;
  const succeeded = Object.keys(results).length;
  if (!succeeded) return json(res, 502, { ok: false, error: 'All requested data sources failed', sources: errors });

  const payload = {
    ok: true,
    generatedAt: new Date().toISOString(),
    query,
    sources: {
      usgs: results.usgs ? { name: 'USGS', attribution: 'U.S. Geological Survey', cached: results.usgs.cached, count: results.usgs.earthquakes.length } : null,
      bmkg: results.bmkg ? { name: 'BMKG', attribution: 'Badan Meteorologi, Klimatologi, dan Geofisika', cached: results.bmkg.cached, count: results.bmkg.earthquakes.length } : null
    },
    data: {
      usgs: (results.usgs?.earthquakes ?? []).filter(q => query.minMagnitude === null || (q.magnitude ?? -99) >= query.minMagnitude),
      bmkg: (results.bmkg?.earthquakes ?? []).filter(q => query.minMagnitude === null || (q.magnitude ?? -99) >= query.minMagnitude)
    },
    warnings: errors
  };
  payload.degraded = succeeded < requested;
  return json(res, 200, payload);
}
