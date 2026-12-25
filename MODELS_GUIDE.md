# Strike 2 Mobile — 3D `.glb` Models & Animation Guide

`Strike 2 Mobile` includes an automatic **glTF 2.0 + Draco** asset pipeline ([`src/engine/AssetLoader.ts`](src/engine/AssetLoader.ts)).

Drop any of the `.glb` files listed below into **`/public/models/`** and reload — the engine detects the binary glTF header automatically, enables PBR environment reflections (`PMREMGenerator`) and directional shadows, wires up `THREE.AnimationMixer`, and replaces the procedural fallback rig seamlessly. Any file you omit automatically falls back to the built-in high-detail procedural PBR model.

---

## 1. Directory & Exact Filenames

Place `.glb` files (standard binary glTF, Draco-compressed geometry and/or KTX2/Basis textures — the WASM decoders are pre-bundled in `/public/draco/` and `/public/basis/`) inside:

```text
strike2/
└─ public/
   └─ models/
      ├─ soldier_ct.glb     # Counter-Terrorist 3rd-person character
      ├─ soldier_t.glb      # Terrorist 3rd-person character
      └─ <id>_fp.glb        # First-person weapons, one per WeaponId (31 included, see below)
```

---

## 2. Character Models (`soldier_ct.glb`, `soldier_t.glb`)

### Transform & Scale Conventions
- **Units:** `1 unit = 1 meter` (standing height `~1.75m – 1.85m`).
- **Pivot / Origin:** Feet at `(0, 0, 0)`.
- **Forward Axis:** Facing `+Z` (or `-Z` if rotated in your root node — keep consistent across CT and T).
- **Materials:** `MeshStandardMaterial` / glTF PBR Metallic-Roughness (BaseColor, Normal, MetallicRoughness textures embedded in the `.glb`).

### Required Animation Clip Names (`THREE.AnimationMixer`)
Name your `AnimationClip` tracks inside Blender / Blockbench / Mixamo using these exact names (matching is case-insensitive):

| Clip Name | Loop Mode | When Triggered |
| :--- | :--- | :--- |
| **`Idle`** | LoopRepeat | Standing / holding angle |
| **`Walk`** | LoopRepeat | Tactical walk / strafing |
| **`Run`** | LoopRepeat | Full-speed movement / rushing |
| **`Shoot`** | LoopOnce | Firing weapon recoil impulse |
| **`Death`** | LoopOnce (clamped) | Eliminated ragdoll / fall animation |

---

## 3. First-Person Viewmodels (`*_fp.glb`)

### Transform & Scale Conventions
- **Forward Barrel Direction:** `-Z` (standard Three.js camera forward). Up is `+Y`, Right is `+X`.
- **Origin:** Centered near the weapon receiver so `WeaponDefs.viewOffset` places it naturally in the lower-right view-camera frame.

### Optional Empty / Bone Socket Nodes
If you add empty nodes inside your `*_fp.glb`, `ViewmodelController` binds VFX to them automatically:
- **`Muzzle`** — exact barrel tip for the 40ms dynamic muzzle flash light, star flash mesh, and bullet tracers.
- **`Eject`** — breech / ejection port for spinning 3D brass shell casings.
- **`Grip_R`** / **`Hand_L`** — right-hand pistol grip and left-hand handguard anchors. If the `.glb` has no hands of its own (no node named `glove`, `finger`, `forearm`, `arm_l`, `arm_r`, `hands`), the procedural gloved arms are attached at these sockets automatically.
- **`ADS_Sight`** — rear sight. Aim-down-sights is derived from it automatically (eye 0.22 m behind it, 0.26 m for pistols, raised above any stock / carry handle / hand in between). Set `adsOffset` in `WeaponDefs.ts` only to override.

### Aim-down-sights & animation hooks
- `WeaponDef.adsOffset` / `adsRot` (optional): the ADS pose in view-camera space. The blend between hip and ADS is smoothed, recoil kick is reduced ~55% while aiming, sway ~70%.
- `ViewmodelController.onAnimEvent = (ev, id, info) => {}` fires `draw`, `shoot` (`info.burstIndex`, `info.ads`), `reloadStart`, `reloadMagOut` (15%), `reloadMagIn` (78%), `reloadEnd` and `inspect` — use it for authored clips, sound cues, brass, camera shake.

### Included weapon models
Every weapon except the knife and HE grenade has a converted model (all KTX2 + Draco). Only the chosen loadout loads at
startup; other models stream in the first time a weapon is given, swapping the drawn-in-code stand-in in place.

| Class | Models | Grip anchor (x, y, z) | Triangle budget |
|---|---|---|---|
| Rifles | ak47, m4a4, m4a1s, galil, famas, sg553, aug | 0, -0.075, 0.08 | 16k |
| Snipers | awp, ssg08, g3sg1 | 0, -0.075, 0.10 | 16k |
| SMGs | mp9, mac10, ump45, mp5sd, bizon | 0, -0.072, 0.07 | 12k |
| Shotguns | nova, xm1014, mag7, sawedoff | 0, -0.075, 0.09 | 12k |
| Pistols | deagle, usps, glock, p2000, p250, fiveseven, cz75, tec9, zeus | 0, -0.052, 0.045 | 8k |
| Grenades | flash, smoke | 0, 0.01, -0.03 | 4k |

Bare-gun models get procedural gloved arms by category (rifle arms at `Grip_R` + `Hand_L`, pistol hand at `Grip_R`,
grenade hands). See `tools/weapon-pipeline/README.md` to convert more.

### Optional First-Person Animation Clips
Procedural sway, bobbing, recoil kickback, reload tilt, and inspect animations always work out of the box. If your `*_fp.glb` also includes authored animation clips, `AssetLoader` plays them automatically when named:
- **`Idle`**, **`Shoot`**, **`Reload`**, **`Inspect`**, **`Draw`**
