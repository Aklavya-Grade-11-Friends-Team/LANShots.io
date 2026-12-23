# LANSHOTS.IO
Offline browser FPS for a school LAN. The host PC runs `start-server.bat`; everyone else opens `http://<host-ip>:3000` in a browser.

## Playing
- Join, pick a gun, press "I'm ready". The match starts when everyone is ready.
- Modes: Teams, Solo (everyone against everyone), Guns (two kills give you the next gun).
- Bots: "fill teams to 1 / 3 / 5" in the lobby, so you can also play alone. People replace bots.
- Controls: WASD, Space jump / spawn, Shift slide (running) or crouch (standing still), left mouse shoot, right mouse aim, R reload, Q or mouse wheel = pistol, Tab scoreboard, Esc settings, 1-4 on the death screen = next gun, ` = FPS counter.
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
- Maps: copy `.glb` files into `client/assets/maps/` and restart the server. A Map button then appears in the lobby (the name is the file name). 1 unit = 1 m, floor at height 0, teams start at the two ends of the Z axis. Objects whose name starts with "jump pad" launch players. `client/assets/map.glb` stays the first map ("Arena").
- Characters: copy `.glb` files into `client/assets/chars/` and restart the server. They must use the same skeleton as the current ones.
- Run `check-files.bat` first: it tells you in plain words which files cannot be used and why.
- Guns: `client/assets/guns/`, grip points and moving parts are set in `client/src/guns.js`.

Hard-refresh the browser (Ctrl+Shift+R) after updating files.
`server/vendor/ws` is the bundled ws library (no npm install needed).
