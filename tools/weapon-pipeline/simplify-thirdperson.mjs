// Second pass for third-person guns: merges seams that do not matter at a distance
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { draco, prune, dequantize } from '@gltf-transform/functions'; import { MeshoptSimplifier as Sm } from 'meshoptimizer'; import draco3d from 'draco3dgltf';
await Sm.ready; const [,, inp, out, target] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(inp); await doc.transform(dequantize());
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const P = Float32Array.from(p.getAttribute('POSITION').getArray()), N = p.getAttribute('NORMAL').getArray(), U = p.getAttribute('TEXCOORD_0').getArray(), n = P.length / 3, A = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) A[i * 5 + c] = N[i * 3 + c]; A[i * 5 + 3] = U[i * 2]; A[i * 5 + 4] = U[i * 2 + 1]; }
  const I = Uint32Array.from(p.getIndices().getArray()); let R; for (const fl of [['Prune', 'Permissive'], ['Prune']]) { try { R = Sm.simplifyWithAttributes(I, P, 3, A, 5, [.15, .15, .15, .4, .4], null, target * 3, .02, fl); console.log(fl, I.length / 3, '->', R[0].length / 3, 'err', R[1]); break; } catch (e) { console.log(fl, String(e)); } }
  p.getIndices().setArray(R[0]);
}
await doc.transform(prune({ keepLeaves: true }), draco()); await io.write(out, doc);
