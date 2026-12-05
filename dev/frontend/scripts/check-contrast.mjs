#!/usr/bin/env node
/**
 * WCAG 2.1 contrast verification for every pair listed in DESIGN_SYSTEM.md §3.1
 * (§16-Q7). Fails (exit 1) when a pair falls below its required minimum, and
 * warns when the measured ratio drifts more than 0.05 from the documented value.
 *
 * Usage: node scripts/check-contrast.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// §3.1 hex values (source of truth for the spec)
const HEX = {
  canvas: '#F6F4EE',
  surface: '#FDFBF7',
  raised: '#EFEBE2',
  sunken: '#E7E2D6',
  'control-border': '#8F8677',
  'ink-1': '#1F1B16',
  'ink-2': '#5E554A',
  'ink-3': '#6F665A',
  accent: '#1F6B45',
  'accent-hover': '#164F33',
  'accent-tint': '#E5EEE6',
  ochre: '#E0B040',
  'ochre-ink': '#7A5710',
  positive: '#15803D',
  negative: '#B42318',
  white: '#FFFFFF',
  'zone-barat': '#2A7F9E',
  'zone-timur': '#B8721A',
  'zone-selatan': '#5B8C3A',
  'zone-tengah': '#A5483A',
  'zone-utara': '#7A808A',
};

// [foreground, background, documented ratio, required minimum, note]
const PAIRS = [
  ['ink-1', 'canvas', 15.57, 4.5, 'AAA body'],
  ['ink-2', 'canvas', 6.64, 4.5, 'AA'],
  ['ink-3', 'canvas', 5.13, 4.5, 'AA meta'],
  ['ink-3', 'surface', 5.46, 4.5, 'AA meta'],
  ['ink-3', 'raised', 4.74, 4.5, 'AA meta'],
  ['white', 'accent', 6.47, 4.5, 'AA'],
  ['accent', 'surface', 6.26, 4.5, 'AA text'],
  ['accent', 'canvas', 5.88, 4.5, 'AA text'],
  ['accent', 'raised', 5.44, 4.5, 'AA text'],
  ['white', 'accent-hover', 9.54, 7, 'AAA'],
  ['ink-1', 'ochre', 8.52, 7, 'AAA'],
  ['ochre-ink', 'surface', 6.35, 4.5, 'AA'],
  ['positive', 'surface', 4.85, 4.5, 'AA'],
  ['negative', 'surface', 6.36, 4.5, 'AA'],
  ['control-border', 'surface', 3.48, 3, 'UI component (1.4.11)'],
  ['zone-barat', 'surface', 4.39, 3, 'graphic'],
  ['zone-tengah', 'surface', 5.66, 3, 'graphic'],
  ['zone-timur', 'surface', 3.72, 3, 'graphic'],
  ['zone-selatan', 'surface', 3.86, 3, 'graphic'],
  ['zone-utara', 'surface', 3.85, 3, 'graphic'],
];

function channel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function luminance(hex) {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Guard: tokens.css must carry the same channels as the §3.1 hex table.
function verifyTokensCss() {
  const css = readFileSync(fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)), 'utf8');
  const problems = [];
  for (const [name, hex] of Object.entries(HEX)) {
    if (name === 'white') continue;
    const m = css.match(new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+);`));
    if (!m) { problems.push(`--${name} missing in tokens.css`); continue; }
    const n = hex.replace('#', '');
    const expected = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
    const actual = m.slice(1, 4).map(Number);
    if (expected.some((v, i) => v !== actual[i])) {
      problems.push(`--${name}: tokens.css ${actual.join(' ')} ≠ spec ${expected.join(' ')}`);
    }
  }
  return problems;
}

let failed = 0;
let drift = 0;
console.log('WCAG 2.1 contrast · DESIGN_SYSTEM.md §3.1\n');
console.log('pair'.padEnd(34) + 'measured  documented  minimum  result');
for (const [fg, bg, documented, min, note] of PAIRS) {
  const r = ratio(HEX[fg], HEX[bg]);
  const ok = r >= min;
  const drifted = Math.abs(r - documented) > 0.05;
  if (!ok) failed += 1;
  if (drifted) drift += 1;
  console.log(
    `${`${fg} on ${bg}`.padEnd(34)}${r.toFixed(2).padStart(8)}  ${documented.toFixed(2).padStart(10)}  ${min
      .toFixed(1)
      .padStart(7)}  ${ok ? 'pass' : 'FAIL'}${drifted ? ' (drift)' : ''}  ${note}`,
  );
}

const tokenProblems = verifyTokensCss();
for (const p of tokenProblems) console.error(`token mismatch: ${p}`);

console.log(`\n${PAIRS.length - failed}/${PAIRS.length} pairs pass${drift ? `, ${drift} documented value(s) drift > 0.05` : ''}`);
if (failed > 0 || tokenProblems.length > 0) process.exit(1);
