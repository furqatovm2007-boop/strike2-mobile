// Decimates and packs soldier_raw.glb (from build_soldier.py) into public/models/soldier_human.glb
// Usage: node tools/realism/simplify_soldier.mjs <raw.glb>
import fs from 'node:fs';
import { MeshoptSimplifier as Sm } from 'meshoptimizer';
await Sm.ready;
const buf = fs.readFileSync(process.argv[2]), jl = buf.readUInt32LE(12);
const g = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl);
const TY = { 5121: Uint8Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const get = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = TY[a.componentType]; const n = a.count * NC[a.type]; return new T(new Uint8Array(bin.subarray(v.byteOffset, v.byteOffset + n * T.BYTES_PER_ELEMENT)).buffer); };
const KEEP = { fp_hand_r: 2000, fp_hand_l: 2000, head: 2300, head_eyes: 500, gloves: 1200, outfit: 2400, boots: 700, hair_short02: 1500, balaclava: 900, vest: 900, pouches: 700, radio: 300, backpack: 420, belt: 320, holster: 320, helmet: 620, helmet_kit: 420, nvg: 520, headset: 420, cap: 380, beanie: 460, wrap: 800, bandana: 380, scarf: 700, patch: 60, patch_cross: 100, kneepads: 200 };
const chunks = [], views = [], acc = [], meshes = [], nodes = []; let off = 0;
const put = (arr, type, ct, target, extra = {}) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = -b.length & 3; views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; acc.push({ bufferView: views.length - 1, componentType: ct, count: arr.length / NC[type], type, ...extra }); return acc.length - 1; };
let T0 = 0, T1 = 0;
for (const m0 of g.meshes) for (const lod of m0.name.startsWith('fp_') ? [0] : [0, 1]) {   // __lod: about a quarter of the triangles, used from 13 m away
  const m = { ...m0, name: m0.name + (lod ? '__lod' : '') };
  const p = m.primitives[0], A = p.attributes, P = get(A.POSITION), N = get(A.NORMAL), U = get(A.TEXCOORD_0), J = get(A.JOINTS_0), W = get(A.WEIGHTS_0); let I = get(p.indices);
  const full = Math.min(KEEP[m0.name] ?? 1e9, I.length / 3), want = Math.round(lod ? Math.max(40, full * (/^(head|outfit|gloves)/.test(m0.name) ? .27 : .22)) : full) * 3; T0 += I.length / 3;
  if (I.length > want) { const at = new Float32Array(P.length / 3 * 5); for (let i = 0; i < P.length / 3; i++) { at.set(N.subarray(i * 3, i * 3 + 3), i * 5); at.set(U.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
    I = Sm.simplifyWithAttributes(I, P, 3, at, 5, m.name.startsWith('head') ? [.3, .3, .3, 3, 3] : [.3, .3, .3, .6, .6], null, want, 1, [])[0]; }
  T1 += I.length / 3;
  const map = new Map(), idx = new Uint16Array(I.length); I.forEach((v, k) => { if (!map.has(v)) map.set(v, map.size); idx[k] = map.get(v); });
  const n = map.size, p2 = new Float32Array(n * 3), n2 = new Int8Array(n * 4), u2 = new Float32Array(n * 2), j2 = new Uint8Array(n * 4), w2 = new Uint8Array(n * 4);
  for (const [v, k] of map) { for (let c = 0; c < 3; c++) { p2[k * 3 + c] = P[v * 3 + c]; n2[k * 4 + c] = Math.round(N[v * 3 + c] * 127); } u2.set(U.subarray(v * 2, v * 2 + 2), k * 2); j2.set(J.subarray(v * 4, v * 4 + 4), k * 4); const w = [0, 1, 2, 3].map(c => Math.round(W[v * 4 + c] * 255)); w[0] += 255 - w.reduce((a, b) => a + b); w2.set(w, k * 4); }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; p2.forEach((v, i) => { mn[i % 3] = Math.min(mn[i % 3], v); mx[i % 3] = Math.max(mx[i % 3], v); });
  const uv = u2.every(v => v >= 0 && v <= 1) ? put(Uint16Array.from(u2, v => Math.round(v * 65535)), 'VEC2', 5123, 34962, { normalized: true }) : put(u2, 'VEC2', 5126, 34962);
  views.length; const nv = put(n2, 'VEC4', 5120, 34962, { normalized: true }); acc[nv].type = 'VEC3'; views[views.length - 1].byteStride = 4;
  meshes.push({ name: m.name, primitives: [{ attributes: { POSITION: put(p2, 'VEC3', 5126, 34962, { min: mn, max: mx }), NORMAL: nv, TEXCOORD_0: uv, JOINTS_0: put(j2, 'VEC4', 5121, 34962), WEIGHTS_0: put(w2, 'VEC4', 5121, 34962, { normalized: true }) }, indices: put(idx, 'SCALAR', 5123, 34963) }] });
  nodes.push({ name: m.name, mesh: meshes.length - 1 }); console.log(m.name, I.length / 3);
}
let js = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i), extras: g.scenes[0].extras }], nodes, meshes, accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] })); js = Buffer.concat([js, Buffer.alloc(-js.length & 3, 32)]);
const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + off, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(off, 0); h2.write('BIN\0', 4);
fs.writeFileSync(new URL('../../public/models/soldier_human.glb', import.meta.url), Buffer.concat([h, js, h2, ...chunks])); console.log('tris', T0, '->', T1, 'bytes', 28 + js.length + off);
