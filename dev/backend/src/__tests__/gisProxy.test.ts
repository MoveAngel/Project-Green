import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import type { FetchLike } from '../services/externalGisService.js';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('External Open GIS Proxy Endpoints (Caching & Graceful Fallback)', () => {
  it('proxies Nominatim, Overpass, and Open-Meteo with User-Agent header and caches repeat requests', async () => {
    const mockFetch = vi.fn<FetchLike>(async (input) => {
      const url = String(input);
      if (url.includes('nominatim.openstreetmap.org') && url.includes('polygon_geojson=1')) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { display_name: 'Kabupaten Bogor, Jawa Barat, Indonesia' },
              geometry: { type: 'Point', coordinates: [106.8, -6.55] },
            },
          ],
        });
      }
      if (url.includes('nominatim.openstreetmap.org') && url.includes('format=jsonv2')) {
        return jsonResponse([
          {
            place_id: 12345,
            display_name: 'Stadion Pakansari, Cibinong, Kabupaten Bogor',
            type: 'stadium',
            lat: '-6.4949',
            lon: '106.8336',
          },
        ]);
      }
      if (url.includes('overpass-api.de')) {
        return jsonResponse({
          elements: [
            {
              type: 'node',
              id: 9001,
              lat: -6.4949,
              lon: 106.8336,
              tags: { name: 'Stadion Pakansari', leisure: 'stadium' },
            },
          ],
        });
      }
      if (url.includes('api.open-meteo.com/v1/forecast')) {
        return jsonResponse([
          {
            elevation: 138,
            current: {
              time: '2026-12-03T12:00',
              temperature_2m: 29.4,
              relative_humidity_2m: 72,
              apparent_temperature: 33.1,
              precipitation: 0,
              weather_code: 2,
              wind_speed_10m: 8.5,
            },
          },
          {
            elevation: 285,
            current: {
              time: '2026-12-03T12:00',
              temperature_2m: 27.8,
              relative_humidity_2m: 76,
              apparent_temperature: 30.2,
              precipitation: 0.2,
              weather_code: 3,
              wind_speed_10m: 6.2,
            },
          },
          {
            elevation: 1120,
            current: {
              time: '2026-12-03T12:00',
              temperature_2m: 20.5,
              relative_humidity_2m: 88,
              apparent_temperature: 21.0,
              precipitation: 1.4,
              weather_code: 61,
              wind_speed_10m: 11.2,
            },
          },
        ]);
      }
      if (url.includes('api.open-meteo.com/v1/elevation')) {
        return jsonResponse({ elevation: [1120.4] });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const env = loadEnv({ NODE_ENV: 'test', GIS_OFFLINE_FALLBACK_ONLY: 'false' });
    const { app } = await buildApp({ env, fetcher: mockFetch, logger: false });

    try {
      // 1. Nominatim boundary + cache hit
      const nom1 = await app.inject({ method: 'GET', url: '/api/gis/nominatim' });
      expect(nom1.statusCode).toBe(200);
      expect(nom1.json().source).toBe('nominatim');
      expect(nom1.json().cached).toBe(false);

      const nom2 = await app.inject({ method: 'GET', url: '/api/gis/nominatim' });
      expect(nom2.json().cached).toBe(true);

      // Verify required User-Agent header sent to Nominatim
      const firstInit = mockFetch.mock.calls[0]?.[1] as RequestInit | undefined;
      expect((firstInit?.headers as Record<string, string>)['User-Agent']).toContain(
        'WebGIS-Kabupaten-Bogor',
      );

      // 2. Overpass live POI + cache hit
      const poi1 = await app.inject({ method: 'GET', url: '/api/gis/live-poi?area=cibinong' });
      expect(poi1.statusCode).toBe(200);
      expect(poi1.json().source).toBe('overpass');
      expect(poi1.json().total).toBe(1);

      const poi2 = await app.inject({ method: 'GET', url: '/api/gis/live-poi?area=cibinong' });
      expect(poi2.json().cached).toBe(true);

      // 3. Open-Meteo weather (3 default regional hubs + top-level primary fields) + cache hit
      const w1 = await app.inject({ method: 'GET', url: '/api/v1/gis/weather' });
      expect(w1.statusCode).toBe(200);
      expect(w1.json().source).toBe('open-meteo');
      expect(w1.json().temperatureC).toBe(29.4);
      expect(w1.json().stations).toHaveLength(3);
      expect(w1.json().stations[2].temperatureC).toBe(20.5);
      expect(w1.json().stations[2].conditionLabel).toBe('Hujan');

      const w2 = await app.inject({ method: 'GET', url: '/api/v1/gis/weather' });
      expect(w2.json().cached).toBe(true);

      // 4. Elevation + cache hit
      const el1 = await app.inject({
        method: 'GET',
        url: '/api/v1/gis/elevation?lat=-6.7014&lng=106.9565',
      });
      expect(el1.statusCode).toBe(200);
      expect(el1.json().elevationMeters).toBe(1120);

      const el2 = await app.inject({
        method: 'GET',
        url: '/api/v1/gis/elevation?lat=-6.7014&lng=106.9565',
      });
      expect(el2.json().cached).toBe(true);

      // 5. Geocode includes districtKode marginalia
      const geo = await app.inject({ method: 'GET', url: '/api/v1/gis/geocode?q=Cibinong' });
      expect(geo.statusCode).toBe(200);
      expect(geo.json().providerStatus).toBe('ok');
      const cibinongMatch = geo
        .json()
        .results.find((r: { districtSlug?: string }) => r.districtSlug === 'cibinong');
      expect(cibinongMatch?.districtKode).toBe('32.01.01');
    } finally {
      await app.close();
    }
  });

  it('degrades gracefully to local GeoJSON/fallback when external GIS APIs fail or time out', async () => {
    const failingFetch = vi.fn<FetchLike>(async () => {
      throw new Error('Network unreachable');
    });

    const env = loadEnv({ NODE_ENV: 'test', GIS_OFFLINE_FALLBACK_ONLY: 'false' });
    const { app } = await buildApp({ env, fetcher: failingFetch, logger: false });

    try {
      const nom = await app.inject({ method: 'GET', url: '/api/gis/nominatim' });
      expect(nom.statusCode).toBe(200);
      expect(nom.json().source).toBe('local-fallback');
      expect(nom.json().geojson.features).toHaveLength(1);

      const poi = await app.inject({ method: 'GET', url: '/api/gis/live-poi?area=puncak' });
      expect(poi.statusCode).toBe(200);
      expect(poi.json().source).toBe('local-fallback');
      expect(poi.json().total).toBeGreaterThan(0);

      const weather = await app.inject({ method: 'GET', url: '/api/v1/gis/weather' });
      expect(weather.statusCode).toBe(200);
      expect(weather.json().source).toBe('unavailable');
      expect(weather.json().temperatureC).toBeNull();
      expect(weather.json().conditionLabel).toBe('Tidak tersedia');
      expect(weather.json().stations).toHaveLength(3);

      const geocode = await app.inject({ method: 'GET', url: '/api/gis/geocode?q=Cisarua' });
      expect(geocode.statusCode).toBe(200);
      expect(geocode.json().providerStatus).toBe('degraded-local-only');
      expect(geocode.json().results.some((r: { districtSlug?: string }) => r.districtSlug === 'cisarua')).toBe(
        true,
      );

      const elev = await app.inject({
        method: 'GET',
        url: '/api/gis/elevation?lat=-6.55&lng=106.80',
      });
      expect(elev.statusCode).toBe(200);
      expect(elev.json().source).toBe('unavailable');
      expect(elev.json().elevationMeters).toBeNull();
    } finally {
      await app.close();
    }
  });
});
