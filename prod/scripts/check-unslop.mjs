#!/usr/bin/env node
/**
 * Repository-wide `unslop` grep gate (DESIGN_SYSTEM.md §15-A).
 * Complements ESLint (which only sees TS/TSX literals) by scanning CSS too.
 * `© ® ™` are allowed: they are text-presentation symbols (Emoji_Presentation=No) and the
 * copyright sign is legally required in map attribution.
 * Usage: node scripts/check-unslop.mjs   (exit 1 on any violation)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(root, 'src');

const checks = [
  { id: 'A1', re: /gradient/i, msg: 'gradient' },
  { id: 'A2', re: /backdrop-|blur|drop-shadow|#4ADE80/i, msg: 'glow / blur / backdrop / drop-shadow' },
  { id: 'A3', re: /\p{Extended_Pictographic}/gu, msg: 'emoji', allow: /^[\u00A9\u00AE\u2122]$/ },
  { id: 'A5', re: /\buppercase\b|tracking-wide|text-transform:\s*uppercase/, msg: 'uppercase tracked label' },
  { id: 'A6', re: /font-bold|font-extrabold|font-black|\bitalic\b|font-style:\s*italic|font-weight:\s*(700|800|900|bold)/, msg: 'weight > 600 or italic' },
  { id: 'A7', re: /\[-?\d+(\.\d+)?px\]/, msg: 'arbitrary [..px] Tailwind value' },
  { id: 'A9', re: /animate-(pulse|ping|bounce|spin)|transition-all|hover:scale-/, msg: 'looping animation / transition-all / hover scale' },
  { id: 'TS', re: /:\s*any\b|<any>|as any\b/, msg: '`any` type', ext: ['.ts', '.tsx'] },
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(srcDir).filter((f) => /\.(tsx?|css)$/.test(f));
let failures = 0;
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const c of checks) {
      if (c.ext && !c.ext.some((e) => file.endsWith(e))) continue;
      const hit = c.allow
        ? [...line.matchAll(c.re)].some((m) => !c.allow.test(m[0]))
        : c.re.test(line);
      if (hit) {
        failures += 1;
        console.error(`${c.id}  ${relative(root, file)}:${i + 1}  ${c.msg}\n    ${line.trim()}`);
      }
    }
  });
}

if (failures > 0) {
  console.error(`\nunslop gate: ${failures} violation(s) in ${files.length} files`);
  process.exit(1);
}
console.log(`unslop gate: 0 violations in ${files.length} files`);
