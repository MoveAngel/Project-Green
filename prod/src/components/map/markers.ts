/** Custom `L.divIcon` markers (§4.1). No default Leaflet pin PNG anywhere. */
import L from 'leaflet';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

// Lucide paths (stroke 1.5, currentColor) inlined because markers are plain HTML.
const MAP_PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';
const X_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

/** Titik pusat: registration-mark crosshair, 16px circle, accent 2px, surface centre dot, 4 ticks. Not animated. */
export function crosshairIcon(): L.DivIcon {
  const svg =
    '<svg class="mk-crosshair" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">' +
    '<g stroke="#FDFBF7" stroke-width="4" stroke-linecap="butt" fill="none"><circle cx="16" cy="16" r="7"/><path d="M16 1v6M16 25v6M1 16h6M25 16h6"/></g>' +
    '<g stroke="#1F6B45" stroke-width="2" fill="none"><circle cx="16" cy="16" r="7"/><path d="M16 1v6M16 25v6M1 16h6M25 16h6"/></g>' +
    '<circle cx="16" cy="16" r="3" fill="#FDFBF7"/></svg>';
  return L.divIcon({ className: 'mk', html: svg, iconSize: [32, 32], iconAnchor: [16, 16] });
}

/** Hasil pencarian: accent dot + surface ring, label chip to the right with a clear button. */
export function searchResultIcon(label: string, probe = false): L.DivIcon {
  const html =
    `<span class="mk-hit"></span><span class="mk-dot${probe ? ' is-probe' : ''}"></span>` +
    `<span class="mk-chip"><span class="mk-chip-label">${escapeHtml(label)}</span>` +
    `<button type="button" data-clear="true" aria-label="Hapus penanda">${X_SVG}</button></span>`;
  return L.divIcon({ className: 'mk', html, iconSize: [16, 16], iconAnchor: [8, 8] });
}

/** Landmark: 24px control-radius chip with a 16px MapPin in ink-2. */
export function landmarkIcon(active: boolean): L.DivIcon {
  const html = `<span class="mk-hit"></span><span class="mk-landmark${active ? ' is-active' : ''}">${MAP_PIN_SVG}</span>`;
  return L.divIcon({ className: 'mk', html, iconSize: [24, 24], iconAnchor: [12, 12] });
}

export function labelIcon(name: string, tone: 'dark' | 'light'): L.DivIcon {
  return L.divIcon({
    className: 'label-icon',
    html: `<span class="district-label tone-${tone}">${escapeHtml(name)}</span>`,
    iconSize: [0, 0],
  });
}

export function tooltipHtml(name: string, meta: string): string {
  return `<div class="tt-name">${escapeHtml(name)}</div><div class="tt-meta">${escapeHtml(meta)}</div>`;
}
