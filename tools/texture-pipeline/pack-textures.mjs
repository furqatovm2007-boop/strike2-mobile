#!/usr/bin/env node
/**
 * Converts downloaded CC0 PBR texture folders (from Poly Haven / ambientCG)
 * into mobile-ready KTX2 sets for Strike2 Mobile:
 *   - albedo.ktx2 (sRGB ETC1S)
 *   - normal.ktx2 (Linear UASTC + Zstd)
 *   - orm.ktx2    (Linear UASTC + Zstd, R=AO, G=Roughness, B=Metalness)
 *
 * Prerequisites:
 *   - KTX-Software CLI (`toktx` in PATH): https://github.com/KhronosGroup/KTX-Software/releases
 *   - `sharp` (`npm i -D sharp`) for resizing & ORM channel packing
 *
 * Usage:
 *   node tools/texture-pipeline/pack-textures.mjs <raw_dir> [size=1024]
 *
 * Expected `<raw_dir>` layout:
 *   <raw_dir>/concrete/  (containing *Color*/*diff*, *NormalGL*/*nor_gl*, *Roughness*/*rough*, optional *AmbientOcclusion*/*ao*, *Metalness*/*metal*)
 * Output:
 *   public/textures/<folder>/{albedo,normal,orm}.ktx2
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const rawRoot = process.argv[2];
const targetSize = Number(process.argv[3] || 1024);

if (!rawRoot || !fs.existsSync(rawRoot)) {
  console.error('Usage: node tools/texture-pipeline/pack-textures.mjs <raw_dir> [size=1024]');
  process.exit(1);
}

const outRoot = path.resolve('public/textures');

function findMap(files, patterns) {
  for (const pat of patterns) {
    const hit = files.find(f => pat.test(f));
    if (hit) return hit;
  }
  return null;
}

async function readGrayChannel(filePath, size, fallbackVal) {
  if (!filePath) {
    return Buffer.alloc(size * size, fallbackVal);
  }
  return sharp(filePath)
    .resize(size, size, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
}

async function packFolder(folderName) {
  const srcDir = path.join(rawRoot, folderName);
  const files = fs.readdirSync(srcDir).filter(f => /\.(png|jpe?g|webp|tiff?)$/i.test(f));
  if (!files.length) return;

  const albedoFile = findMap(files, [/albedo/i, /color/i, /diff/i, /basecolor/i]);
  const normalFile = findMap(files, [/normalgl/i, /nor_gl/i, /normal/i]);
  const roughFile = findMap(files, [/rough/i]);
  const aoFile = findMap(files, [/ambientocclusion/i, /\bao\b/i, /_ao\./i, /arm/i]);
  const metalFile = findMap(files, [/metal/i]);

  const outDir = path.join(outRoot, folderName);
  fs.mkdirSync(outDir, { recursive: true });
  const tmpDir = path.join(outDir, '.tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  console.log(`\n[${folderName}] packing @ ${targetSize}px...`);

  if (albedoFile) {
    const tmpAlbedo = path.join(tmpDir, 'albedo.png');
    await sharp(path.join(srcDir, albedoFile)).resize(targetSize, targetSize).png().toFile(tmpAlbedo);
    execFileSync('toktx', [
      '--t2', '--genmipmap', '--encode', 'etc1s', '--clevel', '2', '--qlevel', '160',
      '--assign_oetf', 'srgb',
      path.join(outDir, 'albedo.ktx2'), tmpAlbedo,
    ], { stdio: 'inherit' });
  }

  if (normalFile) {
    const tmpNormal = path.join(tmpDir, 'normal.png');
    await sharp(path.join(srcDir, normalFile)).resize(targetSize, targetSize).png().toFile(tmpNormal);
    execFileSync('toktx', [
      '--t2', '--genmipmap', '--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '12',
      '--assign_oetf', 'linear', '--normal_mode',
      path.join(outDir, 'normal.ktx2'), tmpNormal,
    ], { stdio: 'inherit' });
  }

  if (roughFile || aoFile || metalFile) {
    const [aoBuf, roughBuf, metalBuf] = await Promise.all([
      readGrayChannel(aoFile ? path.join(srcDir, aoFile) : null, targetSize, 255),
      readGrayChannel(roughFile ? path.join(srcDir, roughFile) : null, targetSize, 200),
      readGrayChannel(metalFile ? path.join(srcDir, metalFile) : null, targetSize, 0),
    ]);
    const rgb = Buffer.alloc(targetSize * targetSize * 3);
    for (let i = 0; i < targetSize * targetSize; i++) {
      rgb[i * 3] = aoBuf[i];
      rgb[i * 3 + 1] = roughBuf[i];
      rgb[i * 3 + 2] = metalBuf[i];
    }
    const tmpOrm = path.join(tmpDir, 'orm.png');
    await sharp(rgb, { raw: { width: targetSize, height: targetSize, channels: 3 } }).png().toFile(tmpOrm);
    execFileSync('toktx', [
      '--t2', '--genmipmap', '--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '12',
      '--assign_oetf', 'linear',
      path.join(outDir, 'orm.ktx2'), tmpOrm,
    ], { stdio: 'inherit' });
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
}

for (const entry of fs.readdirSync(rawRoot, { withFileTypes: true })) {
  if (entry.isDirectory()) {
    await packFolder(entry.name);
  }
}
console.log('\nDone packing KTX2 PBR sets into public/textures/.');
