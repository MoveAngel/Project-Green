#!/usr/bin/env bash
set -euo pipefail

# Deterministic, idempotent dev/ -> prod/ synchronization script for standalone Vercel deployment.
# Strictly WSL / Linux Bash. Uses rsync when available, with a zero-dependency Node.js
# content-aware mirror fallback providing identical --delete and preservation semantics.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_DIR="$ROOT_DIR/prod"

if ! command -v node >/dev/null 2>&1; then
  echo "[sync-prod] ERROR: node is required but not found in PATH." >&2
  exit 1
fi

for required_dir in "$ROOT_DIR/dev/shared" "$ROOT_DIR/dev/backend" "$ROOT_DIR/dev/deploy"; do
  if [[ ! -d "$required_dir" ]]; then
    echo "[sync-prod] ERROR: Required directory missing: $required_dir" >&2
    exit 1
  fi
done

if [[ -d "$ROOT_DIR/dev/frontend" && -f "$ROOT_DIR/dev/frontend/package.json" ]]; then
  FRONTEND_SRC="$ROOT_DIR/dev/frontend"
elif [[ -d "$ROOT_DIR/frontend" && -f "$ROOT_DIR/frontend/package.json" ]]; then
  echo "[sync-prod] WARN: dev/frontend not yet migrated; temporarily reading frontend from $ROOT_DIR/frontend"
  FRONTEND_SRC="$ROOT_DIR/frontend"
else
  echo "[sync-prod] ERROR: Neither dev/frontend nor frontend contains package.json." >&2
  exit 1
fi

mkdir -p "$PROD_DIR" "$PROD_DIR/shared/src" "$PROD_DIR/server/src" "$PROD_DIR/server/data" "$PROD_DIR/api"

MIRROR_TRANSFERRED=0
MIRROR_DELETED=0
MIRROR_SKIPPED=0

if command -v rsync >/dev/null 2>&1; then
  SYNC_ENGINE="rsync"
  echo "[sync-prod] Sync engine: rsync"

  run_rsync() {
    local out
    out="$(rsync -a --delete --itemize-changes "$@")"
    if [[ -n "$out" ]]; then
      while IFS= read -r line; do
        [[ -z "$line" ]] && continue
        if [[ "$line" == \*deleting* ]]; then
          MIRROR_DELETED=$((MIRROR_DELETED + 1))
        elif [[ "${line:0:2}" == ">f" || "${line:0:2}" == "<f" || "${line:0:2}" == "cf" ]]; then
          MIRROR_TRANSFERRED=$((MIRROR_TRANSFERRED + 1))
        fi
      done <<< "$out"
    fi
  }

  # 1. Frontend & static assets (preserve .vercel, node_modules, dist, .env*, generated manifests, and backend/deploy subtrees)
  run_rsync \
    --exclude='.vercel' \
    --exclude='.vercel/**' \
    --exclude='node_modules' \
    --exclude='node_modules/**' \
    --exclude='dist' \
    --exclude='dist/**' \
    --exclude='.env' \
    --exclude='.env.*' \
    --exclude='shared' \
    --exclude='shared/**' \
    --exclude='api' \
    --exclude='api/**' \
    --exclude='server' \
    --exclude='server/**' \
    --exclude='vercel.json' \
    --exclude='tsconfig.api.json' \
    --exclude='vite.config.ts' \
    --exclude='tsconfig.json' \
    --exclude='package.json' \
    --exclude='package-lock.json' \
    --exclude='scripts/optimize-images.mjs' \
    --exclude='*.md' \
    "$FRONTEND_SRC/" "$PROD_DIR/"

  # 2. Shared domain package source
  run_rsync "$ROOT_DIR/dev/shared/src/" "$PROD_DIR/shared/src/"

  # 3. Backend canonical GeoJSON/JSON datasets (11 files bundled into Serverless Function)
  run_rsync "$ROOT_DIR/dev/backend/data/" "$PROD_DIR/server/data/"

  # 4. Vercel configuration & Serverless Function entrypoints
  run_rsync "$ROOT_DIR/dev/deploy/vercel.json" "$PROD_DIR/vercel.json"
  run_rsync "$ROOT_DIR/dev/deploy/tsconfig.api.json" "$PROD_DIR/tsconfig.api.json"
  run_rsync "$ROOT_DIR/dev/deploy/api/" "$PROD_DIR/api/"
else
  SYNC_ENGINE="node-fs-mirror"
  echo "[sync-prod] Sync engine: node-fs-mirror (rsync not installed)"

  MIRROR_STATS="$(node - "$ROOT_DIR" "$FRONTEND_SRC" "$PROD_DIR" <<'NODE_MIRROR'
const fs = require('node:fs');
const path = require('node:path');

const [rootDir, frontendSrc, prodDir] = process.argv.slice(2);
const stats = { transferred: 0, deleted: 0, skipped: 0 };

function matchesRule(relPosix, name, rules) {
  for (const rule of rules) {
    if (typeof rule === 'string') {
      if (relPosix === rule || relPosix.startsWith(rule + '/')) return true;
    } else if (rule instanceof RegExp) {
      if (rule.test(relPosix) || rule.test(name)) return true;
    }
  }
  return false;
}

function copyIfChanged(srcPath, dstPath) {
  const srcStat = fs.statSync(srcPath);
  if (fs.existsSync(dstPath)) {
    const dstStat = fs.lstatSync(dstPath);
    if (dstStat.isDirectory() || dstStat.isSymbolicLink()) {
      fs.rmSync(dstPath, { recursive: true, force: true });
    } else if (dstStat.size === srcStat.size) {
      const srcBuf = fs.readFileSync(srcPath);
      const dstBuf = fs.readFileSync(dstPath);
      if (srcBuf.equals(dstBuf)) {
        stats.skipped += 1;
        return;
      }
    }
  }
  fs.copyFileSync(srcPath, dstPath);
  fs.utimesSync(dstPath, srcStat.atime, srcStat.mtime);
  stats.transferred += 1;
}

function mirrorDir(srcRoot, dstRoot, { preserve = [], exclude = [] } = {}) {
  fs.mkdirSync(dstRoot, { recursive: true });

  function syncSubdir(relDir) {
    const srcDir = relDir ? path.join(srcRoot, relDir) : srcRoot;
    const dstDir = relDir ? path.join(dstRoot, relDir) : dstRoot;
    fs.mkdirSync(dstDir, { recursive: true });

    const srcEntries = new Map();
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const relPosix = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (matchesRule(relPosix, entry.name, preserve)) continue;
      if (matchesRule(relPosix, entry.name, exclude)) continue;
      srcEntries.set(entry.name, { entry, relPosix });
    }

    // Delete stale destination entries not present in source (except preserved entries)
    for (const entry of fs.readdirSync(dstDir, { withFileTypes: true })) {
      const relPosix = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (matchesRule(relPosix, entry.name, preserve)) continue;
      if (!srcEntries.has(entry.name)) {
        fs.rmSync(path.join(dstDir, entry.name), { recursive: true, force: true });
        stats.deleted += 1;
      }
    }

    // Copy or recurse
    for (const [name, { entry, relPosix }] of srcEntries.entries()) {
      const srcPath = path.join(srcDir, name);
      const dstPath = path.join(dstDir, name);
      if (entry.isDirectory()) {
        if (fs.existsSync(dstPath) && !fs.statSync(dstPath).isDirectory()) {
          fs.rmSync(dstPath, { force: true });
        }
        syncSubdir(relPosix);
      } else {
        copyIfChanged(srcPath, dstPath);
      }
    }
  }

  syncSubdir('');
}

// 1. Frontend & static assets (vite.config.ts, tsconfig.json, package.json are generated idempotently in step 5)
mirrorDir(frontendSrc, prodDir, {
  preserve: [
    '.vercel',
    'node_modules',
    'dist',
    '.env',
    /^\.env\..+$/,
    'shared',
    'api',
    'server',
    'vercel.json',
    'tsconfig.api.json',
    'vite.config.ts',
    'tsconfig.json',
    'package.json',
  ],
  exclude: [
    'package-lock.json',
    'scripts/optimize-images.mjs',
    /\.md$/i,
  ],
});

// 2. Shared domain package source
mirrorDir(path.join(rootDir, 'dev/shared/src'), path.join(prodDir, 'shared/src'));

// 3. Backend canonical GeoJSON/JSON datasets
mirrorDir(path.join(rootDir, 'dev/backend/data'), path.join(prodDir, 'server/data'));

// 4. Vercel templates & Serverless Function entrypoints
copyIfChanged(path.join(rootDir, 'dev/deploy/vercel.json'), path.join(prodDir, 'vercel.json'));
copyIfChanged(
  path.join(rootDir, 'dev/deploy/tsconfig.api.json'),
  path.join(prodDir, 'tsconfig.api.json'),
);
mirrorDir(path.join(rootDir, 'dev/deploy/api'), path.join(prodDir, 'api'));

process.stdout.write(`${stats.transferred} ${stats.deleted} ${stats.skipped}`);
NODE_MIRROR
)"
  read -r MIRROR_TRANSFERRED MIRROR_DELETED MIRROR_SKIPPED <<< "$MIRROR_STATS"
fi

# 5. Deterministic, idempotent standalone transforms (backend src mirror + manifests) & integrity assertions
node - "$ROOT_DIR" "$FRONTEND_SRC" "$PROD_DIR" "$SYNC_ENGINE" "$MIRROR_TRANSFERRED" "$MIRROR_DELETED" "$MIRROR_SKIPPED" <<'NODE_REWRITE'
const fs = require('node:fs');
const path = require('node:path');

const [
  rootDir,
  frontendSrc,
  prodDir,
  syncEngine,
  mirrorTransferredRaw,
  mirrorDeletedRaw,
  mirrorSkippedRaw,
] = process.argv.slice(2);

let transferred = Number(mirrorTransferredRaw) || 0;
let deleted = Number(mirrorDeletedRaw) || 0;
let skipped = Number(mirrorSkippedRaw) || 0;

function writeIfChanged(dstPath, content) {
  const nextBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  if (fs.existsSync(dstPath)) {
    const dstStat = fs.lstatSync(dstPath);
    if (dstStat.isDirectory() || dstStat.isSymbolicLink()) {
      fs.rmSync(dstPath, { recursive: true, force: true });
    } else if (dstStat.size === nextBuf.length) {
      const existingBuf = fs.readFileSync(dstPath);
      if (existingBuf.equals(nextBuf)) {
        skipped += 1;
        return false;
      }
    }
  }
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  fs.writeFileSync(dstPath, nextBuf);
  transferred += 1;
  return true;
}

function walkTsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

function sortKeys(obj) {
  return Object.fromEntries(
    Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)),
  );
}

// 5a. Transform dev/frontend/vite.config.ts -> prod/vite.config.ts
const rawViteConfig = fs.readFileSync(path.join(frontendSrc, 'vite.config.ts'), 'utf8');
const prodViteConfig = rawViteConfig
  .replace(/\.\.\/packages\/shared\/src/g, './shared/src')
  .replace(/\.\.\/shared\/src/g, './shared/src')
  .replace(/^[ \t]*fs:\s*\{\s*allow:\s*\['\.\.'\]\s*\},?\r?\n/gm, '');
writeIfChanged(path.join(prodDir, 'vite.config.ts'), prodViteConfig);

// 5b. Transform dev/frontend/tsconfig.json -> prod/tsconfig.json
const rawTsConfig = fs.readFileSync(path.join(frontendSrc, 'tsconfig.json'), 'utf8');
const tsConfig = JSON.parse(rawTsConfig);
if (tsConfig.compilerOptions && tsConfig.compilerOptions.paths) {
  for (const [alias, targets] of Object.entries(tsConfig.compilerOptions.paths)) {
    if (Array.isArray(targets)) {
      tsConfig.compilerOptions.paths[alias] = targets.map((t) =>
        t
          .replace(/^\.\.\/packages\/shared\/src/, './shared/src')
          .replace(/^\.\.\/shared\/src/, './shared/src'),
      );
    }
  }
}
const existingExclude = Array.isArray(tsConfig.exclude) ? tsConfig.exclude : [];
tsConfig.exclude = Array.from(new Set([...existingExclude, 'api', 'server', 'dist']));
writeIfChanged(path.join(prodDir, 'tsconfig.json'), `${JSON.stringify(tsConfig, null, 2)}\n`);

// 5c. Mirror & transform dev/backend/src -> prod/server/src (excluding __tests__ and server.ts)
const backendSrcDir = path.join(rootDir, 'dev/backend/src');
const serverSrcDir = path.join(prodDir, 'server/src');
const backendExcludes = new Set(['__tests__', 'server.ts']);
let sharedRewriteFiles = 0;

function mirrorBackendSubdir(relDir) {
  const srcDir = relDir ? path.join(backendSrcDir, relDir) : backendSrcDir;
  const dstDir = relDir ? path.join(serverSrcDir, relDir) : serverSrcDir;
  fs.mkdirSync(dstDir, { recursive: true });

  const srcEntries = new Map();
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const relPosix = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (backendExcludes.has(entry.name) || backendExcludes.has(relPosix)) continue;
    srcEntries.set(entry.name, { entry, relPosix });
  }

  // Delete stale files/dirs in prod/server/src
  for (const entry of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (!srcEntries.has(entry.name)) {
      fs.rmSync(path.join(dstDir, entry.name), { recursive: true, force: true });
      deleted += 1;
    }
  }

  for (const [name, { entry, relPosix }] of srcEntries.entries()) {
    const srcPath = path.join(srcDir, name);
    const dstPath = path.join(dstDir, name);
    if (entry.isDirectory()) {
      if (fs.existsSync(dstPath) && !fs.statSync(dstPath).isDirectory()) {
        fs.rmSync(dstPath, { force: true });
      }
      mirrorBackendSubdir(relPosix);
    } else if (name.endsWith('.ts')) {
      const original = fs.readFileSync(srcPath, 'utf8');
      let transformed = original;
      if (original.includes('@gis-bogor/shared')) {
        const relFromProd = `server/src/${relPosix}`;
        let relToSharedIndex = path.posix.relative(
          path.posix.dirname(relFromProd),
          'shared/src/index.js',
        );
        if (!relToSharedIndex.startsWith('.')) {
          relToSharedIndex = `./${relToSharedIndex}`;
        }
        const relToSharedDir = path.posix.dirname(relToSharedIndex);
        transformed = original
          .replace(/(['"])@gis-bogor\/shared\1/g, `$1${relToSharedIndex}$1`)
          .replace(/(['"])@gis-bogor\/shared\/([^'"]+)\1/g, `$1${relToSharedDir}/$2$1`);
        if (transformed !== original) {
          sharedRewriteFiles += 1;
        }
      }
      writeIfChanged(dstPath, transformed);
    } else {
      writeIfChanged(dstPath, fs.readFileSync(srcPath));
    }
  }
}

mirrorBackendSubdir('');

// 5d. Build standalone merged prod/package.json
const frontendPkg = JSON.parse(
  fs.readFileSync(path.join(frontendSrc, 'package.json'), 'utf8'),
);
const sharedPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'dev/shared/package.json'), 'utf8'),
);
const backendPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'dev/backend/package.json'), 'utf8'),
);

const backendRuntimeDeps = [
  'fastify',
  '@fastify/compress',
  '@fastify/cors',
  '@fastify/helmet',
  '@fastify/rate-limit',
];

const mergedDeps = { ...(frontendPkg.dependencies || {}) };
if (sharedPkg.dependencies && sharedPkg.dependencies.zod) {
  mergedDeps.zod = sharedPkg.dependencies.zod;
} else if (backendPkg.dependencies && backendPkg.dependencies.zod) {
  mergedDeps.zod = backendPkg.dependencies.zod;
}
for (const dep of backendRuntimeDeps) {
  if (backendPkg.dependencies && backendPkg.dependencies[dep]) {
    mergedDeps[dep] = backendPkg.dependencies[dep];
  }
}

const mergedDevDeps = { ...(frontendPkg.devDependencies || {}) };
if (!mergedDevDeps['@types/geojson'] && sharedPkg.dependencies && sharedPkg.dependencies['@types/geojson']) {
  mergedDevDeps['@types/geojson'] = sharedPkg.dependencies['@types/geojson'];
}
if (!mergedDevDeps['@types/node'] && backendPkg.devDependencies && backendPkg.devDependencies['@types/node']) {
  mergedDevDeps['@types/node'] = backendPkg.devDependencies['@types/node'];
}
mergedDevDeps['@vercel/node'] = mergedDevDeps['@vercel/node'] || '^5.1.0';

const mergedScripts = { ...(frontendPkg.scripts || {}) };
delete mergedScripts['optimize:images'];
mergedScripts.build = 'tsc --noEmit -p tsconfig.json && vite build';
mergedScripts['typecheck:api'] = 'tsc --noEmit -p tsconfig.api.json';

const prodPkg = {
  ...frontendPkg,
  name: 'gis-bogor-prod',
  private: true,
  type: 'module',
  scripts: mergedScripts,
  dependencies: sortKeys(mergedDeps),
  devDependencies: sortKeys(mergedDevDeps),
};

writeIfChanged(path.join(prodDir, 'package.json'), `${JSON.stringify(prodPkg, null, 2)}\n`);

// 6. Post-sync integrity assertions
const failures = [];

function assertNonEmptyFile(relPath) {
  const full = path.join(prodDir, relPath);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    failures.push(`Missing or empty required file: prod/${relPath}`);
  }
}

const requiredPublicData = [
  'basemaps.json',
  'boundaries.geojson',
  'enclave-kota-bogor.geojson',
  'kabupaten.geojson',
  'kecamatan.geojson',
  'landmarks.geojson',
  'live-poi-fallback.json',
  'meta.json',
  'regions.json',
  'silhouettes.json',
  'statistics.json',
];
for (const file of requiredPublicData) {
  assertNonEmptyFile(`public/data/${file}`);
}

const requiredServerData = [
  'basemaps.json',
  'boundaries.geojson',
  'enclave-kota-bogor.geojson',
  'kabupaten.geojson',
  'kecamatan-metadata.json',
  'kecamatan.geojson',
  'landmarks.geojson',
  'live-poi-fallback.json',
  'region-meta.json',
  'silhouettes.json',
  'statistics.json',
];
for (const file of requiredServerData) {
  assertNonEmptyFile(`server/data/${file}`);
}

const requiredImages = [
  'logonih-40.webp',
  'logonih-40.png',
  'pakansari.webp',
  'puncak.webp',
  'sentul.webp',
];
for (const file of requiredImages) {
  assertNonEmptyFile(`public/images/${file}`);
}

for (const file of [
  'api/index.ts',
  'vercel.json',
  'tsconfig.api.json',
  'tsconfig.json',
  'vite.config.ts',
  'package.json',
  'shared/src/index.ts',
  'server/src/app.ts',
]) {
  assertNonEmptyFile(file);
}

// Ensure forbidden dev/test artifacts are absent from prod/
for (const forbidden of ['server/src/__tests__', 'server/src/server.ts', 'scripts/optimize-images.mjs']) {
  if (fs.existsSync(path.join(prodDir, forbidden))) {
    failures.push(`Forbidden dev/test path leaked into prod/: prod/${forbidden}`);
  }
}

// Ensure zero forbidden relative or workspace leaks remain
for (const checkFile of ['vite.config.ts', 'tsconfig.json', 'package.json']) {
  const content = fs.readFileSync(path.join(prodDir, checkFile), 'utf8');
  for (const needle of ['../shared', '../packages/shared', 'webgis/']) {
    if (content.includes(needle)) {
      failures.push(`Found forbidden reference "${needle}" in prod/${checkFile}`);
    }
  }
}

for (const dir of ['server/src', 'api']) {
  for (const filePath of walkTsFiles(path.join(prodDir, dir))) {
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.includes('@gis-bogor/shared')) {
      const rel = path.relative(prodDir, filePath).split(path.sep).join('/');
      failures.push(`Unrewritten "@gis-bogor/shared" import in prod/${rel}`);
    }
  }
}

if (failures.length > 0) {
  console.error('[sync-prod] Integrity assertions FAILED:');
  for (const f of failures) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
}

console.log(
  `[sync-prod] OK (${syncEngine}): ${transferred} transferred, ${deleted} deleted, ${skipped} up-to-date ` +
    `(frontend=${path.relative(rootDir, frontendSrc)}, ${sharedRewriteFiles} shared-import rewrites, ` +
    `11 public/data + 11 server/data datasets, Vercel api/index.ts).`,
);
NODE_REWRITE
