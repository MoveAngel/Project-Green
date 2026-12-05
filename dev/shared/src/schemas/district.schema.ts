import { z } from 'zod';

export const bogorZoneSchema = z.enum(['Tengah', 'Utara', 'Selatan', 'Timur', 'Barat']);

export const districtIconCategorySchema = z.enum([
  'government',
  'industry',
  'transit',
  'mountain',
  'nature',
  'agriculture',
  'urban-tourism',
  'mining',
  'education-health',
  'commerce',
]);

export const bboxTupleSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const districtLandmarkSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  districtSlug: z.string().min(1),
});

export const districtMetadataSchema = z.object({
  kode: z.string().regex(/^32\.01\.\d{2}$/),
  slug: z.string().min(1),
  nama: z.string().min(1),
  luasKm2: z.number().positive(),
  rank: z.number().int().min(1).max(40),
  zona: bogorZoneSchema,
  centroid: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  bbox: bboxTupleSchema,
  iconCategory: districtIconCategorySchema,
  silhouettePath: z.string().min(4),
  legacyEmoji: z.string(),
  isFeatured: z.boolean(),
  landmarks: z.array(districtLandmarkSchema).min(1),
  profileSummary: z.string().min(1),
});

export const legacyKecPropertiesSchema = z.object({
  type: z.literal('kec'),
  kode: z.string().regex(/^32\.01\.\d{2}$/),
  nama: z.string().min(1),
  luas: z.number().positive(),
  lat: z.number().min(-7.5).max(-5.8),
  lng: z.number().min(105.8).max(107.8),
  zona: bogorZoneSchema,
  ikon: z.string().min(1),
  ciri: z.array(z.string().min(1)).min(1),
  info: z.string().min(1),
});

export const legacyKabPropertiesSchema = z.object({
  type: z.literal('kab'),
  nama: z.string().min(1),
});

export const legacyEncPropertiesSchema = z.object({
  type: z.literal('enc'),
  nama: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
});
