# Credits

## 3D models
- **Characters** (`public/models/soldier_noob.glb`) — "Roblox-Noob" by **Roblox** (https://sketchfab.com/Robloxs),
  https://sketchfab.com/3d-models/roblox-noob-d5cd875b17d345b78a34d24296af0ceb — **CC BY 4.0**.
  Changes: only the head mesh is used; bodies, clothing and faces are generated in code.
- **M4A4** (`public/models/m4a4_fp.glb`) — "M4A4 Counter Strike 2" by **blazitt** (https://sketchfab.com/blazitt),
  https://sketchfab.com/3d-models/m4a4-counter-strike-2-222fd3948aab45eb9d0cbced9c80308a
  Licensed under **CC BY 4.0** (http://creativecommons.org/licenses/by/4.0/).
  Changes: re-oriented and re-pivoted, hierarchy flattened, sockets added, mesh simplified (45k -> 20.6k triangles),
  unused UV sets removed, material metalness adjusted, textures re-encoded to KTX2, geometry Draco-compressed.

### Other first-person weapon models
All of these were changed the same way by `tools/weapon-pipeline/convert-weapons.mjs`: re-oriented, scaled to real
length, re-pivoted on the grip, sockets added, meshes merged and simplified, unused parts removed, textures resized and
re-encoded to KTX2, geometry Draco-compressed. The AK-47 and SG 553 downloads were cut off before their normal maps,
so those two ship without normal maps.

| File | Model | Author | Licence |
|---|---|---|---|
| `ak47_fp.glb` | [AK-47 Kalashnikov](https://sketchfab.com/3d-models/ak-47-kalashnikov-5d08c2e227d04a0f87cd5a005e6b56d1) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `aug_fp.glb` | [AUG Counter Strike 2](https://sketchfab.com/3d-models/aug-counter-strike-2-3262a5530bbc40e984f796b0e152fc1f) | [blazitt](https://sketchfab.com/blazitt) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `awp_fp.glb` | [AWP](https://sketchfab.com/3d-models/awp-4e5bdb0ec54144c68f0e6e47bf622483) | [altncaglar](https://sketchfab.com/altncaglar) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `bizon_fp.glb` | [PP-19 Bizon - COD:MW2022 (PBR)](https://sketchfab.com/3d-models/pp-19-bizon-codmw2022-pbr-c6d09c3db2c74f5dac67161b570626a9) | [Wicked_Vixx](https://sketchfab.com/tylukex) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `cz75_fp.glb` | [CZ-75 Auto](https://sketchfab.com/3d-models/cz-75-auto-4b62fc0811a7436e8caeba730958f9e0) | [tomnortheast99](https://sketchfab.com/tomnortheast99) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `deagle_fp.glb` | [Desert Eagle Gun](https://sketchfab.com/3d-models/desert-eagle-gun-1605b6c38826433fb3fe564e1d043199) | [attix84work](https://sketchfab.com/attix84work) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `famas_fp.glb` | [Low-Poly Famas F1](https://sketchfab.com/3d-models/low-poly-famas-f1-bbd20712667e49088f5c9960b97c3d83) | [TastyTony](https://sketchfab.com/TastyTony) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `fiveseven_fp.glb` | [Five_seven](https://sketchfab.com/3d-models/five-seven-76627cc312cd4add9b2d6da974f059e5) | [STALKER](https://sketchfab.com/STALKER72) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `flash_fp.glb` | [Flashbang grenade](https://sketchfab.com/3d-models/flashbang-grenade-2799b0b859c74db6ae8752fdc6bb4c04) | [Nikolay Kudrin](https://sketchfab.com/knik211) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `g3sg1_fp.glb` | [G3SG1 Counter Strike 2](https://sketchfab.com/3d-models/g3sg1-counter-strike-2-34d9ae2a4aa54860b488641da8da256a) | [blazitt](https://sketchfab.com/blazitt) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `galil_fp.glb` | [Galil Ar Counter Strike 2](https://sketchfab.com/3d-models/galil-ar-counter-strike-2-5606a320b5854b57b03f1a866e964bd7) | [blazitt](https://sketchfab.com/blazitt) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `glock_fp.glb` | [Glock 18C](https://sketchfab.com/3d-models/glock-18c-3e36ad594fa94a5caa71825ebd28eaea) | [HorsetPol](https://sketchfab.com/HorsetPol) | [SKETCHFAB Standard](https://sketchfab.com/licenses) |
| `m4a1s_fp.glb` | [RIFLE | M4A1-S Weapon Model (CS2)](https://sketchfab.com/3d-models/rifle-m4a1-s-weapon-model-cs2-4ced85fd77e04b71ade5ab11cb28c529) | [6lucius](https://sketchfab.com/6lucius) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `mac10_fp.glb` | [MAC 10 Low Poly](https://sketchfab.com/3d-models/mac-10-low-poly-7cb45bc87e4f4896910e7e99ed8047da) | [wafla](https://sketchfab.com/sharikk) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `mag7_fp.glb` | [MAG - 7 Gun 3D Model](https://sketchfab.com/3d-models/mag-7-gun-3d-model-ca36a4fdc3bc400584b72cbbd403552d) | [BrOkiE FF](https://sketchfab.com/mafujarrahaman123) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `mp5sd_fp.glb` | [MP5-SD CSGO Weapon (with UV and Texture Maps)](https://sketchfab.com/3d-models/mp5-sd-csgo-weapon-with-uv-and-texture-maps-c09618f70acb4d4797c4959fcdacfad6) | [Prabhu Ram](https://sketchfab.com/virtualmakes) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `mp9_fp.glb` | [MP9](https://sketchfab.com/3d-models/mp9-653b54b4278a4855bcb841702f25544b) | [Firewarden3D](https://sketchfab.com/Firewarden) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `nova_fp.glb` | [Shotgun - NOVA](https://sketchfab.com/3d-models/shotgun-nova-8c091501adeb493a997544fee3da50f6) | [Beerus](https://sketchfab.com/beerusu798) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `p2000_fp.glb` | [P2000](https://sketchfab.com/3d-models/p2000-eee42eac35004d15a97c20eae00cbf14) | [davidthe19th](https://sketchfab.com/davidthe19th) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `p250_fp.glb` | [Sig Sauer p250](https://sketchfab.com/3d-models/sig-sauer-p250-66fd4a4ffcb64edfac68131c5ff4973c) | [yarogor](https://sketchfab.com/yarogor) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `sawedoff_fp.glb` | [Sawed-off Shotgun](https://sketchfab.com/3d-models/sawed-off-shotgun-6e8892e053d247eab1cad53ba456397e) | [LiliumLetifer](https://sketchfab.com/LiliumLetifer) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `sg553_fp.glb` | [Sg 553](https://sketchfab.com/3d-models/sg-553-8505a1dfd71e44f7abe0c0cdc8b35ad1) | [Osho Saklani](https://sketchfab.com/osho.akki) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `smoke_fp.glb` | [M18 Smoke Grenade](https://sketchfab.com/3d-models/m18-smoke-grenade-6dbb48151a9147b4830aa7bf55fc8282) | [RedRogueXIII](https://sketchfab.com/RedRogueXIII) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `ssg08_fp.glb` | [ssg 08| Fever Dream](https://sketchfab.com/3d-models/ssg-08-fever-dream-3f3daf78b04149aa867abfba231fadf8) | [Rifeor](https://sketchfab.com/Rifeor) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `tec9_fp.glb` | [tec-9](https://sketchfab.com/3d-models/tec-9-377b7dc278754029822563d56c1f986e) | [Diamonddogkz](https://sketchfab.com/Diamonddogkz) | [CC-BY-SA-4.0](http://creativecommons.org/licenses/by-sa/4.0/) |
| `ump45_fp.glb` | [Ump.45](https://sketchfab.com/3d-models/ump45-152fc06d0f484056a3748f3c10771a1b) | [Rahul Kumar Dey](https://sketchfab.com/Elementbreeder) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `usps_fp.glb` | [CSGO USP-S](https://sketchfab.com/3d-models/csgo-usp-s-ce3e494710244aad82ac01472bf9123d) | [Josby](https://sketchfab.com/Josby) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `xm1014_fp.glb` | [Shotgun M4 (XM1014) (outdated)](https://sketchfab.com/3d-models/shotgun-m4-xm1014-outdated-a260ece2f11445b4888b861d4161e2bc) | [buh](https://sketchfab.com/buh-late) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| `zeus_fp.glb` | [TASER | Zeus x27 Gun Model (CS2)](https://sketchfab.com/3d-models/taser-zeus-x27-gun-model-cs2-189152d969c44236be6bff9c5542c67b) | [6lucius](https://sketchfab.com/6lucius) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |

CC BY 4.0 and CC BY-SA 4.0 require these credits to stay visible to players (for example in a Credits screen or the store page).

**Licence notes**
- `tec9_fp.glb` is **CC BY-SA 4.0**: the converted file must be shared under the same licence.
- `glock_fp.glb` is under the **Sketchfab Standard** licence: it may ship inside a game, but not as a separate
  downloadable asset, and only if it was obtained under that licence.
- Not included because they are non-commercial (NC) licences: P90, HE grenade, molotov, decoy. The HE grenade and
  knife therefore still use the drawn-in-code models.

## Code libraries
- **PeerJS** (online play) — MIT licence, https://github.com/peers/peerjs

## Realistic textures, skies and soldiers (all CC0 1.0)
- **Surface textures** (`public/textures/*`) — photo-scanned sets by **Poly Haven** (https://polyhaven.com) and **ambientCG**
  (https://ambientcg.com), taken from the npm packages `com.mavrodiev.asset-library` and `fitout-assets`.
- **Skies** (`public/hdri/*`) — **HDRI Haven / Poly Haven**, taken from the npm package `aframe-enviropacks`.
- **Human body, clothes and boots** (`public/models/soldier_human.glb`, `public/models/soldier/*`) — **MakeHuman** CC0 data, taken from
  the npm package `ara3d-data`. Posed, simplified and repainted; vest, pouches, helmets and other gear were made for this game.
- Everything was resized, recoloured and packed by the scripts in `tools/realism/`.
- The third-person rifles (`ak47_tp.glb`, `m4a1s_tp.glb`) are lighter versions of the AK-47 and M4A1-S models credited above.
