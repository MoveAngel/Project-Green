/**
 * Formatting rules of DESIGN_SYSTEM.md §3.8. Area, share, delta, elevation and coordinates reuse the
 * shared `@gis-bogor/shared` formatters so the API, exports and UI agree on one format.
 */
import {
  formatAreaDelta,
  formatAreaKm2,
  formatCoordinates,
  formatElevation,
  formatIdNumber,
  formatSharePercent,
  describeWmoWeatherCode,
} from '@gis-bogor/shared/utils/format';

export { formatAreaDelta, formatAreaKm2, formatCoordinates, formatElevation, formatIdNumber, formatSharePercent };

export const NBSP = '\u00A0';

/** `182,1` without unit (table cells, list columns) */
export function formatAreaNumber(km2: number, decimals = 1): string {
  return formatIdNumber(km2, decimals);
}

/** `3 / 40` */
export function formatRank(rank: number, total = 40): string {
  return `${rank} / ${total}`;
}

/** `5,9 juta` from an absolute estimate */
export function formatPopulation(estimate: number): string {
  return `${formatIdNumber(estimate / 1_000_000, 1)}${NBSP}juta`;
}

/** `26 °C` */
export function formatTemperature(c: number): string {
  return `${formatIdNumber(Math.round(c), 0)}${NBSP}°C`;
}

/** `7 km/j` */
export function formatWind(kmh: number): string {
  return `${formatIdNumber(Math.round(kmh), 0)}${NBSP}km/j`;
}

/** Sentence case for provider labels that arrive in Title Case ("Cerah Berawan" → "Cerah berawan"). */
export function sentenceCase(s: string): string {
  if (!s) return s;
  const lower = s.toLocaleLowerCase('id-ID');
  return lower.charAt(0).toLocaleUpperCase('id-ID') + lower.slice(1);
}

export function weatherLabel(code: number | null, fallback?: string): string {
  if (fallback && fallback !== 'Tidak tersedia') return sentenceCase(fallback);
  return sentenceCase(describeWmoWeatherCode(code));
}

/** `Diperbarui 15 menit lalu` */
export function formatRelativeUpdate(iso: string | null | undefined, now = Date.now()): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const minutes = Math.max(0, Math.round((now - t) / 60_000));
  if (minutes < 1) return 'Diperbarui baru saja';
  if (minutes < 60) return `Diperbarui ${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  return `Diperbarui ${hours} jam lalu`;
}

/** Machine (dot-decimal) number for CSV exports (§3.8: units in CSV use dot decimals). */
export function machineNumber(n: number, decimals = 2): string {
  return n.toFixed(decimals);
}
