# Weapon model pipeline

Offline tools that turn a raw Sketchfab `.glb` into a mobile-ready `public/models/<id>_fp.glb`.

```bash
cd tools/weapon-pipeline
npm install
node inspect.mjs path/to/raw.glb          # bounds, muzzle direction, normals/tangents health, UV sets, material + texture channels
node convert-m4a4.mjs raw.glb ../../public/models/m4a4_fp.glb 0.42 ktx2
#                     input   output                          ratio  texture format: ktx2 | webp
```

`convert-m4a4.mjs` does, in order:

1. Bakes the Sketchfab/FBX wrapper transforms into the vertices and flattens the hierarchy to `m4a4_fp -> M4A4_Body + sockets`.
2. Re-orients to the engine convention (barrel **-Z**, up **+Y**, right **+X**) and puts the origin on the right-hand grip line, matching the procedural rifle rig (grip z = +0.08, bore y = +0.018).
3. Adds empty socket nodes: `Muzzle`, `Eject`, `Grip_R`, `Hand_L`, `ADS_Sight`.
4. Removes unused UV sets, renames the material/textures, fixes `metallicFactor`.
5. Welds + simplifies (meshoptimizer, max 0.8 mm error), shrinks the metal/roughness map to 512².
6. Textures to KTX2 (ETC1S base colour + metal/roughness, UASTC+zstd normal map) and geometry to Draco.

To convert another gun, copy the script and change the `OFF` offset and the socket positions. Get the numbers from `inspect.mjs` (muzzle end = thin end of the long axis; grip/magazine = lowest points; sight line = highest points).

## All weapons: `convert-weapons.mjs` + `weapons.json`

```bash
npm run weapons            # raw/<id>.glb  ->  ../../public/models/<id>_fp.glb  (all ids in weapons.json)
node convert-weapons.mjs weapons.json ../../raw ../../public/models nova mag7   # only some ids
npm run weapons:preview    # stage 1 only (normalised, no sockets) to measure a new gun
```

Put each raw download in `raw/<id>.glb` (the repo does not track `raw/`). Per weapon, `weapons.json` holds the class,
the real length in metres and the sockets measured on the normalised model (top of gun y = 0, rear end z = 0, muzzle
at z = -length): `grip`, `handL`, `sight`. Muzzle and eject are derived. Optional fixes for awkward downloads:
`flip` / `fwd` / `up` / `tilt` (orientation), `dropMeshes` / `keepMeshes` / `dropMaterials` / `clip` (stray or
exploded parts), `metal` / `metalNoTex`, `tex` (texture size).

The script bakes transforms, orients and scales the gun, moves the grip onto the class anchor, adds the socket nodes,
merges and simplifies to the class triangle budget, resizes each texture by its share of the surface, encodes
KTX2 (ETC1S colour + data, UASTC normal) and Draco geometry.
