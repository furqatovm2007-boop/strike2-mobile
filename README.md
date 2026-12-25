# Strike2 Mobile

A browser first-person shooter for phones and desktop (Three.js + TypeScript + Vite).

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build to dist/
npm start        # serve dist/ with server.js
```

- 32 weapons (rifles, SMGs, shotguns, snipers, pistols, Zeus, knife, 3 grenades). Pick a primary and a pistol under **🔫 LOADOUT** in the lobby or pause menu.
- Start screen → home hub (soldier on show, PLAY / FRIENDS-ONLINE / LOADOUT) → mode, map and **bot difficulty** (Easy / Normal / Hard).
- **Bomb Defusal 5v5** (offline vs bots): rounds with no respawn; Terrorists plant the bomb at A or B (hold PLANT / E for 3.2 s),
  Counter-Terrorists defuse it (hold DEFUSE / E for 5 s, bomb timer 40 s). Win by eliminating the other side, by the bomb, or by the
  clock. Round money ($3250 win / $1400 loss), first to 8 rounds or most rounds when the match time (5/10/15/20 min) runs out.
  Dead players spectate teammates. Play CT or T with SWITCH SIDE on the home screen.
- **Team Deathmatch**: team kill score until the match time runs out, then a results screen.
- **Buy menu**: you spawn with a knife and your loadout pistol and $4000; the buy menu opens for 15 s after every spawn
  (cart button or **B** reopens it while time remains). Kills pay $300. Bots really shoot: you can die and respawn.
- 6 maps: Dustline, Mirage Yard, Cargo Aim, Samarkand Bazaar, Highrise Office, Pit Arena.
- **👥 FRIENDS / ONLINE**: every player gets a 6-letter friend code. Create a party, invite friends (or send the
  invite link / Telegram link), split into CT and T (up to 5 v 5) and play team deathmatch together.
  Connections are browser-to-browser (WebRTC via [PeerJS](https://peerjs.com)); the party leader's browser hosts the
  match and no game server or database is needed. The free public PeerJS broker only introduces the players.
  To use your own broker run `npx peerjs --port 9000` and open the game with `?peer=your-host:9000`.
- 3D models go in `public/models/` — see [MODELS_GUIDE.md](MODELS_GUIDE.md).
- Turning a raw `.glb` into a mobile-ready weapon: [tools/weapon-pipeline](tools/weapon-pipeline/README.md).
- Third-party asset credits: [CREDITS.md](CREDITS.md).
