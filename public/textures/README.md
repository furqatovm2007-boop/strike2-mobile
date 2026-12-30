# Surface textures (CC0)

Each folder holds `albedo.webp`, `normal.webp` and `orm.webp` (R = ambient occlusion, G = roughness, B = metalness).
`container/` has one albedo per colour. They are built by `tools/realism/build_textures.py`; sources are in `CREDITS.md`.
A missing folder falls back to the textures drawn in `src/textures/ProceduralTextures.ts`.
`npm run fetch-assets` is no longer needed.
