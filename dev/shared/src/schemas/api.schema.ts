import { z } from 'zod';
import { bogorZoneSchema } from './district.schema.js';

export const regionsQuerySchema = z.object({
  zona: z.union([bogorZoneSchema, z.literal('Semua')]).optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['featured', 'nama', 'luas', 'rank']).default('featured'),
  order: z.enum(['asc', 'desc']).optional(),
});

export const regionDetailQuerySchema = z.object({
  includeGeometry: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .default(false),
});

export const boundariesQuerySchema = z.object({
  type: z.enum(['all', 'kec', 'kab', 'enc']).default('all'),
  zona: bogorZoneSchema.optional(),
});

export const landmarksQuerySchema = z.object({
  featured: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .optional(),
  zona: bogorZoneSchema.optional(),
  district: z.string().trim().max(80).optional(),
});

export const livePoiQuerySchema = z.object({
  area: z.enum(['all', 'cibinong', 'sentul', 'puncak']).default('all'),
});

export const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  limit: z.coerce.number().int().min(1).max(15).default(6),
});

export const nominatimQuerySchema = z.object({
  q: z.string().trim().min(2).max(120).default('Kabupaten Bogor'),
});

export const coordQuerySchema = z.object({
  lat: z.coerce.number().min(-7.1).max(-6.0),
  lng: z.coerce.number().min(106.1).max(107.6),
});

export const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-7.1).max(-6.0).optional(),
  lng: z.coerce.number().min(106.1).max(107.6).optional(),
  district: z.string().trim().max(80).optional(),
});

export const exportQuerySchema = z.object({
  format: z.enum(['geojson', 'csv']).default('geojson'),
  zona: bogorZoneSchema.optional(),
});
