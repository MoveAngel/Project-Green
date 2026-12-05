import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { formatAreaDelta, formatAreaKm2, formatCoordinates } from '@gis-bogor/shared';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';

describe('WebGIS Kabupaten Bogor REST API', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      GIS_OFFLINE_FALLBACK_ONLY: 'true',
    });
    const built = await buildApp({ env, logger: false });
    app = built.app;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns dataset counts and cache metrics', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.dataset).toEqual({
      districts: 40,
      kabupatenBoundary: 1,
      enclaves: 1,
      landmarks: 15,
      totalAreaKm2: 2992.26,
    });
  });

  it('GET /api/meta and /api/v1/meta return normalized regency metadata with ETag 304', async () => {
    const res1 = await app.inject({ method: 'GET', url: '/api/meta' });
    expect(res1.statusCode).toBe(200);
    const etag = res1.headers.etag as string;
    expect(etag).toBeTruthy();
    const meta = res1.json();
    expect(meta.name).toBe('Kabupaten Bogor');
    expect(meta.districtCount).toBe(40);
    expect(meta.totalAreaKm2).toBe(2992.26);
    expect(meta.developer.npm).toBe('231106040975');
    // DESIGN_SYSTEM.md §16-Q2: exact factual boundary attribution
    expect(meta.dataSources.boundaries).toBe('SHP/GeoJSON Batas Administrasi Kabupaten Bogor');
    expect(meta.dataSources.attributions.length).toBeGreaterThanOrEqual(7);

    const res304 = await app.inject({
      method: 'GET',
      url: '/api/v1/meta',
      headers: { 'if-none-match': etag },
    });
    expect(res304.statusCode).toBe(304);
  });

  it('GET /api/gis/boundaries returns RFC 7946 FeatureCollection with filtering and ETag', async () => {
    const resAll = await app.inject({ method: 'GET', url: '/api/gis/boundaries' });
    expect(resAll.statusCode).toBe(200);
    expect(resAll.headers['content-type']).toContain('application/geo+json');
    const fcAll = resAll.json();
    expect(fcAll.type).toBe('FeatureCollection');
    expect(fcAll.features).toHaveLength(42);
    expect(fcAll.bbox).toHaveLength(4);

    // Filter kec only
    const resKec = await app.inject({ method: 'GET', url: '/api/gis/boundaries?type=kec&zona=Timur' });
    expect(resKec.statusCode).toBe(200);
    const fcTimur = resKec.json();
    expect(fcTimur.features).toHaveLength(6);
    for (const feat of fcTimur.features) {
      expect(feat.geometry.type).toBe('MultiPolygon');
      expect(feat.properties.zona).toBe('Timur');
      const [lng, lat] = feat.geometry.coordinates[0][0][0];
      expect(lng).toBeGreaterThan(106);
      expect(lat).toBeLessThan(-6);
    }

    // Kota Bogor enclave exposed cleanly
    const resEnc = await app.inject({ method: 'GET', url: '/api/v1/geojson/enclave' });
    expect(resEnc.statusCode).toBe(200);
    const enc = resEnc.json();
    expect(enc.geometry.type).toBe('Polygon');
    expect(enc.properties.nama).toBe('Kota Bogor');
  });

  it('GET /api/gis/landmarks returns Point FeatureCollection including Pakansari, Sentul, and Puncak', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/gis/landmarks?featured=true' });
    expect(res.statusCode).toBe(200);
    const fc = res.json();
    expect(fc.type).toBe('FeatureCollection');
    const ids = fc.features.map((f: { id: string }) => f.id);
    expect(ids).toContain('lm-pakansari');
    expect(ids).toContain('lm-sentul-city');
    expect(ids).toContain('lm-puncak-gunung-mas');
    for (const feat of fc.features) {
      expect(feat.geometry.type).toBe('Point');
      const [lng, lat] = feat.geometry.coordinates;
      expect(lng).toBeGreaterThan(106.3);
      expect(lng).toBeLessThan(107.3);
      expect(lat).toBeGreaterThan(-6.9);
      expect(lat).toBeLessThan(-6.2);
    }
  });

  it('GET /api/gis/basemaps returns free XYZ basemap definitions', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/gis/basemaps' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const ids = body.basemaps.map((b: { id: string }) => b.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'esri-imagery',
        'osm-standard',
        'carto-positron',
        'carto-dark',
        'esri-topo',
      ]),
    );
  });

  it('GET /api/regions supports featured ordering, zone filter, text search, silhouettePath, and zero geometry payload', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/regions' });
    expect(res.statusCode).toBe(200);
    expect(Buffer.byteLength(res.body, 'utf8')).toBeLessThan(60_000);
    const body = res.json();
    expect(body.total).toBe(40);
    expect(body.data.slice(0, 6).map((d: { nama: string }) => d.nama)).toEqual([
      'Cibinong',
      'Babakan Madang',
      'Cisarua',
      'Dramaga',
      'Jonggol',
      'Pamijahan',
    ]);
    expect(body.data[0].geometry).toBeUndefined();

    // DESIGN_SYSTEM.md §16-Q1: every district has a valid 0..40 silhouettePath (40–80 pts)
    for (const d of body.data as Array<{ slug: string; silhouettePath: string }>) {
      expect(d.silhouettePath).toMatch(/^M[\d.]+ [\d.]+/);
      expect(d.silhouettePath).toMatch(/Z$/);
      const pts = d.silhouettePath.match(/[ML][\d.]+ [\d.]+/g) ?? [];
      expect(pts.length).toBeGreaterThanOrEqual(40);
      expect(pts.length).toBeLessThanOrEqual(80);
    }

    const resSearch = await app.inject({ method: 'GET', url: '/api/regions?q=IPB' });
    expect(resSearch.statusCode).toBe(200);
    expect(resSearch.json().data.map((d: { nama: string }) => d.nama)).toEqual(['Dramaga']);

    const resBarat = await app.inject({ method: 'GET', url: '/api/regions?zona=Barat' });
    expect(resBarat.json().total).toBe(14);
  });

  it('GET /api/v1/kecamatan/silhouettes returns 40 precomputed SVG paths with ETag 304', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/kecamatan/silhouettes' });
    expect(res.statusCode).toBe(200);
    const etag = res.headers.etag as string;
    const payload = res.json();
    expect(payload.viewBox).toBe('0 0 40 40');
    expect(payload.count).toBe(40);
    expect(Object.keys(payload.silhouettes)).toHaveLength(40);
    expect(payload.silhouettes['cibinong']).toMatch(/^M/);

    const cached = await app.inject({
      method: 'GET',
      url: '/api/v1/kecamatan/silhouettes',
      headers: { 'if-none-match': etag },
    });
    expect(cached.statusCode).toBe(304);
  });

  it('GET /api/regions/:id resolves by slug, code, or name and supports includeGeometry', async () => {
    const bySlug = await app.inject({ method: 'GET', url: '/api/regions/babakan-madang' });
    expect(bySlug.statusCode).toBe(200);
    expect(bySlug.json().district.kode).toBe('32.01.05');
    expect(bySlug.json().geometry).toBeUndefined();

    const byCodeWithGeom = await app.inject({
      method: 'GET',
      url: '/api/regions/32.01.09?includeGeometry=true',
    });
    expect(byCodeWithGeom.statusCode).toBe(200);
    expect(byCodeWithGeom.json().district.nama).toBe('Sukamakmur');
    expect(byCodeWithGeom.json().geometry.type).toBe('MultiPolygon');

    const missing = await app.inject({ method: 'GET', url: '/api/regions/does-not-exist' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe('REGION_NOT_FOUND');
  });

  it('GET /api/statistics and /api/statistics/:id match verified ground truth', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/statistics' });
    expect(res.statusCode).toBe(200);
    const stats = res.json();
    expect(stats.districtCount).toBe(40);
    expect(stats.totalAreaKm2).toBe(2992.26);
    expect(stats.averageAreaKm2).toBe(74.8065);
    expect(stats.medianRank).toBe(20.5);
    expect(stats.largest.nama).toBe('Sukamakmur');
    expect(stats.largest.luasKm2).toBe(182.08);
    expect(stats.smallest.nama).toBe('Ciomas');
    expect(stats.smallest.luasKm2).toBe(17.96);
    expect(stats.top10ByArea).toHaveLength(10);

    const zoneSum = Number(
      stats.zoneBreakdown
        .reduce((s: number, z: { totalAreaKm2: number }) => s + z.totalAreaKm2, 0)
        .toFixed(2),
    );
    expect(zoneSum).toBe(2992.26);

    const cibinong = await app.inject({ method: 'GET', url: '/api/statistics/cibinong' });
    expect(cibinong.statusCode).toBe(200);
    const comp = cibinong.json();
    expect(comp.district.nama).toBe('Cibinong');
    expect(comp.inTop10).toBe(false);
    expect(comp.medianMarkerPercent).toBe(50);
  });

  it('GET /api/export/regions streams valid GeoJSON and CSV attachments', async () => {
    const csvRes = await app.inject({ method: 'GET', url: '/api/export/regions?format=csv' });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.headers['content-disposition']).toContain('.csv');
    const lines = csvRes.body.trim().split('\r\n');
    expect(lines).toHaveLength(41); // header + 40 districts
    // DESIGN_SYSTEM.md §3.8: CSV uses machine dot decimals
    expect(lines[1]).toContain('182.08');
    expect(lines[1]).toContain('-6.58775');

    const geoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/export/kecamatan?format=geojson&zona=Tengah',
    });
    expect(geoRes.statusCode).toBe(200);
    expect(geoRes.headers['content-disposition']).toContain('kabupaten-bogor-kecamatan-tengah.geojson');
    expect(geoRes.json().features).toHaveLength(5);
  });

  it('shared formatters match DESIGN_SYSTEM.md §3.8 formatting rules', () => {
    expect(formatCoordinates(-6.58775, 107.01089)).toBe('6,5878°\u00A0LS, 107,0109°\u00A0BT');
    expect(formatAreaKm2(182.08)).toBe('182,1\u00A0km²');
    expect(formatAreaDelta(-12.4)).toBe('\u221212,4\u00A0km²');
    expect(formatAreaDelta(107.3)).toBe('+107,3\u00A0km²');
  });

  it('returns structured 400 error on invalid query parameters', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/regions?zona=Mars' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY_PARAMETERS');
  });
});
