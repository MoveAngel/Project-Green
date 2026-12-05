import type { FastifyInstance } from 'fastify';
import {
  boundariesQuerySchema,
  coordQuerySchema,
  exportQuerySchema,
  geocodeQuerySchema,
  landmarksQuerySchema,
  livePoiQuerySchema,
  nominatimQuerySchema,
  regionDetailQuerySchema,
  regionsQuerySchema,
  weatherQuerySchema,
  type ApiListResponse,
  type DistrictDetailResponse,
  type DistrictMetadata,
  type HealthResponse,
} from '../../../shared/src/index.js';
import type { TtlLruCache } from '../services/cacheService.js';
import { districtsToCsv } from '../services/exportService.js';
import type { ExternalGisService } from '../services/externalGisService.js';
import type { SpatialStore } from '../services/spatialStore.js';
import { handleConditionalEtag, parseQuery, sendApiError } from './httpHelpers.js';

export interface ApiPluginDeps {
  store: SpatialStore;
  cache: TtlLruCache;
  externalGis: ExternalGisService;
  startedAtMs: number;
}

/**
 * Registers all geospatial, regional, statistical, export, and open-GIS proxy routes.
 * Mounted at both `/api` and `/api/v1` for seamless compatibility.
 */
export async function registerApiRoutes(
  app: FastifyInstance,
  deps: ApiPluginDeps,
): Promise<void> {
  const { store, cache, externalGis, startedAtMs } = deps;

  // 1. Health & Regency Metadata
  app.get('/health', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const body: HealthResponse = {
      status: 'ok',
      service: 'webgis-kabupaten-bogor-api',
      version: '1.0.0',
      uptimeSeconds: Math.round((Date.now() - startedAtMs) / 1000),
      timestamp: new Date().toISOString(),
      dataset: {
        districts: store.districts.length,
        kabupatenBoundary: 1,
        enclaves: 1,
        landmarks: store.landmarksGeoJson.features.length,
        totalAreaKm2: store.statistics.totalAreaKm2,
      },
      cache: cache.stats(),
    };
    return body;
  });

  app.get('/meta', async (request, reply) => {
    if (handleConditionalEtag(request, reply, store.etags.meta, 'public, max-age=3600')) {
      return;
    }
    return store.regencyMeta;
  });

  // 2. Administrative Boundaries & GeoJSON Layers
  app.get('/gis/boundaries', async (request, reply) => {
    const query = parseQuery(boundariesQuerySchema, request, reply);
    if (!query) return;

    if (query.type === 'all' && !query.zona) {
      if (
        handleConditionalEtag(request, reply, store.etags.boundaries, 'public, max-age=86400')
      ) {
        return;
      }
    } else if (query.type === 'kec' && !query.zona) {
      if (
        handleConditionalEtag(request, reply, store.etags.kecamatan, 'public, max-age=86400')
      ) {
        return;
      }
    } else {
      reply.header('Cache-Control', 'public, max-age=86400');
    }

    reply.type('application/geo+json; charset=utf-8');
    return store.filterBoundaries(query.type, query.zona);
  });

  app.get('/geojson/kecamatan', async (request, reply) => {
    const query = parseQuery(boundariesQuerySchema.pick({ zona: true }), request, reply);
    if (!query) return;
    if (!query.zona) {
      if (
        handleConditionalEtag(request, reply, store.etags.kecamatan, 'public, max-age=86400')
      ) {
        return;
      }
    } else {
      reply.header('Cache-Control', 'public, max-age=86400');
    }
    reply.type('application/geo+json; charset=utf-8');
    return store.filterBoundaries('kec', query.zona);
  });

  app.get('/geojson/kabupaten', async (request, reply) => {
    if (handleConditionalEtag(request, reply, store.etags.kabupaten, 'public, max-age=86400')) {
      return;
    }
    reply.type('application/geo+json; charset=utf-8');
    return store.kabupatenGeoJson;
  });

  app.get('/geojson/enclave', async (request, reply) => {
    if (handleConditionalEtag(request, reply, store.etags.enclave, 'public, max-age=86400')) {
      return;
    }
    reply.type('application/geo+json; charset=utf-8');
    return store.enclaveGeoJson;
  });

  // 3. Landmarks & Recommended Basemaps
  app.get('/gis/landmarks', async (request, reply) => {
    const query = parseQuery(landmarksQuerySchema, request, reply);
    if (!query) return;

    if (query.featured === undefined && !query.zona && !query.district) {
      if (
        handleConditionalEtag(request, reply, store.etags.landmarks, 'public, max-age=86400')
      ) {
        return;
      }
    } else {
      reply.header('Cache-Control', 'public, max-age=3600');
    }

    reply.type('application/geo+json; charset=utf-8');
    return store.filterLandmarks(query);
  });

  app.get('/gis/basemaps', async (request, reply) => {
    if (handleConditionalEtag(request, reply, store.etags.basemaps, 'public, max-age=86400')) {
      return;
    }
    return store.basemaps;
  });

  // 4. Public Open GIS GET Proxy Endpoints (Cached + Graceful Fallback)
  app.get(
    '/gis/nominatim',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = parseQuery(nominatimQuerySchema, request, reply);
      if (!query) return;
      reply.header('Cache-Control', 'public, max-age=3600');
      return externalGis.fetchNominatimBoundary(query.q);
    },
  );

  app.get(
    '/gis/geocode',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = parseQuery(geocodeQuerySchema, request, reply);
      if (!query) return;
      reply.header('Cache-Control', 'public, max-age=1800');
      return externalGis.geocode(query.q, query.limit);
    },
  );

  app.get(
    '/gis/live-poi',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = parseQuery(livePoiQuerySchema, request, reply);
      if (!query) return;
      reply.header('Cache-Control', 'public, max-age=1800');
      return externalGis.fetchLivePois(query.area);
    },
  );

  app.get(
    '/gis/weather',
    { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = parseQuery(weatherQuerySchema, request, reply);
      if (!query) return;
      if ((query.lat !== undefined) !== (query.lng !== undefined)) {
        return sendApiError(
          reply,
          400,
          'INCOMPLETE_COORDINATES',
          'Parameter lat dan lng harus disertakan bersamaan.',
          request.id,
        );
      }
      reply.header('Cache-Control', 'public, max-age=300');
      return externalGis.fetchWeather(query);
    },
  );

  app.get(
    '/gis/elevation',
    { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = parseQuery(coordQuerySchema, request, reply);
      if (!query) return;
      reply.header('Cache-Control', 'public, max-age=86400');
      return externalGis.fetchElevation(query.lat, query.lng);
    },
  );

  // 5. Regional Directory Endpoints (/regions and /kecamatan aliases)
  const listRegionsHandler = async (request: Parameters<typeof parseQuery>[1], reply: Parameters<typeof parseQuery>[2]) => {
    const query = parseQuery(regionsQuerySchema, request, reply);
    if (!query) return;
    const data = store.listDistricts(query);
    reply.header('Cache-Control', 'public, max-age=3600');
    const body: ApiListResponse<DistrictMetadata> = {
      data,
      total: data.length,
      filters: {
        zona: query.zona,
        q: query.q,
        sort: query.sort,
        order: query.order,
      },
    };
    return body;
  };

  const getRegionByIdHandler = async (
    request: Parameters<typeof parseQuery>[1] & { params: { id: string } },
    reply: Parameters<typeof parseQuery>[2],
  ) => {
    const query = parseQuery(regionDetailQuerySchema, request, reply);
    if (!query) return;

    const district = store.findDistrict(request.params.id);
    if (!district) {
      return sendApiError(
        reply,
        404,
        'REGION_NOT_FOUND',
        `Kecamatan tidak ditemukan untuk parameter '${request.params.id}'.`,
        request.id,
      );
    }

    reply.header('Cache-Control', 'public, max-age=3600');
    const response: DistrictDetailResponse = { district };
    if (query.includeGeometry) {
      const feature = store.findDistrictFeature(district.slug);
      if (feature) response.geometry = feature.geometry;
    }
    return response;
  };

  const getSilhouettesHandler = async (
    request: Parameters<typeof handleConditionalEtag>[0],
    reply: Parameters<typeof handleConditionalEtag>[1],
  ) => {
    if (
      handleConditionalEtag(request, reply, store.etags.silhouettes, 'public, max-age=86400')
    ) {
      return;
    }
    return store.silhouettes;
  };

  app.get('/regions', listRegionsHandler);
  app.get('/kecamatan', listRegionsHandler);
  app.get('/regions/silhouettes', getSilhouettesHandler);
  app.get('/kecamatan/silhouettes', getSilhouettesHandler);
  app.get<{ Params: { id: string } }>('/regions/:id', getRegionByIdHandler);
  app.get<{ Params: { id: string } }>('/kecamatan/:id', getRegionByIdHandler);

  // 6. Statistical Aggregation & District Benchmark Endpoints
  const getStatisticsSummaryHandler = async (
    request: Parameters<typeof handleConditionalEtag>[0],
    reply: Parameters<typeof handleConditionalEtag>[1],
  ) => {
    if (handleConditionalEtag(request, reply, store.etags.statistics, 'public, max-age=3600')) {
      return;
    }
    return store.statistics;
  };

  const getDistrictStatisticsHandler = async (
    request: { params: { id: string }; id: string },
    reply: Parameters<typeof sendApiError>[0],
  ) => {
    const comparison = store.getDistrictStatistics(request.params.id);
    if (!comparison) {
      return sendApiError(
        reply,
        404,
        'REGION_NOT_FOUND',
        `Statistik kecamatan tidak ditemukan untuk '${request.params.id}'.`,
        request.id,
      );
    }
    reply.header('Cache-Control', 'public, max-age=3600');
    return comparison;
  };

  app.get('/statistics', getStatisticsSummaryHandler);
  app.get('/statistik/summary', getStatisticsSummaryHandler);
  app.get<{ Params: { id: string } }>('/statistics/:id', getDistrictStatisticsHandler);
  app.get<{ Params: { id: string } }>('/statistik/kecamatan/:id', getDistrictStatisticsHandler);

  // 7. Data Export Endpoints (GeoJSON & CSV)
  const exportRegionsHandler = async (
    request: Parameters<typeof parseQuery>[1],
    reply: Parameters<typeof parseQuery>[2],
  ) => {
    const query = parseQuery(exportQuerySchema, request, reply);
    if (!query) return;

    const suffix = query.zona ? `-${query.zona.toLowerCase()}` : '';
    if (query.format === 'csv') {
      const rows = store.listDistricts({ zona: query.zona, sort: 'rank', order: 'asc' });
      const csv = districtsToCsv(rows);
      reply.header(
        'Content-Disposition',
        `attachment; filename="kabupaten-bogor-kecamatan${suffix}.csv"`,
      );
      reply.type('text/csv; charset=utf-8');
      return csv;
    }

    const geojson = store.filterBoundaries('kec', query.zona);
    reply.header(
      'Content-Disposition',
      `attachment; filename="kabupaten-bogor-kecamatan${suffix}.geojson"`,
    );
    reply.type('application/geo+json; charset=utf-8');
    return geojson;
  };

  app.get('/export/regions', exportRegionsHandler);
  app.get('/export/kecamatan', exportRegionsHandler);
}
