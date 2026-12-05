import type { DistrictMetadata } from '../../../shared/src/index.js';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Generate RFC-4180 compliant CSV for Kabupaten Bogor districts */
export function districtsToCsv(districts: DistrictMetadata[]): string {
  const headers = [
    'kode',
    'slug',
    'nama',
    'zona',
    'luas_km2',
    'peringkat',
    'lat',
    'lng',
    'ikon_kategori',
    'unggulan',
    'landmark_utama',
    'profil',
  ];

  const rows = districts.map((d) =>
    [
      d.kode,
      d.slug,
      d.nama,
      d.zona,
      d.luasKm2.toFixed(2),
      d.rank,
      d.centroid.lat.toFixed(5),
      d.centroid.lng.toFixed(5),
      d.iconCategory,
      d.isFeatured ? 'Ya' : 'Tidak',
      d.landmarks.map((l) => l.name).join('; '),
      d.profileSummary,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\r\n') + '\r\n';
}
