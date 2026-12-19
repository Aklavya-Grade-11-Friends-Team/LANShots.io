LANShots.io — handoff

I'm a student building a LAN-only multiplayer first-person shooter; continue as my lead developer.

Goal

Team deathmatch FPS, NO internet. School PCs are Windows on one wired LAN. One PC (host) runs the server; others open http://<host-ip>:3000 (http, not https). 2-10 players. Bots later.

How I work
I build ONLY at school and push to GitHub at the end of each session. Full admin on school PCs. Tools: VS Code + git.
Only the host needs Node (portable zip in lan-fps/node/, gitignored; node/ may still be tracked: run git rm -r --cached lan-fps/node). start-server.bat uses node\node.exe if present.
Firewall: allow Node on private networks, or admin PowerShell: New-NetFirewallRule -DisplayName "LAN FPS" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
After changing client files, hard-refresh (Ctrl+Shift+R). Test with two separate browser windows (background tabs stop sending state).
Tech decisions (made)
Client: plain JS ES modules + three.js r160 vendored (client/lib/three/three.module.js) via importmap. NO CDN/bundler/build.
Server: Node ES modules; http (static from ./client, no-cache) + ws 8.18.0 vendored (server/vendor/ws/wrapper.mjs). PORT env or 3000; WIN_SCORE env overrides the 20-kill limit.
Plain http: no secure-context-only APIs. WebSocket is ws://${location.host}.
Movement client-simulated, state ~20 Hz; SERVER authoritative for shots/hits/health/ammo/kills/respawns/teams/match state.
Shared by client+server (no three.js imports): client/src/map.js, config.js (ALL gameplay numbers), combat.js (falloff, raySphere, rayCapsuleY, rayPlayer (slide-aware), randomInCone).
Testing: only simulated WebSocket clients, node --check, Node tests (Player/ViewModel via a three.js loader hook); real-browser UI must be tested by me.
Protocol (JSON over WebSocket) - current (M6.1)

client->server: join{name}, team{team:1|2}, loadout{w:'rifle'|'smg'|'shotgun'} (gun for the NEXT spawn), opts{time,score} (lobby only), start, state{x,y,z,yaw,pitch,g,sl,ads}, fire{ads,ox,oy,oz,dx,dy,dz}, reload
server->client: welcome{id}, full, snap{ph,sc,win,lim,opt:{time,score},tl (ms left, -1 = no limit),er (ms until end screen closes),players:[{id,name,team,x,y,z,yaw,pt,hp,w,alive,k,d,sl,ads,sp}]} @20Hz, respawn{x,z,prot,w}, shotFired{id,o,end,ends[]}, hit{k:'dealt'|'taken',dmg,head,kill,victim | ox,oz} (owner/victim only), kill{killer,victim,head}, died{by,head,respawnMs}, ammoUpdate{mag,res} (owner), weaponState{id,st:'reloading'|'idle'|'dead',dur} (all)

Code layout (lan-fps/)

package.json, .gitignore, start-server.bat, README.md
server/server.js (players, phases, spawns, weapon state machine idle/firing/reloading/dead, fire() resolution, regen/protection tick, snapshots)
client/index.html (HUD, menus, settings)
client/src: main.js (wiring, input, ADS/slide camera, loop), config.js, combat.js, map.js, world.js, net.js, player.js (movement, slide, ADS amount, sens, kick, death cam), remote.js (other players, name tags, slide squash, ADS pose), viewmodel.js (first-person gun with holo sight + animations, separate scene), hud.js, settings.js, crosshair.js, audio.js (WebAudio synth)

Game rules

TDM, Red=1/Blue=2, no auto-balance, uneven allowed, >=1 per team to start, anyone can Start, first to 20 wins -> win screen -> lobby after 10 s, no friendly fire, late joiners pick a team and spawn in. Hidden spawn points reshuffled every 8 s. Controls: WASD, mouse, Space jump, Shift slide, LMB fire, RMB ADS (or toggle), R reload, Tab scoreboard, Esc pause/Settings.

Weapon design (config.js, ONE gun: Rifle)

100 HP, regen after 5 s (8 HP/s), 3 s spawn protection (ends on firing). 600 RPM auto, 22 dmg, head x2, mag 30/res 120, reload 2.2 s, spread 0.5 stand/1.5 move/3.0 air/2.0 slide (deg half-angle), falloff 30-70 m to 70%. Hitscan, no lag compensation. Head sphere 0.25 m, body capsule 0.35 m (lower while sliding: head 0.95 m, body top 0.7 m). Recoil visual only. ADS: 0.16 s, FOV x0.65, spread x0.35, walk x0.65, recoil x0.6, sens x settings.adsSens (0.7), reload cancels. Slide: Shift while moving (>=3 m/s) on ground, 10 -> 2.5 m/s over 0.9 s, 1.2 s cooldown, eye 1.0 m, jump/wall cancels.

Decisions I made in M6 (change on request)

Single weapon is the Rifle; removed loadouts/switching/shotgun/SMG; ADS spread uses the fire message's ads flag; sliding/ADS flags are client-reported (trusted on a LAN); remote slide = squashed placeholder body.

Assets (I supply)

.glb models (1 unit = 1 m), textures <=2048px, .ogg/.mp3 sounds, supplied once the game is playable. Placeholders until then (viewmodel.js buildGun() keeps named parts mag, slide, lhand, muzzle, dot; remote.js gunMesh() keeps userData.flash; audio.js SOUNDS can be swapped for files).

Deadshot.io inspiration (not copying; LAN-only, so no shop/locker/accounts/coins/challenges/party/region/classes/map+mode pickers)

Done: top score bar, HP/ammo layout, elimination banner, slide hint. Candidates next: match timer (+ tie rule), Leave Match on pause menu, end screen table (Name/K/D/Ping) with Play Again / Return to Lobby, "Eliminated by" death screen with respawn on Space, spectate killer while dead.

Milestones

1-5 DONE. 6 (current): one gun + ADS + sliding + HUD pass DELIVERED as lan-fps-m6.zip (server + player logic verified with simulated clients; browser UI NOT yet tested by me). 7: integrate my assets, polish, 10-PC LAN test, then bots.

How to work with me

Complete files with exact paths + Windows commands; small testable steps; explain briefly (I'm a student); no external CDNs/online services at runtime; ask before changing any decision above; end every reply with this updated handoff prompt.

Current status

M6.1 delivered (lan-fps-m6.1.zip, files to copy over lan-fps/): match timer with lobby options (time 0/3/5/10 min, kill limit 10/20/30), DRAW when time ends level, gun picked in the lobby (Rifle / SMG / Shotgun) and used for the whole life, death screen lets you keep it or press 1/2/3 to change for the next spawn, end screen rebuilt as aligned tables (VICTORY / DEFEAT / DRAW + countdown). Server tested with simulated clients (options, weapons, pellets, timer draw, rematch); browser UI NOT yet tested by me.
Decisions in M6.1 (change on request): three guns with numbers in config.js weapons{} (SMG 900 rpm 16 dmg, Shotgun 8 pellets x 12 dmg, 80 rpm, mag 6); gun change applies at the next spawn (auto respawn after 3 s stays); anyone in the lobby can change the match options; Shotgun is hold-to-fire (pump rate); end screen has a countdown, not Play Again/Return buttons; Ping column not added (we do not measure ping yet). Test shortcut: env MIN_MS=2000 makes one "minute" 2 s; END_MS shortens the end screen.
Next: my browser test (two windows): lobby options + gun buttons, death screen keys 1-3, timer in the score bar, end-screen alignment, ADS dot on SMG/Shotgun. Then Milestone 7.
