// M4A4 -> m4a4_fp.glb : flatten, re-pivot (barrel -Z, origin at right-hand grip line), sockets, clean material, simplify, compress
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, draco, textureCompress, transformPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
const imageDecoder = async buf => { const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }; };
const [src, out, ratio = '0.42', texFmt = 'webp'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(src), root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
const meshNode = root.listNodes().find(n => n.getMesh());
const W = meshNode.getWorldMatrix();                       // Sketchfab Z-up wrapper + FBX 0.01 scale (net: cm -> m)
// Engine convention: barrel -Z, up +Y, right +X; origin on the right-hand pistol-grip line (matches procedural rig: grip z=+0.08, bore y=+0.018)
const OFF = [0, -0.295, 0.41];
const R = [-1,0,0,0, 0,1,0,0, 0,0,-1,0, OFF[0],OFF[1],OFF[2],1];   // rotate 180 deg about Y, then translate
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c*4+r] += a[k*4+r] * b[c*4+k]; return o; };
const M = mul(R, W);
const mesh = meshNode.getMesh(); mesh.setName('M4A4_Body');
for (const prim of mesh.listPrimitives()) {
  transformPrimitive(prim, M);                             // positions, normals, tangents
  for (const s of ['TEXCOORD_1', 'TEXCOORD_2']) { const a = prim.getAttribute(s); if (a) { prim.setAttribute(s, null); a.dispose(); } }
}
// New flat hierarchy: m4a4_fp (root) -> M4A4_Body + sockets
for (const n of scene.listChildren()) scene.removeChild(n);
const top = doc.createNode('m4a4_fp');
const body = doc.createNode('M4A4_Body').setMesh(mesh);
top.addChild(body);
const sock = (name, t) => top.addChild(doc.createNode(name).setTranslation(t));
sock('Muzzle',    [0, 0.018, -0.530]);   // barrel tip (flash, tracers)
sock('Eject',     [0.039, 0.015, -0.010]); // right-side ejection port (brass)
sock('Grip_R',    [0, -0.075, 0.080]);   // right hand on pistol grip
sock('Hand_L',    [0, -0.030, -0.240]);  // left hand under the handguard
sock('ADS_Sight', [0, 0.097, 0.020]);    // rear iron sight (sight line y=0.097, front post at z=-0.42)
scene.addChild(top);
for (const n of root.listNodes()) if (!n.listParents().some(p => p === scene) && n !== top && !top.listChildren().includes(n)) n.dispose();
// Material: Sketchfab exported metallicFactor=0 with a flat-255 metalness channel -> rendered as plastic. Give it a gunmetal response.
const mat = root.listMaterials()[0]; mat.setName('M4A4_PBR').setMetallicFactor(0.55).setRoughnessFactor(1).setDoubleSided(true);
const names = ['M4A4_BaseColor', 'M4A4_MetalRough', 'M4A4_Normal'];
root.listTextures().forEach((t, i) => t.setName(names[i] || 'tex' + i));
// MR map: R and B are constant, only G (roughness) carries data -> 512 is enough
const mrTex = mat.getMetallicRoughnessTexture();
if (mrTex) mrTex.setImage(await sharp(Buffer.from(mrTex.getImage())).resize(512, 512).png().toBuffer());
await doc.transform(
  weld({ tolerance: 0.0001 }),
  simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: 0.0008, lockBorder: true }),
  dedup(), prune({ keepLeaves: true }),
  ...(texFmt === 'ktx2' ? [
    ktx2({ imageDecoder, pattern: /BaseColor/, isUASTC: false, qualityLevel: 200, compressionLevel: 2, generateMipmap: true, isSetKTX2SRGBTransferFunc: true }),
    ktx2({ imageDecoder, pattern: /MetalRough/, isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isSetKTX2SRGBTransferFunc: false }),
    ktx2({ imageDecoder, pattern: /Normal/, isUASTC: true, isNormalMap: true, uastcLDRQualityLevel: 2, needSupercompression: true, generateMipmap: true, isSetKTX2SRGBTransferFunc: false }),
  ] : [textureCompress({ encoder: sharp, targetFormat: texFmt, quality: 88, resize: [1024, 1024] })]),
  draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeGeneric: 10 }),
);
doc.getRoot().getAsset().extras = { ...(doc.getRoot().getAsset().extras || {}), converted: 'strike2 m4a4_fp: flattened, barrel -Z, origin on right-hand grip line, sockets Muzzle/Eject/Grip_R/Hand_L/ADS_Sight' };
await io.write(out, doc);
