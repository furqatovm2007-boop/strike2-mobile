# CC0 PBR Surface Texture Sets (KTX2)

Drop compressed 1K KTX2 texture sets here (generated with `tools/texture-pipeline/pack-textures.mjs`).
Each subfolder holds up to three files:
- `albedo.ktx2` (sRGB)
- `normal.ktx2` (Linear tangent-space normal)
- `orm.ktx2` (Linear packed R=AO, G=Roughness, B=Metalness)

Any missing folder automatically falls back to `src/textures/ProceduralTextures.ts` with world-space weathering.

## Expected Subfolders & Recommended CC0 Sources
- `sandstone/` — https://polyhaven.com/a/plaster_stone_wall_02 (CC0)
- `sand_floor/` — https://ambientcg.com/view?id=Ground054- (CC0)
- `concrete/` — https://polyhaven.com/a/concrete_wall_008 or https://ambientcg.com/view?id=Concrete023 (CC0)
- `plaster/` — https://ambientcg.com/view?id=PaintedPlaster001 (CC0)
- `brick/` — https://ambientcg.com/view?id=Bricks053 (CC0)
- `corrugated_metal/` — https://polyhaven.com/a/rusty_corrugated_iron (CC0) — tinted automatically for red/blue/green containers
- `metal/` — https://polyhaven.com/a/rusty_corrugated_iron (CC0)
- `asphalt/` — https://ambientcg.com/view?id=Asphalt026C (CC0)
- `snow/` — https://polyhaven.com/a/snow_02 (CC0)
- `tiles/` — https://polyhaven.com/a/square_tiles_03 (CC0)
- `wood_crate/` & `wood_planks/` — any CC0 wood planks set from Poly Haven / ambientCG
