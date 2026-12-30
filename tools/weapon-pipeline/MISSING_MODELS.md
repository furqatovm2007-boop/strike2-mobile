# Adding the Remaining 6 Weapon GLB Models

These 6 weapons still use the code-drawn fallback rigs until CC0 / CC-BY-4.0 models are added:
- `m249_fp.glb` (M249 LMG)
- `negev_fp.glb` (Negev LMG)
- `mp7_fp.glb` (MP7 SMG)
- `p90_fp.glb` (P90 SMG — needs a CC0/CC-BY-4.0 source; previous Sketchfab link was NC)
- `scar20_fp.glb` (SCAR-20 DMR)
- `r8_fp.glb` (R8 Revolver)

## Pipeline Steps
1. Place each source `.glb` in your working folder for `tools/weapon-pipeline/`.
2. Add its entry to `tools/weapon-pipeline/weapons.json` with exact normalized socket positions:
   - `grip` → exported as `grip_r`
   - `handL` → exported as `hand_l`
   - `sight` → exported as `ads_sight`
   - `eject` → exported as `eject`
   - `muzzle` → exported as `muzzle`
3. Run `node convert-weapons.mjs` to optimize (Draco + KTX2 + triangle decimation) into `public/models/<id>_fp.glb`.
4. Add `<id>` to `FP_WEAPONS` in `src/engine/AssetLoader.ts`.
5. Credit the author and licence in `CREDITS.md`.
