import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('*'),
  GIS_USER_AGENT: z
    .string()
    .default('WebGIS-Kabupaten-Bogor/1.0 (+https://github.com/gis-bogor-webgis)'),
  GIS_PROXY_TIMEOUT_MS: z.coerce.number().int().min(500).max(20000).default(4500),
  GIS_CACHE_MAX_ENTRIES: z.coerce.number().int().min(50).max(5000).default(500),
  GIS_OFFLINE_FALLBACK_ONLY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(raw);
}
