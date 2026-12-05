import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadEnv, type AppEnv } from './config/env.js';
import { registerApiRoutes } from './routes/api.routes.js';
import { sendApiError } from './routes/httpHelpers.js';
import { TtlLruCache } from './services/cacheService.js';
import { ExternalGisService, type FetchLike } from './services/externalGisService.js';
import { SpatialStore } from './services/spatialStore.js';

export interface BuildAppOptions {
  env?: AppEnv;
  dataDir?: string;
  fetcher?: FetchLike;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<{
  app: FastifyInstance;
  store: SpatialStore;
  cache: TtlLruCache;
  env: AppEnv;
}> {
  const env = options.env ?? loadEnv();
  const startedAtMs = Date.now();

  const app = Fastify({
    logger:
      options.logger ??
      (env.NODE_ENV === 'development'
        ? { level: 'info' }
        : env.NODE_ENV === 'production'
          ? { level: 'warn' }
          : false),
  });

  const allowedOrigins =
    env.CORS_ORIGIN === '*'
      ? true
      : env.CORS_ORIGIN.split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'OPTIONS'],
    exposedHeaders: ['Content-Length', 'ETag', 'Content-Disposition'],
  });

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(compress, {
    global: true,
    threshold: 1024,
  });

  await app.register(rateLimit, {
    global: false,
  });

  const store = new SpatialStore(options.dataDir);
  const cache = new TtlLruCache(env.GIS_CACHE_MAX_ENTRIES);
  const externalGis = new ExternalGisService(store, cache, env, options.fetcher);

  // Mount identical typed handlers under both /api and /api/v1
  await app.register(
    async (instance) => registerApiRoutes(instance, { store, cache, externalGis, startedAtMs }),
    { prefix: '/api' },
  );
  await app.register(
    async (instance) => registerApiRoutes(instance, { store, cache, externalGis, startedAtMs }),
    { prefix: '/api/v1' },
  );

  app.setNotFoundHandler((request, reply) => {
    return sendApiError(
      reply,
      404,
      'ROUTE_NOT_FOUND',
      `Endpoint ${request.method} ${request.url} tidak ditemukan.`,
      request.id,
    );
  });

  app.setErrorHandler((err, request, reply) => {
    const statusCode =
      typeof (err as { statusCode?: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const errMessage = err instanceof Error ? err.message : 'Permintaan tidak valid.';
    const message =
      statusCode >= 500 ? 'Terjadi kesalahan internal pada server.' : errMessage;
    return sendApiError(
      reply,
      statusCode,
      statusCode === 429 ? 'RATE_LIMIT_EXCEEDED' : 'INTERNAL_ERROR',
      message,
      request.id,
    );
  });

  return { app, store, cache, env };
}
