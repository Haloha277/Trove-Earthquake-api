# Trove Earthquake API

Small Node.js API for aggregating official USGS and BMKG earthquake data. The two catalogs remain separate and retain their source labels.

## Endpoints
- `GET /api/health`
- `GET /api/earthquakes?source=all|usgs|bmkg&days=1|7|30&minMagnitude=4.5&limit=500`

`minMagnitude` and `limit` are optional. USGS query is capped at 1,000 upstream records per request; output limit is capped at 2,000. BMKG currently publishes its latest event, a 15-event M5.0+ list, and a 15-event felt-earthquake list. It is not a complete historical catalog.

## Run locally
```bash
npm test
npm run check
npm start
```

Then open "http://localhost:3000/api/health" and "http://localhost:3000/api/earthquakes?source=all&days=1".

## Deploy

Import this folder/repository into Vercel. The "api/" directory provides serverless routes. No API key is required by this project for the documented public endpoints.

## Data and attribution

- USGS ComCat / FDSN Event Web Service: https://earthquake.usgs.gov/fdsnws/event/1/
- USGS GeoJSON feed documentation: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
- BMKG open earthquake data: https://data.bmkg.go.id/gempabumi/

Display source attribution in the UI: “Data: USGS” and “Sumber data: BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)”. BMKG explicitly requires attribution. Do not present this app as an official warning service. Data may be revised, delayed, incomplete, or unavailable.

## Operational notes

- Short in-memory cache (45 seconds) reduces repeated upstream calls within a warm server instance; Vercel serverless instances do not share memory, so this is not a globally coordinated cache.
- HTTP cache headers provide an additional short cache opportunity at the edge.
- Partial upstream failure returns HTTP 200 with successful source data, "degraded: true", and a "warnings" object. Total failure returns HTTP 502.
- Wildcard CORS is enabled for development. For production, prefer same-origin calls from Trove and restrict CORS to the Trove domain if the API is called cross-origin.
- No deduplication is attempted between USGS and BMKG because matching events safely requires a deliberate event-association strategy.
