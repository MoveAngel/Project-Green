const NBSP = '\u00A0';
const MINUS = '\u2212'; // U+2212 typographic minus per DESIGN_SYSTEM.md §3.8

/** Format numeric values using Indonesian locale (`.` thousands, `,` decimals) */
export function formatIdNumber(value: number, decimals = 1): string {
  return Number(value).toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Format surface area with non-breaking space before unit, e.g. `182,1 km²` */
export function formatAreaKm2(areaKm2: number, decimals = 1): string {
  return `${formatIdNumber(areaKm2, decimals)}${NBSP}km²`;
}

/** Format percentage share (1 decimal default), e.g. `6,1%` */
export function formatSharePercent(percent: number, decimals = 1): string {
  return `${formatIdNumber(percent, decimals)}%`;
}

/** Format elevation in meters above sea level, e.g. `482 m dpl` */
export function formatElevation(meters: number): string {
  return `${formatIdNumber(Math.round(meters), 0)}${NBSP}m${NBSP}dpl`;
}

/** Format signed area delta using U+2212 minus, e.g. `+107,3 km²` or `−12,4 km²` */
export function formatAreaDelta(deltaKm2: number, decimals = 1): string {
  const sign = deltaKm2 >= 0 ? '+' : MINUS;
  return `${sign}${formatIdNumber(Math.abs(deltaKm2), decimals)}${NBSP}km²`;
}

/**
 * Format WGS84 coordinates in Indonesian cartographic marginalia style
 * (DESIGN_SYSTEM.md §3.8): `6,5878° LS, 107,0109° BT` (never negative signs).
 */
export function formatCoordinates(lat: number, lng: number, decimals = 4): string {
  const latDir = lat < 0 ? 'LS' : 'LU';
  const lngDir = lng >= 0 ? 'BT' : 'BB';
  return `${formatIdNumber(Math.abs(lat), decimals)}°${NBSP}${latDir}, ${formatIdNumber(Math.abs(lng), decimals)}°${NBSP}${lngDir}`;
}

/** Map WMO weather interpretation codes to concise Indonesian descriptions */
export function describeWmoWeatherCode(code: number | null): string {
  if (code === null || Number.isNaN(code)) return 'Tidak tersedia';
  if (code === 0) return 'Cerah';
  if (code === 1) return 'Cerah Berawan';
  if (code === 2) return 'Berawan Sebagian';
  if (code === 3) return 'Berawan';
  if (code === 45 || code === 48) return 'Berkabut';
  if (code >= 51 && code <= 57) return 'Gerimis';
  if (code >= 61 && code <= 65) return 'Hujan';
  if (code >= 66 && code <= 67) return 'Hujan Dingin';
  if (code >= 80 && code <= 82) return 'Hujan Ringan–Sedang';
  if (code >= 95 && code <= 99) return 'Badai Petir';
  return 'Berawan';
}
