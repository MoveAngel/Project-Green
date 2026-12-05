#!/usr/bin/env node
/**
 * Migrates and optimises the legacy imagery (DESIGN_SYSTEM.md §3.6) into public/images.
 * - Photos: never upscaled (output width ≤ native), JPEG (mozjpeg) + WebP + AVIF for <picture>.
 * - Thumbnails: 240×180 (2× of the 120×90 index button), cropped with the §3.6 focal point.
 * - Logo: 40px and 80px (2×) tall PNG + WebP. Never recoloured.
 * Source files in webgis/ are read-only and never modified.
 *
 * Usage: node scripts/optimize-images.mjs
 */
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const legacy = (p) => fileURLToPath(new URL(`../../webgis/${p}`, import.meta.url));
const out = (p) => fileURLToPath(new URL(`../public/images/${p}`, import.meta.url));
mkdirSync(out(''), { recursive: true });

// focal points from §3.6, expressed as sharp "position" for cover crops
const photos = [
  { name: 'pakansari', src: 'assets/pakansari.jpg', focal: { x: 0.5, y: 0.45 } },
  { name: 'sentul', src: 'assets/sentul.jpg', focal: { x: 0.5, y: 0.5 } },
  { name: 'puncak', src: 'assets/puncak.jpg', focal: { x: 0.38, y: 0.6 } },
];

async function cropBox(input, ratio, focal) {
  const { width, height } = await sharp(input).metadata();
  let w = width;
  let h = Math.round(width / ratio);
  if (h > height) { h = height; w = Math.round(height * ratio); }
  const left = Math.min(Math.max(Math.round(focal.x * width - w / 2), 0), width - w);
  const top = Math.min(Math.max(Math.round(focal.y * height - h / 2), 0), height - h);
  return { left, top, width: w, height: h };
}

for (const p of photos) {
  const input = legacy(p.src);
  const meta = await sharp(input).metadata();
  // Square plate: crop 1:1 at native resolution (no upscale)
  const square = await cropBox(input, 1, p.focal);
  const base = sharp(input).extract(square);
  await base.clone().jpeg({ quality: 82, mozjpeg: true }).toFile(out(`${p.name}.jpg`));
  await base.clone().webp({ quality: 80 }).toFile(out(`${p.name}.webp`));
  await base.clone().avif({ quality: 60 }).toFile(out(`${p.name}.avif`));
  // 4:3 thumbnail at 240×180 (downscale only)
  const thumbBox = await cropBox(input, 4 / 3, p.focal);
  const thumb = sharp(input).extract(thumbBox).resize(240, 180, { withoutEnlargement: true });
  await thumb.clone().jpeg({ quality: 78, mozjpeg: true }).toFile(out(`${p.name}-thumb.jpg`));
  await thumb.clone().webp({ quality: 76 }).toFile(out(`${p.name}-thumb.webp`));
  console.log(`${p.name}: native ${meta.width}×${meta.height} → plate ${square.width}×${square.height}`);
}

const logo = legacy('logonih.png');
for (const h of [40, 80]) {
  await sharp(logo).resize({ height: h }).png({ compressionLevel: 9 }).toFile(out(`logonih-${h}.png`));
  await sharp(logo).resize({ height: h }).webp({ quality: 90 }).toFile(out(`logonih-${h}.webp`));
}
console.log(`logo: 40px and 80px PNG/WebP (${statSync(out('logonih-80.webp')).size} B @2x WebP)`);
