// Generic first-person weapon converter.
//   node convert-weapons.mjs <config.json> <rawDir> <outDir> [id ...] [--preview]
// Stage 1 (always): bake node transforms, merge meshes, orient (barrel -Z, up +Y, right +X), scale to real length.
//   Normalised frame: x centred, top of gun y=0, rear end z=0, muzzle at z=-length.
// Stage 2 (when cfg has `grip`): move origin so Grip_R sits at the class anchor, add sockets,
//   clean materials, simplify, KTX2 textures, Draco geometry.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsSpecular, KHRMaterialsIOR, KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsTransmission, KHRMaterialsVolume, KHRMaterialsEmissiveStrength, KHRTextureTransform } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, draco, transformPrimitive, join, textureCompress, metalRough } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { ktx2 } from 'ktx2-encoder/gltf-transform';

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const [cfgPath, rawDir, outDir, ...ids0] = args.filter(a => !a.startsWith('--'));
const CFG = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const ids = ids0.length ? ids0 : Object.keys(CFG.weapons);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const imageDecoder = async buf => { const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }; };

const AX = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

function allPoints(doc, meshes) {
  const pts = [];
  for (const m of meshes || doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const a = p.getAttribute('POSITION'), v = [0, 0, 0], ix = p.getIndices();
    if (ix) { const seen = new Uint8Array(a.getCount()); for (let t = 0; t < ix.getCount(); t++) seen[ix.getScalar(t)] = 1; for (let i = 0; i < a.getCount(); i++) if (seen[i]) { a.getElement(i, v); pts.push(v[0], v[1], v[2]); } }
    else for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); pts.push(v[0], v[1], v[2]); }
  }
  return pts;
}
function bbox(pts) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { const v = pts[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return { lo, hi, sz: hi.map((h, k) => h - lo[k]) };
}
/** Auto orientation guess: longest axis = barrel, thin end = muzzle, bottom = side with protrusions. */
function guessOrientation(pts, vertical) {
  const { lo, hi, sz } = bbox(pts);
  const ord = [0, 1, 2].sort((a, b) => sz[b] - sz[a]);
  const L = vertical ? ord[1] : ord[0], V = vertical ? ord[0] : ord[1], W = ord[2];
  const N = 40, top = new Array(N).fill(-Infinity), bot = new Array(N).fill(Infinity), wid = new Array(N).fill(0);
  const wlo = new Array(N).fill(Infinity), whi = new Array(N).fill(-Infinity);
  for (let i = 0; i < pts.length; i += 3) {
    const s = Math.min(N - 1, Math.floor((pts[i + L] - lo[L]) / sz[L] * N));
    top[s] = Math.max(top[s], pts[i + V]); bot[s] = Math.min(bot[s], pts[i + V]);
    wlo[s] = Math.min(wlo[s], pts[i + W]); whi[s] = Math.max(whi[s], pts[i + W]);
  }
  for (let s = 0; s < N; s++) wid[s] = (top[s] - bot[s]) * (whi[s] - wlo[s]);
  const endA = wid.slice(0, 2).reduce((a, b) => a + b, 0), endB = wid.slice(N - 2).reduce((a, b) => a + b, 0);
  const fwdSign = endA < endB ? -1 : 1; // thin end = muzzle
  const valid = top.map((t, s) => isFinite(t)), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const tv = top.filter((_, s) => valid[s]), bv = bot.filter((_, s) => valid[s]);
  const tDev = mean(tv.map(t => Math.abs(t - Math.max(...tv)))), bDev = mean(bv.map(b => Math.abs(b - Math.min(...bv))));
  // the flat side (small deviation from its extreme) is the top
  const upSign = tDev < bDev ? 1 : -1;
  const n = i => (i === 0 ? 'x' : i === 1 ? 'y' : 'z');
  return { fwd: (fwdSign > 0 ? '+' : '-') + n(L), up: (upSign > 0 ? '+' : '-') + n(V) };
}

/** Remove triangles whose centroid lies outside [min,max] on a raw-space axis (cuts stray parts baked into a mesh). */
function clipPrimitive(doc, prim, { axis, min = -Infinity, max = Infinity }) {
  const pos = prim.getAttribute('POSITION'); let idx = prim.getIndices();
  const n = idx ? idx.getCount() : pos.getCount(), keep = [], v = [0, 0, 0];
  for (let t = 0; t < n; t += 3) {
    let c = 0; for (let k = 0; k < 3; k++) { pos.getElement(idx ? idx.getScalar(t + k) : t + k, v); c += v[axis] / 3; }
    if (c >= min && c <= max) for (let k = 0; k < 3; k++) keep.push(idx ? idx.getScalar(t + k) : t + k);
  }
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
}

/** Socket estimation in the normalised frame (top y=0, rear z=0, muzzle z=-L). */
function autoSockets(p, c) {
  const L = c.length, N = Math.round(L / 0.005), top = new Array(N).fill(-Infinity), bot = new Array(N).fill(Infinity), xr = new Array(N).fill(0);
  const zi = z => Math.min(N - 1, Math.max(0, Math.floor(-z / L * N)));
  for (let i = 0; i < p.length; i += 3) { const s = zi(p[i + 2]); top[s] = Math.max(top[s], p[i + 1]); bot[s] = Math.min(bot[s], p[i + 1]); xr[s] = Math.max(xr[s], Math.abs(p[i])); }
  const zOf = s => -(s + 0.5) / N * L;
  const fin = bot.map(isFinite);
  // receiver/barrel bottom reference: 60th percentile of slice bottoms over the front 70% (ignores grip/mag/stock dips)
  const pistol = c.class === 'pistol';
  const front = []; for (let s = Math.floor(N * 0.3); s < N; s++) if (fin[s]) front.push(bot[s]);
  front.sort((a, b) => a - b); const yRef = c.yRef ?? front[Math.floor(front.length * (pistol ? 0.85 : 0.6))];
  const depth = pistol ? 0.025 : 0.04;
  const ivs = []; let cur = null;
  for (let s = 0; s < N; s++) { const dip = fin[s] && bot[s] < yRef - depth; if (dip && !cur) cur = { a: s, b: s, low: bot[s] }; else if (dip) { cur.b = s; cur.low = Math.min(cur.low, bot[s]); } else if (cur) { ivs.push(cur); cur = null; } }
  if (cur) ivs.push(cur);
  let cand = ivs.filter(iv => (iv.b - iv.a + 1) * L / N >= 0.015);
  let gripIv, stockWrist = false;
  const touchesRear = iv => iv.a * L / N < 0.03;
  if (pistol) gripIv = cand.sort((a, b) => (b.b - b.a) - (a.b - a.a))[0];
  else {
    const noStock = cand.filter(iv => !touchesRear(iv));
    if (c.gripPick === 'wrist' || !noStock.length) { gripIv = cand.find(touchesRear); stockWrist = true; }
    else if (c.gripPick === 'front') gripIv = noStock[noStock.length - 1];
    else if (typeof c.gripPick === 'number') gripIv = noStock[c.gripPick];
    else gripIv = noStock[0]; // rearmost pistol grip (magazine sits in front of it)
  }
  if (!gripIv) gripIv = { a: Math.floor(N * 0.3), b: Math.floor(N * 0.35), low: yRef - 0.08 };
  let gy = Math.max((yRef + gripIv.low) / 2, yRef - (pistol ? 0.045 : 0.06));
  // grip centre z measured at height gy (grips are raked, so use the slices that reach that height)
  let zs = []; for (let s = gripIv.a; s <= gripIv.b; s++) if (bot[s] <= gy) zs.push(s);
  if (!zs.length) zs = [gripIv.a, gripIv.b];
  let gs = (Math.min(...zs) + Math.max(...zs)) / 2;
  if (stockWrist) { gs = gripIv.b - 0.03 / L * N; gy = Math.max(bot[Math.round(gs)] + 0.03, yRef - 0.05); }
  const grip = [0, +gy.toFixed(4), +zOf(gs).toFixed(4)];
  // muzzle: centre of the last 1 cm
  const mS = N - 1 - Math.max(1, Math.round(0.01 / L * N)); let mt = -Infinity, mb = Infinity;
  for (let s = mS; s < N; s++) if (fin[s]) { mt = Math.max(mt, top[s]); mb = Math.min(mb, bot[s]); }
  const muzzle = [0, +((mt + mb) / 2).toFixed(4), +(-L - 0.004).toFixed(4)];
  // sight line: highest point within +-6 cm (pistols: rear 30%) around the grip
  let sTop = -Infinity, sZ = gs; const w = Math.round((pistol ? 0.03 : 0.06) / L * N);
  const s0 = pistol ? 0 : Math.max(0, Math.round(gs) - w), s1 = pistol ? Math.round(N * 0.3) : Math.min(N - 1, Math.round(gs) + w);
  for (let s = s0; s <= s1; s++) if (top[s] > sTop) { sTop = top[s]; sZ = s; }
  const sight = [0, +sTop.toFixed(4), +zOf(pistol ? 2 : sZ).toFixed(4)];
  // left hand: 45 % of the way from grip to muzzle (long guns), under the handguard
  let handL = null;
  if (!pistol) { const hs = Math.round(gs + (N - gs) * (c.handFrac ?? 0.45)); let hb = Infinity; for (let s = hs - 2; s <= hs + 2; s++) if (fin[s]) hb = Math.min(hb, bot[s]); handL = [0, +(hb + 0.012).toFixed(4), +zOf(hs).toFixed(4)]; }
  // ejection port: right side, above / just ahead of the grip
  const es = Math.min(N - 1, Math.round(gs + 0.05 / L * N));
  const eject = [+(xr[es] * 0.9).toFixed(4), +(Math.max(top[es] - 0.025, yRef + 0.02)).toFixed(4), +zOf(es).toFixed(4)];
  return { grip, muzzle, sight, handL, eject, yRef: +yRef.toFixed(4), intervals: ivs.map(iv => [+zOf(iv.a).toFixed(3), +zOf(iv.b).toFixed(3), +iv.low.toFixed(3)]) };
}
function grenadeSockets(p, c) {
  const h = c.length; return { grip: [0, +(h * 0.45).toFixed(4), 0], muzzle: [0, +(h * 0.9).toFixed(4), 0], sight: null, handL: null, eject: [0, 0, 0] };
}

async function convert(id) {
  const c = CFG.weapons[id];
  const doc = await io.read(path.join(rawDir, c.src || id + '.glb'));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  for (const a of root.listAnimations()) a.dispose();
  await doc.transform(metalRough()); // KHR_materials_pbrSpecularGlossiness -> metal/rough (three.js dropped spec-gloss)
  for (const s of root.listSkins()) s.dispose();
  // Optional: drop meshes by name (e.g. stray attachments, display stands)
  // 1) bake every mesh node's world transform into its own (cloned if shared) mesh
  const meshNodes = []; scene.traverse(n => { if (n.getMesh()) meshNodes.push(n); });
  const used = new Map();
  const top = doc.createNode(id + '_fp'); const body = doc.createNode('Body'); top.addChild(body);
  for (const n of meshNodes) {
    let m = n.getMesh();
    if (c.dropMeshes && c.dropMeshes.some(r => new RegExp(r, 'i').test(m.getName() + ' ' + n.getName()))) continue;
    if (c.dropMaterials && m.listPrimitives().every(p => c.dropMaterials.includes(p.getMaterial()?.getName()))) continue;
    if (c.keepMeshes && !c.keepMeshes.some(r => new RegExp(r, 'i').test(m.getName() + ' ' + n.getName()))) continue;
    if (used.has(m)) { const cl = doc.createMesh(m.getName()); for (const p of m.listPrimitives()) { const q = p.clone(); for (const s of q.listSemantics()) q.setAttribute(s, q.getAttribute(s).clone()); if (q.getIndices()) q.setIndices(q.getIndices().clone()); for (const t of q.listTargets()) q.removeTarget(t); cl.addPrimitive(q); } m = cl; }
    used.set(m, true);
    const W = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { for (const t of p.listTargets()) p.removeTarget(t); transformPrimitive(p, W); }
    if (c.clip) for (const p of m.listPrimitives()) clipPrimitive(doc, p, c.clip);
    const holder = doc.createNode(m.getName() || 'part').setMesh(m); body.addChild(holder);
  }
  for (const n of scene.listChildren()) scene.removeChild(n);
  scene.addChild(top);
  // 2) orientation
  const kept = body.listChildren().map(n => n.getMesh());
  for (const m of root.listMeshes()) if (!kept.includes(m)) m.dispose();
  const pts0 = allPoints(doc, kept);
  const guess = guessOrientation(pts0, c.grenade);
  const fwdK = c.fwd || guess.fwd, upK = c.up || guess.up;
  let F = AX[fwdK].slice(), U = AX[upK];
  if (c.flip && !c.fwd) F = F.map(v => -v);
  if (c.grenade) { // grenades: long axis up, "forward" is any perpendicular axis
    [F, U] = [AX[fwdK], AX[upK]];
  }
  const R = cross(F, U); // new +X
  // rows of rotation: newX = R, newY = U, newZ = -F
  const Z = [-F[0], -F[1], -F[2]];
  let M = [R[0], U[0], Z[0], 0, R[1], U[1], Z[1], 0, R[2], U[2], Z[2], 0, 0, 0, 0, 1];
  if (c.tilt) { const a = c.tilt * Math.PI / 180, co = Math.cos(a), si = Math.sin(a); M = mul([1, 0, 0, 0, 0, co, si, 0, 0, -si, co, 0, 0, 0, 0, 1], M); }
  const ap = (Mx, p) => { const o = []; for (let i = 0; i < p.length; i += 3) for (let r = 0; r < 3; r++) o.push(Mx[r] * p[i] + Mx[4 + r] * p[i + 1] + Mx[8 + r] * p[i + 2] + Mx[12 + r]); return o; };
  let b = bbox(ap(M, pts0));
  const lenAxis = c.grenade ? 1 : 2;
  const s = c.length / b.sz[lenAxis];
  // normalised: x centred, top y=0, rear z=0 (grenades: centred on all axes, bottom y=0)
  const T = c.grenade
    ? [-(b.lo[0] + b.hi[0]) / 2 * s, -b.lo[1] * s, -(b.lo[2] + b.hi[2]) / 2 * s]
    : [-(b.lo[0] + b.hi[0]) / 2 * s, -b.hi[1] * s, -b.hi[2] * s];
  const S = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, T[0], T[1], T[2], 1];
  const NORM = mul(S, M);
  const auto = c.grenade ? grenadeSockets(ap(NORM, pts0), c) : autoSockets(ap(NORM, pts0), c);
  for (const k of ['grip', 'muzzle', 'eject', 'handL', 'sight']) if (!c[k]) c[k] = auto[k];
  // 3) final placement
  const anchor = CFG.anchors[c.class];
  let FIN = NORM, sock = {};
  if (c.grip && !preview) {
    const d = [anchor.grip[0] - c.grip[0], anchor.grip[1] - c.grip[1], anchor.grip[2] - c.grip[2]];
    FIN = mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, d[0], d[1], d[2], 1], NORM);
    const mv = p => p && [+(p[0] + d[0]).toFixed(4), +(p[1] + d[1]).toFixed(4), +(p[2] + d[2]).toFixed(4)];
    sock = { Muzzle: mv(c.muzzle), Eject: mv(c.eject), Grip_R: mv(c.grip), Hand_L: mv(c.handL), ADS_Sight: mv(c.sight) };
  }
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    transformPrimitive(p, FIN);
    for (const sem of p.listSemantics()) if (/^TEXCOORD_[1-9]|^COLOR_/.test(sem) && !c.keepColor) { const a = p.getAttribute(sem); p.setAttribute(sem, null); }
  }
  // materials

  for (const mat of root.listMaterials()) {

    if (c.metal !== undefined && mat.getMetallicFactor() === 0 && mat.getMetallicRoughnessTexture()) mat.setMetallicFactor(c.metal);
    if (c.metalNoTex !== undefined && mat.getMetallicFactor() === 0 && !mat.getMetallicRoughnessTexture()) mat.setMetallicFactor(c.metalNoTex).setRoughnessFactor(Math.min(mat.getRoughnessFactor(), 0.6));
    mat.setDoubleSided(true);
    if (mat.getAlphaMode() === 'BLEND' && !c.keepBlend) mat.setAlphaMode('OPAQUE');
  }
  // strip extensions three.js does not need for a viewmodel (keeps shaders cheap)
  for (const E of [KHRMaterialsSpecular, KHRMaterialsIOR, KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsTransmission, KHRMaterialsVolume, KHRTextureTransform]) {
    const ext = root.listExtensionsUsed().find(e => e.extensionName === E.EXTENSION_NAME); if (ext && E !== KHRTextureTransform) ext.dispose();
  }
  if (preview) sock = { Muzzle: c.muzzle, Eject: c.eject, Grip_R: c.grip, Hand_L: c.handL, ADS_Sight: c.sight };
  for (const [name, t] of Object.entries(sock)) if (t) top.addChild(doc.createNode(name).setTranslation(t));
  root.listTextures().forEach((t, i) => { if (!t.getName()) t.setName(`${id}_tex${i}`); });
  const texMax = c.tex || CFG.texDefault[c.class] || 1024;
  let triCount = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) triCount += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  const target = c.targetTris ?? CFG.targetTris[c.class];
  const ratio = c.ratio ?? Math.min(1, target / triCount);
  if (preview) {
    await doc.transform(join({ keepNamed: false, cleanup: false }), prune({ keepLeaves: true }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [512, 512] }));
  } else {
    await doc.transform(
      join({ keepNamed: false, cleanup: false }),
      weld({ tolerance: 0.0001 }),
      ...(ratio < 0.98 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: c.error ?? (ratio < 0.1 ? 0.004 : 0.0015), lockBorder: false })] : []),
      dedup(), prune({ keepLeaves: true }),
    );
    // classify textures by slot for the right Basis mode
    const kinds = new Map();
    for (const mat of root.listMaterials()) {
      const add = (t, k) => t && kinds.set(t, kinds.get(t) === 'normal' ? 'normal' : k);
      add(mat.getBaseColorTexture(), 'color'); add(mat.getEmissiveTexture(), 'color');
      add(mat.getNormalTexture(), 'normal'); add(mat.getMetallicRoughnessTexture(), 'data'); add(mat.getOcclusionTexture(), 'data');
    }
    for (const [t, k] of kinds) t.setName(`${id}_${k}_${root.listTextures().indexOf(t)}`);
    const normalMax = c.normalTex || CFG.normalDefault[c.class] || texMax;
    // texture budget by surface share: a part covering 5 % of the gun gets ~1/4 of the resolution
    const area = new Map(); let areaSum = 0;
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION'), ix = p.getIndices(); if (!ix) continue; const A = [0,0,0], B = [0,0,0], C = [0,0,0]; let ar = 0;
      for (let t = 0; t < ix.getCount(); t += 3) { pos.getElement(ix.getScalar(t), A); pos.getElement(ix.getScalar(t + 1), B); pos.getElement(ix.getScalar(t + 2), C);
        const u = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], v = [C[0]-A[0], C[1]-A[1], C[2]-A[2]], x = cross(u, v); ar += Math.hypot(...x) / 2; }
      const mat = p.getMaterial(); area.set(mat, (area.get(mat) || 0) + ar); areaSum += ar;
    }
    const texShare = new Map();
    for (const mat of root.listMaterials()) for (const t of [mat.getBaseColorTexture(), mat.getNormalTexture(), mat.getMetallicRoughnessTexture(), mat.getOcclusionTexture(), mat.getEmissiveTexture()])
      if (t) texShare.set(t, Math.max(texShare.get(t) || 0, (area.get(mat) || 0) / (areaSum || 1)));
    for (const [t, k] of kinds) {
      const share = root.listMaterials().length > 1 ? (texShare.get(t) ?? 1) : 1;
      const lim0 = k === 'normal' ? Math.min(texMax, normalMax) : texMax;
      const lim = Math.max(64, Math.min(lim0, 2 ** Math.ceil(Math.log2(lim0 * Math.sqrt(Math.min(1, share * 2))))));
      const img = sharp(Buffer.from(t.getImage())); const meta = await img.metadata();
      const sz = Math.min(lim, Math.max(meta.width, meta.height));
      const pow = 2 ** Math.round(Math.log2(sz)); // power-of-two for mipmaps on WebGL1-class GPUs
      t.setImage(new Uint8Array(await img.resize(pow, pow, { fit: 'fill' }).png().toBuffer())).setMimeType('image/png');
    }
    await doc.transform(
      ktx2({ imageDecoder, pattern: /_color_/, isUASTC: false, qualityLevel: 200, compressionLevel: 2, generateMipmap: true, isSetKTX2SRGBTransferFunc: true }),
      ktx2({ imageDecoder, pattern: /_data_/, isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isSetKTX2SRGBTransferFunc: false }),
      ktx2({ imageDecoder, pattern: /_normal_/, isUASTC: true, isNormalMap: true, uastcLDRQualityLevel: 1, needSupercompression: true, generateMipmap: true, isSetKTX2SRGBTransferFunc: false }),
      draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeGeneric: 10 }),
    );
  }
  const a = root.getAsset(); a.generator = 'strike2 weapon pipeline';
  a.extras = { ...(a.extras || {}), strike2: { id, orientation: { fwd: fwdK, up: upK, auto: guess }, length: c.length } };
  const out = path.join(outDir, id + (preview ? '_norm.glb' : '_fp.glb'));
  await io.write(out, doc);
  let tris = 0, draws = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { draws++; tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  return { sockets: { grip: c.grip, muzzle: c.muzzle, sight: c.sight, handL: c.handL, eject: c.eject }, id, fwd: (c.flip && !c.fwd ? 'flip ' : '') + fwdK, up: upK, auto: `${guess.fwd}/${guess.up}`, draws, tris: Math.round(tris), kb: Math.round(fs.statSync(out).size / 1024), mats: root.listMaterials().length, tex: root.listTextures().length };
}

const results = [];
for (const id of ids) {
  try { const r = await convert(id); results.push(r); console.log(JSON.stringify(r)); }
  catch (e) { console.log(JSON.stringify({ id, error: String(e.stack || e).slice(0, 300) })); }
}
