export function json(res, status, body, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
  for (const [key, value] of Object.entries(extraHeaders)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
}

export function cors(req, res) {
  // Trove should call this API same-origin in production. Wildcard CORS is enabled
  // for development/integration; no credentials are accepted or required.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export function normalizeUsgs(feature) {
  const p = feature?.properties ?? {};
  const c = feature?.geometry?.coordinates ?? [];
  if (!feature?.id || !Number.isFinite(Number(p.time)) || c.length < 3) return null;
  return {
    id: String(feature.id), source: 'USGS', magnitude: p.mag == null ? null : Number(p.mag),
    place: p.place ?? p.title ?? 'Location unavailable', time: new Date(Number(p.time)).toISOString(),
    updated: p.updated == null ? null : new Date(Number(p.updated)).toISOString(),
    longitude: Number(c[0]), latitude: Number(c[1]), depthKm: Number(c[2]),
    tsunami: p.tsunami === 1, felt: p.felt ?? null, alert: p.alert ?? null,
    significance: p.sig ?? null, status: p.status ?? null, magnitudeType: p.magType ?? null,
    url: p.url ?? null
  };
}

function numberOrNull(value) {
  if (value == null || value === '') return null;
  const n = Number(String(value).replace(/[^0-9.+-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function normalizeBmkg(payload, kind = 'latest') {
  const root = payload?.Infogempa;
  const raw = kind === 'latest' ? root?.gempa : kind === 'significant' ? root?.gempa : root?.gempa;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return items.map((g, index) => {
    const coords = String(g.Coordinates ?? '').split(',').map(Number);
    const magnitude = numberOrNull(g.Magnitude);
    const depthKm = numberOrNull(g.Kedalaman);
    const time = g.DateTime ? new Date(g.DateTime) : null;
    if (coords.length !== 2 || !coords.every(Number.isFinite) || !time || Number.isNaN(time.getTime())) return null;
    const [latitude, longitude] = coords;
    return {
      id: `BMKG-${time.getTime()}-${latitude}-${longitude}-${magnitude ?? 'na'}`, source: 'BMKG', magnitude,
      place: g.Wilayah ?? 'Lokasi tidak tersedia', time: time.toISOString(), updated: null,
      longitude, latitude, depthKm, tsunami: /berpotensi tsunami/i.test(g.Potensi ?? '') && !/tidak\s+berpotensi tsunami/i.test(g.Potensi ?? ''),
      tsunamiText: g.Potensi ?? null, felt: g.Dirasakan ?? null,
      shakemap: g.Shakemap ? `https://static.bmkg.go.id/${g.Shakemap}` : null,
      url: 'https://www.bmkg.go.id/'
    };
  }).filter(Boolean);
}

export function parseQuery(url) {
  const source = url.searchParams.get('source') ?? 'all';
  const days = Number(url.searchParams.get('days') ?? 1);
  const minMagnitude = url.searchParams.has('minMagnitude') ? Number(url.searchParams.get('minMagnitude')) : null;
  const limit = Number(url.searchParams.get('limit') ?? 500);
  if (!['all', 'usgs', 'bmkg'].includes(source)) throw new Error('source must be all, usgs, or bmkg');
  if (![1, 7, 30].includes(days)) throw new Error('days must be 1, 7, or 30');
  if (minMagnitude !== null && (!Number.isFinite(minMagnitude) || minMagnitude < -2 || minMagnitude > 10)) throw new Error('minMagnitude must be between -2 and 10');
  if (!Number.isInteger(limit) || limit < 1 || limit > 2000) throw new Error('limit must be an integer between 1 and 2000');
  return { source, days, minMagnitude, limit };
}
