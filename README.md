# LANSHOTS.IO
Browser FPS for a school LAN (works without internet) and, if you want, for friends at home. The host PC runs `start-server.bat`; everyone else opens `http://<host-ip>:3000` in a browser.

## Playing with friends at home (online)
1. Only on the host PC, once: download `cloudflared-windows-amd64.exe` from Cloudflare (https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), rename it to `cloudflared.exe` and put it into this folder.
2. Start `start-online.bat` instead of `start-server.bat`.
3. After a few seconds the window shows a link like `https://some-words.trycloudflare.com`. Send it to your friends; in the lobby "Copy online link" copies it too.

LAN players keep using the normal address, everybody meets in the same room. The link is new after every start and works as long as the window is open. Anyone who has the link can join, so send it only to friends. Some school networks block such connections; then host from home.

## Playing
- Join, press "Character" to choose who you are (each character can be worn by one player), pick a map and a gun, press "I'm ready". The match starts when everyone is ready.
- Modes: Teams, Solo (everyone against everyone), Guns (two kills give you the next gun).
- Bots: "fill teams to 1 / 3 / 5" in the lobby, so you can also play alone. People replace bots.
- Controls: WASD, Space jump / spawn, Shift slide (running) or crouch (standing still), left mouse shoot, right mouse aim, R reload, Q or mouse wheel = pistol, Tab scoreboard, Esc settings, 1-4 on the death screen = next gun, ` = FPS counter.
- Phones and tablets: open the same address in the browser (the phone must be in the same network, or use the online link) and hold the phone sideways. Left thumb moves, right thumb looks around, buttons do the rest; dragging from Fire also turns the view. Settings > Gameplay has look sensitivity, aim assist and button size.
- Crosshair: Settings > Crosshair (also from the lobby): 12 presets, every part adjustable, and a code to share it with friends.
- Leaving: Esc in a match, then "Leave match" (back to the lobby) or "Leave game" (back to the name screen).
- All gameplay numbers are in `client/src/config.js`.
- Slow PC? Settings > Video > Shadows > Off. (Auto does this by itself.)

## Adding real sounds
1. Copy the files into `client/assets/sounds/`, named after the sound they replace, `.ogg` or `.mp3`.
2. Hard-refresh the browser. Every sound without a file keeps its generated sound.

Several versions of one sound: `step_1.ogg`, `step_2.ogg`, ... A random one is played each time.

Names: shot (rifle), shot_smg, shot_shotgun, shot_sniper, shot_pistol, whizz, impact, shell, switch, magout, magin, bolt, dry, ads, step, land, slide, pad, hit, headshot, kill, medal, assist, hurt, heart, death, fall, spawn, tick, minute, start, win, lose, levelup.

## Adding maps and characters
- Maps: copy `.glb` files into `client/assets/maps/` and restart the server. It then appears under Map in the lobby (the name is the file name). 1 unit = 1 m, floor at height 0, teams start at the two ends of the Z axis. Objects whose name starts with "jump pad" launch players. `client/assets/map.glb` stays the first map ("Arena").
- "Depot" and "Ruins" are built by `tools/make-maps.js` from a list of blocks. Change numbers there, run `node\node.exe tools\make-maps.js`, restart the server.
- Characters: copy `.glb` files into `client/assets/chars/` and restart the server. They must use the same skeleton as the current ones. The lobby picture is drawn automatically (or add `<name>.png`, 128 x 128).
- Run `check-files.bat` first: it tells you in plain words which files cannot be used and why.
- Guns: `client/assets/guns/`, grip points and moving parts are set in `client/src/guns.js`.

Hard-refresh the browser (Ctrl+Shift+R) after updating files.
`server/vendor/ws` is the bundled ws library (no npm install needed).
