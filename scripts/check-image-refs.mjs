#!/usr/bin/env node
/**
 * Guard against broken image references in the static site.
 *
 * Fails (exit 1) when:
 *  - an <img src>/poster/srcset/content image points to a local /assets path that does not exist
 *  - a reference still uses a decommissioned directory (/products/selected, /images/capacities-*, /images/shipping-support)
 *  - a reference still points at a decommissioned host (huahanggifts.com)
 *
 * Usage: node scripts/check-image-refs.mjs
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';

const ROOT = process.cwd();
const IMAGE_EXT = /\.(webp|jpe?g|png|gif|svg|avif|mp4|webm)$/i;
const LEGACY_DIRS = ['/products/selected/', '/images/capacities-2026', '/images/shipping-support/'];
const LEGACY_HOSTS = ['huahanggifts.com'];
const SKIP_DIRS = new Set(['node_modules', '.git', '.github']);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) walk(full, out);
    } else if (extname(entry).toLowerCase() === '.html') {
      out.push(full);
    }
  }
  return out;
}

const referenced = /(?:(?:src|poster|content)\s*=\s*["']|https:\/\/(?:www\.)?jingyueglass\.com)(\/assets\/[^"'\s),]+)/gi;

const brokenAssets = [];
const legacyRefs = [];
let checked = 0;

for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const text = readFileSync(file, 'utf8');

  for (const dir of LEGACY_DIRS) {
    if (text.includes(dir)) legacyRefs.push(`${rel} -> ${dir}`);
  }
  for (const host of LEGACY_HOSTS) {
    if (text.includes(host)) legacyRefs.push(`${rel} -> ${host}`);
  }

  for (const match of text.matchAll(referenced)) {
    const path = match[1].split('?')[0];
    if (!IMAGE_EXT.test(path)) continue;
    checked += 1;
    const diskPath = join(ROOT, path.replace(/^\//, '').split('/').join(sep));
    if (!existsSync(diskPath)) brokenAssets.push(`${rel} -> ${path}`);
  }
}

console.log(`checked ${checked} local image references in HTML`);

if (legacyRefs.length) {
  console.error(`\nFAIL: ${legacyRefs.length} reference(s) still use a decommissioned image host or directory:`);
  for (const item of legacyRefs.slice(0, 50)) console.error(`  ${item}`);
}

if (brokenAssets.length) {
  console.error(`\nFAIL: ${brokenAssets.length} image reference(s) point to missing files under /assets:`);
  for (const item of brokenAssets.slice(0, 50)) console.error(`  ${item}`);
}

if (legacyRefs.length || brokenAssets.length) {
  process.exit(1);
}

console.log('PASS: every referenced image resolves to an existing local asset.');
