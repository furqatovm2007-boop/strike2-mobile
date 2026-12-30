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

const HDRIS = [
  'goegap',
  'cannon',
  'ferndale_studio_01',
  'snowy_field',
  'kloppenheim_06',
  'twilight_sunset',
];

const POLYHAVEN_TEXTURES = [
  { folder: 'sandstone',        id: 'plaster_stone_wall_02' },
  { folder: 'concrete',         id: 'concrete_wall_008' },
  { folder: 'corrugated_metal', id: 'rusty_corrugated_iron' },
  { folder: 'snow',             id: 'snow_02' },
  { folder: 'tiles',            id: 'square_tiles_03' },
  { folder: 'wood_planks',      id: 'wood_planks' },
];

// Reuse already-downloaded folders locally to keep total player download small.
const TEXTURE_ALIASES = [
  { from: 'corrugated_metal', to: 'metal' },
  { from: 'wood_planks',      to: 'wood_crate' },
];

const AMBIENTCG_TEXTURES = [
  { folder: 'sand_floor', id: 'Ground054' },
  { folder: 'plaster',    id: 'PaintedPlaster001' },
  { folder: 'brick',      id: 'Bricks053' },
  { folder: 'asphalt',    id: 'Asphalt026C' },
];

const stats = {
  hdriBytes: 0,
  texBytes: 0,
  ok: [],
  failed: [],
};

function fmtMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadBuffer(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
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

async function fetchHDRIs() {
  console.log('\n[1/3] Fetching 6 CC0 1K HDRIs from Poly Haven...');
  for (const id of HDRIS) {
    const outPath = path.join(HDRI_DIR, `${id}.hdr`);
    try {
      const data = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      const hdrUrl = data?.hdri?.['1k']?.hdr?.url;
      if (!hdrUrl) throw new Error('1k.hdr URL not found in API response');
      const buf = await downloadBuffer(hdrUrl);
      await writeAsset(outPath, buf, 'hdri');
      stats.ok.push(`hdri/${id}.hdr (${fmtMB(buf.length)})`);
      console.log(`  OK  hdri/${id}.hdr — ${fmtMB(buf.length)}`);
    } catch (err) {
      stats.failed.push(`hdri/${id}.hdr — ${err.message}`);
      console.log(`  FAIL hdri/${id}.hdr — ${err.message}`);
    }
  }
}

async function fetchPolyHavenTexture(folder, id) {
  const outDir = path.join(TEX_DIR, folder);
  try {
    const data = await fetchJson(`https://api.polyhaven.com/files/${id}`);
    const mapSpec = [
      { key: 'Diffuse', file: 'albedo.jpg', candidates: ['Diffuse', 'Color', 'Albedo'] },
      { key: 'nor_gl',  file: 'normal.jpg', candidates: ['nor_gl', 'Normal'] },
      { key: 'Rough',   file: 'roughness.jpg', candidates: ['Rough', 'Roughness'] },
      { key: 'AO',      file: 'ao.jpg', candidates: ['AO', 'AmbientOcclusion'] },
      { key: 'Metal',   file: 'metalness.jpg', candidates: ['Metal', 'Metalness'] },
    ];

    let folderBytes = 0;
    let saved = 0;
    for (const m of mapSpec) {
      let url = null;
      for (const c of m.candidates) {
        const node = data?.[c]?.['1k'];
        if (node?.jpg?.url) { url = node.jpg.url; break; }
        if (node?.png?.url) { url = node.png.url; break; }
      }
      if (!url) continue;
      const buf = await downloadBuffer(url);
      await writeAsset(path.join(outDir, m.file), buf, 'tex');
      folderBytes += buf.length;
      saved++;
    }
    if (saved === 0) throw new Error('No 1k map URLs found');
    stats.ok.push(`textures/${folder}/ (${saved} maps, ${fmtMB(folderBytes)})`);
    console.log(`  OK  textures/${folder}/ (${saved} maps) — ${fmtMB(folderBytes)}`);
  } catch (err) {
    stats.failed.push(`textures/${folder}/ (${id}) — ${err.message}`);
    console.log(`  FAIL textures/${folder}/ (${id}) — ${err.message}`);
  }
}

async function fetchAmbientCGTexture(folder, id) {
  const outDir = path.join(TEX_DIR, folder);
  try {
    const apiUrl = `https://ambientcg.com/api/v2/full_json?id=${encodeURIComponent(id)}&include=downloadData`;
    const data = await fetchJson(apiUrl);
    const asset = data?.foundAssets?.[0];
    const downloads = asset?.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads ?? [];
    const pick = downloads.find(d => d.attribute === '1K-JPG')
      || downloads.find(d => /1K.*JPG/i.test(d.attribute || ''))
      || downloads.find(d => /1K.*PNG/i.test(d.attribute || ''));

    const zipUrl = pick?.downloadLink || pick?.rawLink;
    if (!zipUrl) throw new Error('No 1K-JPG ZIP download link found');

    const zipBuf = await downloadBuffer(zipUrl);
    const entries = extractZipEntries(zipBuf);

    let folderBytes = 0;
    let saved = 0;
    for (const e of entries) {
      const lower = path.basename(e.name).toLowerCase();
      if (!lower.endsWith('.jpg') && !lower.endsWith('.png')) continue;
      let target = null;
      if (lower.includes('_color.')) target = 'albedo.jpg';
      else if (lower.includes('_normalgl.')) target = 'normal.jpg';
      else if (lower.includes('_roughness.')) target = 'roughness.jpg';
      else if (lower.includes('_ambientocclusion.')) target = 'ao.jpg';
      else if (lower.includes('_metalness.')) target = 'metalness.jpg';
      if (!target) continue;
      await writeAsset(path.join(outDir, target), e.data, 'tex');
      folderBytes += e.data.length;
      saved++;
    }
    if (saved === 0) throw new Error('ZIP extracted but no matching PBR maps found');
    stats.ok.push(`textures/${folder}/ (${saved} maps, ${fmtMB(folderBytes)})`);
    console.log(`  OK  textures/${folder}/ (${saved} maps) — ${fmtMB(folderBytes)}`);
  } catch (err) {
    stats.failed.push(`textures/${folder}/ (${id}) — ${err.message}`);
    console.log(`  FAIL textures/${folder}/ (${id}) — ${err.message}`);
  }
}

async function copyAliases() {
  for (const { from, to } of TEXTURE_ALIASES) {
    const srcDir = path.join(TEX_DIR, from);
    const dstDir = path.join(TEX_DIR, to);
    try {
      const files = await fs.readdir(srcDir);
      const imgs = files.filter(f => /\.(jpg|png|ktx2)$/i.test(f));
      if (imgs.length === 0) continue;
      await fs.mkdir(dstDir, { recursive: true });
      for (const f of imgs) {
        await fs.copyFile(path.join(srcDir, f), path.join(dstDir, f));
      }
      console.log(`  COPY textures/${from}/ -> textures/${to}/ (${imgs.length} maps)`);
    } catch {
      // Source folder failed to download; skip silently.
    }
  }
}

async function main() {
  console.log('Strike2 Mobile — CC0 Asset Fetcher');
  await fetchHDRIs();

  console.log('\n[2/3] Fetching CC0 1K PBR textures (Poly Haven)...');
  for (const t of POLYHAVEN_TEXTURES) {
    await fetchPolyHavenTexture(t.folder, t.id);
  }

  console.log('\n[3/3] Fetching CC0 1K PBR textures (ambientCG)...');
  for (const t of AMBIENTCG_TEXTURES) {
    await fetchAmbientCGTexture(t.folder, t.id);
  }

  await copyAliases();

  console.log('\n=== SUMMARY ===');
  console.log(`Downloaded: ${stats.ok.length} items`);
  console.log(`HDRIs total:    ${fmtMB(stats.hdriBytes)} (target <= 6 MB)`);
  console.log(`Textures total: ${fmtMB(stats.texBytes)} (target <= 12 MB)`);
  if (stats.failed.length > 0) {
    console.log(`Failed (${stats.failed.length}):`);
    for (const f of stats.failed) console.log(`  - ${f}`);
  } else {
    console.log('Failed: 0');
  }

  console.log('\nOptional CC0 rigged soldier model (public/models/soldier.glb):');
  console.log('  1. Download a CC0 rigged humanoid GLB from Quaternius:');
  console.log('     https://quaternius.com/packs/ultimatemodularcharacters.html (CC0)');
  console.log('  2. Save one rigged character GLB as public/models/soldier.glb');
  console.log('  (Without soldier.glb, Strike2 Mobile uses the classic BlockySoldier fallback.)\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
