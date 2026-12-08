import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/earthquakes.js';
import { normalizeUsgs, normalizeBmkg, parseQuery } from '../lib/earthquake.js';

function mockRes() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, end(body=''){this.body=body;}, statusCode:200 };
}

test('USGS normalization respects GeoJSON coordinate order [longitude, latitude, depth]', () => {
  const item = normalizeUsgs({ id:'abc', properties:{mag:4.2,place:'Test',time:1000,updated:2000,tsunami:1}, geometry:{coordinates:[120,-5,30]} });
  assert.equal(item.longitude,120); assert.equal(item.latitude,-5); assert.equal(item.depthKm,30); assert.equal(item.tsunami,true);
});

test('BMKG normalization parses coordinates as latitude, longitude', () => {
  const item = normalizeBmkg({Infogempa:{gempa:{DateTime:'2026-12-08T05:56:01+00:00',Coordinates:'-7.62,128.15',Magnitude:'5.4',Kedalaman:'150 km',Wilayah:'Maluku',Potensi:'Tidak berpotensi tsunami'}}})[0];
  assert.equal(item.latitude,-7.62); assert.equal(item.longitude,128.15); assert.equal(item.magnitude,5.4); assert.equal(item.tsunami,false);
});

test('query validation rejects invalid source, days and limit', () => {
  assert.throws(() => parseQuery(new URL('https://x.test/?source=bad')));
  assert.throws(() => parseQuery(new URL('https://x.test/?days=2')));
  assert.throws(() => parseQuery(new URL('https://x.test/?limit=99999')));
});

test('API returns 400 for invalid query and handles OPTIONS', async () => {
  let res = mockRes();
  await handler({method:'GET',url:'/api/earthquakes?source=bad'},res);
  assert.equal(res.statusCode,400);
  res = mockRes();
  await handler({method:'OPTIONS',url:'/api/earthquakes'},res);
  assert.equal(res.statusCode,204);
  assert.equal(res.headers['Access-Control-Allow-Origin'],'*');
});

test('API returns normalized results from both sources using mocked upstream responses', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('earthquake.usgs.gov')) return new Response(JSON.stringify({features:[{id:'us1',properties:{mag:4.8,place:'Global test',time:1796733738520,updated:1796733947200,tsunami:0},geometry:{coordinates:[100,-2,10]}}]}),{status:200,headers:{'Content-Type':'application/json'}});
    if (String(url).includes('autogempa.json')) return new Response(JSON.stringify({Infogempa:{gempa:{DateTime:'2026-12-08T05:56:01+00:00',Coordinates:'-7.62,128.15',Magnitude:'5.4',Kedalaman:'150 km',Wilayah:'Maluku',Potensi:'Tidak berpotensi tsunami'}}}),{status:200});
    return new Response(JSON.stringify({Infogempa:{gempa:[]}}),{status:200});
  };
  try {
    const res = mockRes();
    await handler({method:'GET',url:'/api/earthquakes?source=all&days=1'},res);
    assert.equal(res.statusCode,200);
    const body = JSON.parse(res.body);
    assert.equal(body.data.usgs.length,1);
    assert.equal(body.data.bmkg.length,1);
    assert.equal(body.data.usgs[0].source,'USGS');
    assert.equal(body.data.bmkg[0].source,'BMKG');
  } finally { globalThis.fetch = originalFetch; }
});
