LANSHOTS.IO - handoff

I'm a student building a LAN-only multiplayer first-person shooter; continue as my lead developer.

Goal
Browser FPS for up to 10 players, NO internet. School PCs are Windows on one wired LAN. One PC (host) runs the server; others open http://<host-ip>:3000 (http, not https).

How I work
I build ONLY at school and push to GitHub at the end of each session. Full admin on school PCs. Tools: VS Code + git.
Only the host needs Node (portable zip in lan-fps/node/, gitignored; node/ may still be tracked: run git rm -r --cached lan-fps/node). start-server.bat uses node\node.exe if present.
Firewall: allow Node on private networks, or admin PowerShell: New-NetFirewallRule -DisplayName "LAN FPS" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
After changing client files, hard-refresh (Ctrl+Shift+R). Test with two separate browser windows (background tabs stop sending state).

Tech decisions (made)
Client: plain JS ES modules + three.js r160 vendored (client/lib/three/three.module.js) via importmap. NO CDN/bundler/build. Fonts are local files.
Server: Node ES modules; http (static from ./client, ETag/304) + ws 8.18.0 vendored (server/vendor/ws/wrapper.mjs). Env: PORT (3000), WIN_SCORE, MIN_MS / END_MS (shorter timer / end screen for tests).
Plain http: no secure-context-only APIs. WebSocket is ws://${location.host}.
Movement client-simulated, state 20 Hz; SERVER authoritative for shots/hits/health/ammo/kills/respawns/teams/match state/bots.
Lag compensation: the client shows others 0.1 s in the past and sends the server time it saw (rt) with each shot; the server checks the hit against that moment (max 0.3 s back).
Shared by client+server (no three.js imports): client/src/map.js, config.js (ALL gameplay numbers), combat.js.
Assets are found automatically (server/assets.js): sounds in client/assets/sounds, extra maps in client/assets/maps, characters in client/assets/chars. check-files.bat explains what is wrong with a file.
Ammo is shown as "24 / ∞" (decided).
Crosshair (client/src/crosshair.js): lines + dot + ring + shape, size 0 = off; saved in settings.xh; share code "LS1-..."; options and shapes modelled on crosshairzone.com's generator, nothing is loaded from that site.
Leaving: Leave match = lobby, Leave game = name screen. A bot takes the place if bots are on; a team without players ends the match. PCs that stop answering are removed after 5-10 s (PING_MS). Same names become "Name 2".
UI follows my "LANShots.io UI.html" (client/ui.css is taken from it unchanged), 1280x720 scaled to the window. Additions on top of the design: Sniper button, lobby rows Map (only if there is more than one) / Mode / Bots / Bot skill, damage numbers, medals, kill feed icons, A and Hit columns, MVP tag, new settings rows.

Protocol (JSON over WebSocket) - current (M7.3)
client->server: join{name}, team{team:1|2}, loadout{w} (gun for the NEXT spawn), opts{map,time,score,mode:'tdm'|'ffa'|'gun',bots:0|1|3|5,skill:'easy'|'normal'|'hard'} (lobby only), ready{r} (in a running match = join it), spawn (after 3 s dead), state{x,y,z,yaw,pitch,g,sl,ads} (sl 1=slide 2=crouch), fire{ads,ox,oy,oz,dx,dy,dz,rt}, reload, switch (main gun <-> pistol), leave (leave the match, stay in the room)
server->client: welcome{id,maps:[{file,name}]}, full, snap{n (server ms),ph,sc,win (team, or player id in solo modes),lim,opt,tl,er,players:[{id,name,team,x,y,z,yaw,pt,hp,w,alive,k,d,a,ac,bt,sl,ads,sp,rd,ig,sk,g}]} @20Hz, respawn{x,y,z,prot,w}, weapon{w}, shotFired{id,o,end,ends[]}, hit{k:'dealt'|'taken',dmg,head,kill,victim,vid | ox,oz}, kill{killer,victim,head,kid,vid,team,w,mu,st,aid,dx,dz}, died{by,head,respawnMs,hp,w}, ammoUpdate{mag,res} (res -1 = infinite), weaponState{id,st:'reloading'|'idle'|'dead',dur}

Code layout (lan-fps/)
package.json, .gitignore, start-server.bat, check-files.bat, README.md
server/: server.js (rules), bots.js (bot brain), nav.js (walkable squares on all floors, drops, jump pads, path finding), assets.js (finds sounds/maps/characters), check.js (file checker)
client/index.html, ui.css (from my design), game.css (extra screens)
client/assets: map.glb (first map, "Arena"), maps/ (extra maps), chars/ (12 skins, one shared skeleton), guns/ (rifle, smg, shotgun, sniper, pistol), fonts/, sounds/ (real sound files, named after the sound; step_1, step_2 = random versions)
client/src: main.js (wiring, input, loop), config.js, combat.js, map.js, glb.js (model loader), guns.js (gun parts, animation, grips, icons), rig.js (character + arm/leg IK), remote.js (other players, deaths, dropped guns), viewmodel.js (first-person arms + gun), player.js (movement, recoil), aimassist.js, world.js (sky, sun shadows, edge wall, hills), fx.js (bullet marks, sparks, casings, dust), hud.js, settings.js, crosshair.js, audio.js (synth sounds, file replacement, announcer), net.js

Game rules
Modes: Teams (TDM), Solo (everyone against everyone), Guns (gun game: smg, rifle, shotgun, sniper, pistol, 2 kills each).
Red=1/Blue=2, new players go to the smaller team, Switch team in the lobby, uneven allowed. Starts when everyone is ready and both teams have a player (Solo/Guns: 2 players). Ends at 10/20/30 kills or none/3/5/10 min; equal = DRAW. End screen 10 s -> lobby. No friendly fire in Teams; late joiners can join a running match. Manual respawn: Space after 3 s. Random skin per player; shirt in team colour (Solo/Guns: own colours).
Bots fill each side to 1/3/5 (default off), Easy/Mid/Hard; a person replaces a bot. They use all floors, ramps, drops and jump pads.
100 HP. Regen starts 4 s after damage, 4 HP/s. Kill = +25 HP. Assist = 30+ damage. 3 s spawn protection (ends on firing).
Shift = slide when running, crouch when standing still. Aim assist default 20 %. ` toggles FPS. No ping. Controls: WASD, Space, LMB, RMB aim, R, Q or wheel = pistol, Tab, Esc settings, 1-4 on the death screen.
Shadows: Auto switches them off after 3 slow seconds (below about 42 FPS).

Weapons (config.js weapons{}), infinite ammo with reloading
Rifle 600 rpm, 22 dmg, mag 30. SMG 900 rpm, 16 dmg, mag 40. Shotgun 80 rpm, 8x12 dmg, mag 6. Sniper 45 rpm, body 90 (leaves 10 HP), head kills, mag 5, scope. Pistol (everyone's second gun) 380 rpm, 26 dmg, mag 12, one shot per click.
Recoil moves the real aim, capped (degrees per shot / cap): SMG .1/.7, Rifle .5/3.5, Shotgun 4.5/8, Sniper 7/9.

Milestones
1-6.1 DONE. 7 map, guns, characters, UI DELIVERED. 7.1 bots, 2 new modes, pistol, lag compensation, shadows, effects, deaths, sounds, HUD additions DELIVERED. 7.2 (current): automatic sounds/maps/characters, map picker, file checker, bots on all floors DELIVERED. 7.3 (current): leave match / leave game, Settings buttons outside a match, crosshair page (presets, editor, share code), bug fixes DELIVERED as lan-fps-m7.3.zip (tested by the developer with scripts and one browser). Left: my own test, 10-PC LAN test, then the assets I send.

How to work with me
Complete files with exact paths + Windows commands; small testable steps; explain briefly (I'm a student); no external CDNs/online services at runtime; ask before changing any decision above; end every reply with this updated handoff prompt.

Current status
M7.3 awaiting my test. Not tested yet: real mouse lock on school PCs, sounds and announcer by ear, 10 PCs at once. Waiting for from me: test results, real sound files, rigged Banana, more maps, more animations. No open questions.
