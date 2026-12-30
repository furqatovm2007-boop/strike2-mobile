# Strike2 Mobile

A browser first-person shooter for phones and desktop (Three.js + TypeScript + Vite).

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build to dist/
npm start        # serve dist/ with server.js
```

- 33 weapons (rifles, SMGs, shotguns, snipers, pistols incl. twin pistols, Zeus, knife, 3 grenades). Pick a primary and a pistol under **🔫 LOADOUT** in the lobby or pause menu.
- Start screen → home hub (soldier on show, PLAY / FRIENDS-ONLINE / LOADOUT) → mode, map and **bot difficulty** (Easy / Normal / Hard).
- **Bomb Defusal 5v5** (offline vs bots): rounds with no respawn; Terrorists plant the bomb at A or B (hold PLANT / E for 3.2 s),
  Counter-Terrorists defuse it (hold DEFUSE / E for 5 s, bomb timer 40 s). Win by eliminating the other side, by the bomb, or by the
  clock. Round money ($3250 win / $1400 loss), first to 8 rounds or most rounds when the match time (5/10/15/20 min) runs out.
  Dead players spectate teammates. Play CT or T with SWITCH SIDE on the home screen.
- **Team Deathmatch**: team kill score until the match time runs out, then a results screen.
- **Buy menu**: you spawn with a knife and your loadout pistol and $4000. For 15 s after every spawn the **BUY** button
  at the bottom of the screen (or **B**) opens and closes the shop. Kills pay $300. Bots really shoot: you can die and respawn.
- **Slide:** press crouch while running (C / Ctrl on a keyboard); jumping out of it keeps the speed.
- **Deagle Duel** (offline, 1v1 or 2v2): Deagle and knife only, 45 s rounds, first to 8; when time runs out the side with more health wins.
- **Guns on the floor** (Aqua Hall): no shop there; walk over a gun to take your first one, press the TAKE button (or **E**) to swap. Guns return after 12 s.
- 14 maps, all invented places of our own design. Two classic-size bomb maps: Salt Town (desert traders' town with a dye works)
  and Lemon Coast (stone harbour town with an olive press and a sea terrace). Six big 8v8 maps: Polar Lab (aurora, laboratory, ice cave), Lost Island
  (lighthouse, bunker, fishing village on the water), Neon District (rainy night city, metro, rooftops), Red Canyon
  (rope bridge, tunnels, mining town), Iron Port (cargo ship, container maze, warehouse) and Sky Terminal (two-floor hall, airliner cabin, hangar). Stone Village, Silk Factory, Storm Dam and Snow Lodge for 5v5 bomb matches;
  Aqua Hall (indoor water park) and Duel Deck (rooftop) for short fights.
- **Zombie Infection** (offline): everyone starts human; after 12 s two bots turn. A bite turns a human bot into a zombie,
  dead zombies come back at their spawn. Survive until the clock runs out (up to 5 min) to win.
- **Weapon skins**: the **SKINS** tile on the home screen paints any gun with two colours, a pattern (camo, digital,
  stripes, tiger, carbon, splash) and a sticker. Skins are saved on the device, and friends online see the skin on your main gun.
- **Twin Glocks**: a pistol in each hand (buy menu → PISTOLS, $500), firing left and right in turn.
- 12 agents (6 CT, 6 T). At the start of every bot match a **CHOOSE YOUR AGENT** screen (10 s) shows the agents of your side;
  the arrows under the soldier on the home screen also change it. Your first-person sleeves take the agent's colour, and friends see your agent online.
- **Touch layout editor** (Settings → Controls → CUSTOMIZE BUTTONS): drag to move; tap one button and the SIZE slider resizes only that button
  (ALL resizes every button).
- **Keyboard + mouse**: click to capture the mouse, WASD / arrows move, mouse aims, left click fires, right click scopes,
  Shift walks, Ctrl (hold) or C (toggle) crouches, Space jumps, R reloads, F inspects, E plants / defuses,
  1-3 weapons, 4 / 5 / G grenades, Q or wheel switch, B buy, Tab scoreboard (online), Esc pause.
- **👥 FRIENDS / ONLINE**: every player gets a 6-letter friend code. Create a party, invite friends (or send the
  invite link / Telegram link), split into CT and T (up to 5 v 5) and play team deathmatch together.
  Connections are browser-to-browser (WebRTC via [PeerJS](https://peerjs.com)); the party leader's browser hosts the
  match and no game server or database is needed. The free public PeerJS broker only introduces the players.
  To use your own broker run `npx peerjs --port 9000` and open the game with `?peer=your-host:9000`.
- 3D models go in `public/models/` — see [MODELS_GUIDE.md](MODELS_GUIDE.md).
- Turning a raw `.glb` into a mobile-ready weapon: [tools/weapon-pipeline](tools/weapon-pipeline/README.md).
- Third-party asset credits: [CREDITS.md](CREDITS.md).

## Install on a phone

**Android app (APK):** open
https://github.com/furqatovm2007-boop/strike2-mobile/releases/download/android/strike2-mobile.apk
on the phone, then open the downloaded file and allow "install unknown apps" for your browser when Android asks.
A new APK is built automatically on every push to `main` (`.github/workflows/android.yml`) and installs over the old one.

**Any phone (iPhone too):** open the website, then use the browser menu → *Add to Home screen* (Safari: Share → *Add to Home Screen*).
It opens full screen with its own icon and starts without internet after the first visit.

Build the APK yourself: `npm run build && npx cap sync android`, then open `android/` in Android Studio
(or run `./gradlew assembleDebug` inside `android/`).
