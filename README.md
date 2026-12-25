# Strike2 Mobile

A browser first-person shooter for phones and desktop (Three.js + TypeScript + Vite).

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build to dist/
npm start        # serve dist/ with server.js
```

- 32 weapons (rifles, SMGs, shotguns, snipers, pistols, Zeus, knife, 3 grenades). Pick a primary and a pistol under **🔫 LOADOUT** in the lobby or pause menu.
- 3D models go in `public/models/` — see [MODELS_GUIDE.md](MODELS_GUIDE.md).
- Turning a raw `.glb` into a mobile-ready weapon: [tools/weapon-pipeline](tools/weapon-pipeline/README.md).
- Third-party asset credits: [CREDITS.md](CREDITS.md).
