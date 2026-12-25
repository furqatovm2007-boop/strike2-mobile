import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'), nrm = prim.getAttribute('NORMAL'), tan = prim.getAttribute('TANGENT');
  const n = pos.getCount(), p = [0,0,0], q = [0,0,0,0];
  // muzzle direction: cross-section extent in local space along the long axis
  let mn = [1e9,1e9,1e9], mx = [-1e9,-1e9,-1e9];
  for (let i = 0; i < n; i++) { pos.getElement(i, p); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
  const ext = mx.map((v, k) => v - mn[k]); const L = ext.indexOf(Math.max(...ext));
  console.log('local bbox min', mn.map(v => +v.toFixed(2)), 'max', mx.map(v => +v.toFixed(2)), 'long axis', 'XYZ'[L]);
  const slice = (lo, hi) => { let a = [1e9,1e9,1e9], b = [-1e9,-1e9,-1e9], c = 0; for (let i = 0; i < n; i++) { pos.getElement(i, p); const t = (p[L] - mn[L]) / ext[L]; if (t < lo || t > hi) continue; c++; for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); } } return { c, size: b.map((v, k) => +(v - a[k]).toFixed(2)), center: b.map((v, k) => +((v + a[k]) / 2).toFixed(2)) }; };
  console.log('slice near MIN end (0-4%)', JSON.stringify(slice(0, 0.04)));
  console.log('slice near MAX end (96-100%)', JSON.stringify(slice(0.96, 1)));
  // normals / tangents health
  let zeroN = 0, nanN = 0, unnorm = 0, badT = 0, nanP = 0;
  for (let i = 0; i < n; i++) { nrm.getElement(i, p); const l = Math.hypot(...p); if (!isFinite(l)) nanN++; else if (l < 1e-4) zeroN++; else if (Math.abs(l - 1) > 0.02) unnorm++;
    if (tan) { tan.getElement(i, q); const lt = Math.hypot(q[0], q[1], q[2]); if (!isFinite(lt) || lt < 1e-4 || Math.abs(Math.abs(q[3]) - 1) > 1e-3) badT++; }
    pos.getElement(i, p); if (!p.every(isFinite)) nanP++; }
  // degenerate triangles + face/vertex-normal agreement (flipped faces)
  const idx = prim.getIndices().getArray(); let degen = 0, flipped = 0; const a = [0,0,0], b = [0,0,0], c = [0,0,0], na = [0,0,0];
  for (let t = 0; t < idx.length; t += 3) { pos.getElement(idx[t], a); pos.getElement(idx[t+1], b); pos.getElement(idx[t+2], c);
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]]; const f = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const fl = Math.hypot(...f);
    if (fl < 1e-10) { degen++; continue; } let s = 0; for (const j of [0,1,2]) { nrm.getElement(idx[t+j], na); s += (f[0]*na[0]+f[1]*na[1]+f[2]*na[2]) / fl; } if (s < -1.5) flipped++; }
  console.log({ verts: n, tris: idx.length / 3, nanPos: nanP, nanNormals: nanN, zeroNormals: zeroN, unnormalizedNormals: unnorm, badTangents: badT, degenerateTris: degen, facesOppositeToVertexNormals: flipped });
  for (const s of ['TEXCOORD_0', 'TEXCOORD_1', 'TEXCOORD_2']) { const at = prim.getAttribute(s); if (!at) continue; let lo = [1e9,1e9], hi = [-1e9,-1e9]; const e = [0,0]; let same0 = 0; const t0 = prim.getAttribute('TEXCOORD_0'), e0 = [0,0]; for (let i = 0; i < n; i++) { at.getElement(i, e); t0.getElement(i, e0); if (e[0] === e0[0] && e[1] === e0[1]) same0++; for (const k of [0,1]) { lo[k] = Math.min(lo[k], e[k]); hi[k] = Math.max(hi[k], e[k]); } } console.log(s, 'range', lo.map(v => +v.toFixed(2)), hi.map(v => +v.toFixed(2)), 'identical to UV0:', (100 * same0 / n).toFixed(0) + '%'); }
}
for (const m of root.listMaterials()) {
  const info = ti => ti ? 'texCoord=' + ti.getTexCoord() : '';
  console.log('material', m.getName(), 'baseColor', info(m.getBaseColorTextureInfo()), 'MR', info(m.getMetallicRoughnessTextureInfo()), 'normal', info(m.getNormalTextureInfo()), 'normalScale', m.getNormalScale(), 'metallicFactor', m.getMetallicFactor(), 'roughnessFactor', m.getRoughnessFactor(), 'doubleSided', m.getDoubleSided());
}
for (const [i, tex] of root.listTextures().entries()) {
  const img = tex.getImage(); const { data, info } = await sharp(Buffer.from(img)).raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels, st = Array.from({ length: ch }, () => ({ min: 255, max: 0, sum: 0 }));
  for (let j = 0; j < data.length; j += ch) for (let k = 0; k < ch; k++) { const v = data[j + k]; st[k].min = Math.min(st[k].min, v); st[k].max = Math.max(st[k].max, v); st[k].sum += v; }
  const px = data.length / ch; console.log('texture', i, `${info.width}x${info.height}`, 'channels', ch, st.map((s, k) => 'RGBA'[k] + `[${s.min}-${s.max} avg ${(s.sum / px).toFixed(0)}]`).join(' '));
}
