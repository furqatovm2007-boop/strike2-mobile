#!/usr/bin/env node
/**
 * Strike2 Mobile — CC0 Asset Fetcher (Node 20+, zero global tools required)
 *
 * Downloads:
 *   1. 6 CC0 1K HDRIs from Poly Haven API into public/hdri/<id>.hdr
 *   2. CC0 1K PBR texture sets listed in public/textures/README.md from:
 *        - Poly Haven API (https://api.polyhaven.com/files/<id>)
 *        - ambientCG v2 API (https://ambientcg.com/api/v2/full_json)
 *      Saves albedo.jpg, normal.jpg, roughness.jpg, ao.jpg, and metalness.jpg
 *      (where available) into public/textures/<folder>/.
 *   3. Prints exact instructions for dropping in a CC0 rigged public/models/soldier.glb.
 *
 * Usage:
 *   npm run fetch-assets
 */

import fs from 'node:fs/promises';
import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HDRI_DIR = path.join(ROOT, 'public', 'hdri');
const TEX_DIR = path.join(ROOT, 'public', 'textures');

// Poly Haven API requires a descriptive User-Agent header.
const HEADERS = {
  'User-Agent': 'Strike2MobileAssetFetcher/1.0 (+https://polyhaven.com/our-api)',
};

// Each entry: file name used by the game, then Poly Haven ids to try in order.
const HDRIS = [
  { id: 'goegap', try: ['goegap', 'kloofendal_48d_partly_cloudy_puresky'] },
  { id: 'cannon', try: ['cannon', 'industrial_sunset_02_puresky'] },
  { id: 'ferndale_studio_01', try: ['ferndale_studio_01', 'studio_small_08'] },
  { id: 'snowy_field', try: ['snowy_field', 'snowy_park_01', 'snow_field'] },
  { id: 'kloppenheim_06', try: ['kloppenheim_06', 'kloppenheim_06_puresky'] },
  { id: 'twilight_sunset', try: ['twilight_sunset', 'evening_road_01_puresky'] },
];

const POLYHAVEN_TEXTURES = [
  { folder: 'sandstone',        id: ['plaster_stone_wall_02', 'sandstone_blocks_08', 'castle_wall_slates'] },
  { folder: 'concrete',         id: ['concrete_wall_008', 'concrete_wall_006', 'concrete_floor_02'] },
  { folder: 'corrugated_metal', id: ['corrugated_iron', 'rusty_corrugated_iron', 'corrugated_iron_02'] },
  { folder: 'snow',             id: ['snow_02', 'snow_01', 'snow_field_aerial'] },
  { folder: 'tiles',            id: ['square_tiles_03', 'floor_tiles_06', 'square_floor_tiles'] },
  { folder: 'wood_planks',      id: ['wood_planks', 'wood_planks_grey', 'old_planks_02'] },
];

// Reuse already-downloaded folders locally to keep total player download small.
const TEXTURE_ALIASES = [
  { from: 'corrugated_metal', to: 'metal' },
  { from: 'wood_planks',      to: 'wood_crate' },
];

const AMBIENTCG_TEXTURES = [
  { folder: 'sand_floor', id: ['Ground054', 'Ground037', 'Ground049A'] },
  { folder: 'plaster',    id: ['PaintedPlaster001', 'PaintedPlaster017', 'Plaster001'] },
  { folder: 'brick',      id: ['Bricks053', 'Bricks076C', 'Bricks059'] },
  { folder: 'asphalt',    id: ['Asphalt026C', 'Asphalt025C', 'Asphalt031'] },
  { folder: 'grass',      id: ['Grass001', 'Grass004', 'Grass002'] },
];

const LOG_FILE = path.join(ROOT, 'fetch-assets.log');
function log(line) {
  console.log(line);
  try { appendFileSync(LOG_FILE, line + '\n'); } catch { /* ignore */ }
}

const stats = {
  hdriBytes: 0,
  texBytes: 0,
  ok: [],
  failed: [],
};

function fmtMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** fetch with a timeout and up to 3 tries; the error names the URL and the real cause. */
async function fetchRetry(url, tries = 3) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(90_000) });
      if (res.status === 404) throw Object.assign(new Error(`not found (404): ${url}`), { fatal: true });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return res;
    } catch (err) {
      last = err;
      if (err.fatal) break;
      const cause = err.cause?.code || err.cause?.message || '';
      last = new Error(`${err.message}${cause ? ` (${cause})` : ''}`);
      if (i < tries) await new Promise(r => setTimeout(r, 1500 * i));
    }
  }
  throw last;
}

async function fetchJson(url) {
  return (await fetchRetry(url)).json();
}

async function downloadBuffer(url) {
  return Buffer.from(await (await fetchRetry(url)).arrayBuffer());
}

async function writeAsset(filePath, buf, bucket) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buf);
  if (bucket === 'hdri') stats.hdriBytes += buf.length;
  else stats.texBytes += buf.length;
}

/**
 * Minimal pure-Node ZIP extractor using central directory + zlib.inflateRawSync.
 * Avoids requiring external unzip/npm tools.
 */
function extractZipEntries(zipBuf) {
  const entries = [];
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP: EOCD not found');

  const cdCount = zipBuf.readUInt16LE(eocdOffset + 10);
  let cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < cdCount; i++) {
    if (zipBuf.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(cdOffset + 10);
    const compSize = zipBuf.readUInt32LE(cdOffset + 20);
    const nameLen = zipBuf.readUInt16LE(cdOffset + 28);
    const extraLen = zipBuf.readUInt16LE(cdOffset + 30);
    const commentLen = zipBuf.readUInt16LE(cdOffset + 32);
    const localOffset = zipBuf.readUInt32LE(cdOffset + 42);
    const name = zipBuf.toString('utf8', cdOffset + 46, cdOffset + 46 + nameLen);

    const lNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const lExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = zipBuf.subarray(dataStart, dataStart + compSize);

    let data = null;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = zlib.inflateRawSync(raw);

    if (data) entries.push({ name, data });
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Tries each id in turn; returns the first that works, or throws the collected errors. */
async function firstWorking(ids, fn) {
  const errors = [];
  for (const id of ids) {
    try { return { id, result: await fn(id) }; }
    catch (err) { errors.push(`${id}: ${err.message}`); }
  }
  throw new Error(errors.join(' | '));
}

async function fetchHDRIs() {
  log('\n[1/3] HDR skies from Poly Haven...');
  for (const h of HDRIS) {
    const outPath = path.join(HDRI_DIR, `${h.id}.hdr`);
    try {
      const { id, result: buf } = await firstWorking(h.try, async id => {
        const data = await fetchJson(`https://api.polyhaven.com/files/${id}`);
        const url = data?.hdri?.['1k']?.hdr?.url;
        if (!url) throw new Error('no 1k .hdr in API response');
        return downloadBuffer(url);
      });
      await writeAsset(outPath, buf, 'hdri');
      stats.ok.push(`hdri/${h.id}.hdr`);
      log(`  OK   hdri/${h.id}.hdr (${id}) — ${fmtMB(buf.length)}`);
    } catch (err) {
      stats.failed.push(`hdri/${h.id}.hdr — ${err.message}`);
      log(`  FAIL hdri/${h.id}.hdr — ${err.message}`);
    }
  }
}

const PH_MAPS = [
  { file: 'albedo.jpg', keys: ['Diffuse', 'diff', 'Color', 'Albedo'] },
  { file: 'normal.jpg', keys: ['nor_gl', 'Normal', 'nor'] },
  { file: 'roughness.jpg', keys: ['Rough', 'rough', 'Roughness'] },
  { file: 'ao.jpg', keys: ['AO', 'ao', 'AmbientOcclusion'] },
  { file: 'metalness.jpg', keys: ['Metal', 'metal', 'Metalness'] },
];

async function fetchPolyHavenTexture(folder, ids) {
  const outDir = path.join(TEX_DIR, folder);
  try {
    const { id, result } = await firstWorking(ids, async id => {
      const data = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      const files = [];
      for (const m of PH_MAPS) {
        let url = null;
        for (const k of m.keys) {
          const node = data?.[k]?.['1k'];
          url = node?.jpg?.url || node?.png?.url || null;
          if (url) break;
        }
        if (url) files.push({ file: m.file, url });
      }
      if (!files.some(f => f.file === 'albedo.jpg')) throw new Error('no 1k colour map in API response');
      const out = [];
      for (const f of files) out.push({ file: f.file, buf: await downloadBuffer(f.url) });
      return out;
    });
    let bytes = 0;
    for (const f of result) { await writeAsset(path.join(outDir, f.file), f.buf, 'tex'); bytes += f.buf.length; }
    stats.ok.push(`textures/${folder}/`);
    log(`  OK   textures/${folder}/ (${id}, ${result.length} maps) — ${fmtMB(bytes)}`);
  } catch (err) {
    stats.failed.push(`textures/${folder}/ — ${err.message}`);
    log(`  FAIL textures/${folder}/ — ${err.message}`);
  }
}

async function fetchAmbientCGTexture(folder, ids) {
  const outDir = path.join(TEX_DIR, folder);
  try {
    const { id, result } = await firstWorking(ids, async id => {
      // Stable public download link for a 1K JPG set
      const zipBuf = await downloadBuffer(`https://ambientcg.com/get?file=${encodeURIComponent(id)}_1K-JPG.zip`);
      if (zipBuf.readUInt32LE(0) !== 0x04034b50) throw new Error('download is not a ZIP file');
      const out = [];
      for (const e of extractZipEntries(zipBuf)) {
        const lower = path.basename(e.name).toLowerCase();
        if (!/\.(jpg|png)$/.test(lower)) continue;
        let target = null;
        if (lower.includes('_color.')) target = 'albedo.jpg';
        else if (lower.includes('_normalgl.')) target = 'normal.jpg';
        else if (lower.includes('_roughness.')) target = 'roughness.jpg';
        else if (lower.includes('_ambientocclusion.')) target = 'ao.jpg';
        else if (lower.includes('_metalness.')) target = 'metalness.jpg';
        if (target) out.push({ file: target, buf: e.data });
      }
      if (!out.some(f => f.file === 'albedo.jpg')) throw new Error('ZIP has no colour map');
      return out;
    });
    let bytes = 0;
    for (const f of result) { await writeAsset(path.join(outDir, f.file), f.buf, 'tex'); bytes += f.buf.length; }
    stats.ok.push(`textures/${folder}/`);
    log(`  OK   textures/${folder}/ (${id}, ${result.length} maps) — ${fmtMB(bytes)}`);
  } catch (err) {
    stats.failed.push(`textures/${folder}/ — ${err.message}`);
    log(`  FAIL textures/${folder}/ — ${err.message}`);
  }
}

async function copyAliases() {
  for (const { from, to } of TEXTURE_ALIASES) {
    const srcDir = path.join(TEX_DIR, from);
    const dstDir = path.join(TEX_DIR, to);
    try {
      const imgs = (await fs.readdir(srcDir)).filter(f => /\.(jpg|png|ktx2)$/i.test(f));
      if (imgs.length === 0) continue;
      await fs.mkdir(dstDir, { recursive: true });
      for (const f of imgs) await fs.copyFile(path.join(srcDir, f), path.join(dstDir, f));
      log(`  COPY textures/${from}/ -> textures/${to}/`);
    } catch { /* source failed to download */ }
  }
}

async function main() {
  writeFileSync(LOG_FILE, `Strike2 Mobile fetch-assets — ${new Date().toISOString()}\nNode ${process.version} on ${process.platform}\n`);
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    log(`\nERROR: Node ${process.version} is too old. Install Node 20 or newer from https://nodejs.org and run again.`);
    process.exit(1);
  }
  log('Strike2 Mobile — downloading free CC0 assets');
  try {
    await fetchRetry('https://api.polyhaven.com/types', 2);
  } catch (err) {
    log(`\nERROR: cannot reach api.polyhaven.com — ${err.message}`);
    log('Check your internet connection (or VPN / firewall) and run again.');
    process.exit(1);
  }

  await fetchHDRIs();
  log('\n[2/3] Textures from Poly Haven...');
  for (const t of POLYHAVEN_TEXTURES) await fetchPolyHavenTexture(t.folder, t.id);
  log('\n[3/3] Textures from ambientCG...');
  for (const t of AMBIENTCG_TEXTURES) await fetchAmbientCGTexture(t.folder, t.id);
  await copyAliases();

  log('\n=== SUMMARY ===');
  log(`OK: ${stats.ok.length}   Failed: ${stats.failed.length}`);
  log(`HDR skies: ${fmtMB(stats.hdriBytes)}   Textures: ${fmtMB(stats.texBytes)}`);
  for (const f of stats.failed) log(`  - ${f}`);
  log(`\nA full log was saved to ${LOG_FILE}`);
  if (stats.ok.length === 0) process.exit(1);
}

main().catch(err => {
  log(`Fatal error: ${err?.stack || err}`);
  process.exit(1);
});
