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
Server: Node ES modules; http (static from ./client, no-cache) + ws 8.18.0 vendored (server/vendor/ws/wrapper.mjs). PORT env or 3000; WIN_SCORE env sets the default kill limit; MIN_MS / END_MS envs shorten the timer/end screen for tests.
Plain http: no secure-context-only APIs. WebSocket is ws://${location.host}.
Movement client-simulated, state ~20 Hz; SERVER authoritative for shots/hits/health/ammo/kills/respawns/teams/match state.
Shared by client+server (no three.js imports): client/src/map.js, config.js (ALL gameplay numbers: player, match options, weapons{rifle,smg,shotgun}, weaponOf(), WEAPON_IDS), combat.js (falloff, raySphere, rayCapsuleY, rayPlayer (slide-aware), randomInCone).
Testing: only simulated WebSocket clients, node --check, Node tests (Player/ViewModel with a three.js stub); real-browser UI must be tested by me.

Protocol (JSON over WebSocket) - current (M6.1)
client->server: join{name}, team{team:1|2}, loadout{w} (gun for the NEXT spawn), opts{time,score} (lobby only), start, state{x,y,z,yaw,pitch,g,sl,ads}, fire{ads,ox,oy,oz,dx,dy,dz}, reload
server->client: welcome{id}, full, snap{ph,sc,win,lim,opt:{time,score},tl (ms left, -1 = no limit),er (ms until end screen closes),players:[{id,name,team,x,y,z,yaw,pt,hp,w,alive,k,d,sl,ads,sp}]} @20Hz, respawn{x,z,prot,w}, shotFired{id,o,end,ends[]}, hit{k:'dealt'|'taken',dmg,head,kill,victim | ox,oz} (owner/victim only), kill{killer,victim,head}, died{by,head,respawnMs}, ammoUpdate{mag,res} (owner), weaponState{id,st:'reloading'|'idle'|'dead',dur} (all)

Code layout (lan-fps/)
package.json, .gitignore, start-server.bat, README.md
server/server.js (players, phases, per-player weapon, spawns, weapon state machine, fire() with pellets, timer/draw, regen/protection tick, snapshots)
client/index.html (HUD, menus, lobby options + gun pickers, team tables, settings)
client/src: main.js (wiring, input, gun pick, ADS/slide camera, loop), config.js, combat.js, map.js, world.js, net.js, player.js (movement, slide, ADS amount using the current gun's numbers, sens, kick, death cam), remote.js (other players, per-gun model, name tags, slide squash, ADS pose), viewmodel.js (first-person gun, 3 styles, same holo sight, separate scene), hud.js, settings.js, crosshair.js, audio.js (WebAudio synth)

Game rules
TDM, Red=1/Blue=2, no auto-balance, uneven allowed, >=1 per team to start, anyone can Start and change the lobby options. Match ends at the kill limit (10/20/30) or the time limit (none/3/5/10 min); higher score wins on time, equal = DRAW. End screen (aligned tables, countdown) -> lobby after 10 s. No friendly fire, late joiners pick a team and spawn in. Hidden spawn points reshuffled every 8 s. Controls: WASD, mouse, Space jump, Shift slide (player slide), LMB fire, RMB ADS (or toggle), R reload, Tab scoreboard, Esc pause/Settings, 1/2/3 on the death screen = gun for the next life.

Weapons (config.js weapons{}; numbers are mine, change on request)
Rifle 600 rpm 22 dmg mag 30/120; SMG 900 rpm 16 dmg mag 40/160, shorter range; Shotgun 80 rpm, 8 pellets x 12 dmg, mag 6/30, heavy falloff. Each player picks ONE gun in the lobby, can use only it during a life, and on death keeps it (default) or changes it, applied at the next spawn (auto respawn after 3 s). 100 HP, regen after 5 s (8 HP/s), 3 s spawn protection (ends on firing). Hitscan, no lag compensation. Head sphere 0.25 m, body capsule 0.35 m (lower while sliding). Slide: Shift while moving (>=3 m/s) on ground, 10 -> 2.5 m/s over 0.9 s, 1.2 s cooldown, jump/wall cancels.

Assets (I supply)
.glb models (1 unit = 1 m), textures <=2048px, .ogg/.mp3 sounds, supplied once the game is playable. Placeholders until then (viewmodel.js buildGun(id) keeps named parts mag, slide, lhand, muzzle, dot; remote.js gunMesh(id) keeps userData.flash; audio.js SOUNDS can be swapped for files).

Deadshot.io inspiration (not copying; LAN-only, so no shop/locker/accounts/coins/challenges/party/region)
Done: top score bar + timer, HP/ammo layout, elimination banner, slide hint, "Eliminated by" wording, end-screen tables. Candidates still open: Leave Match on pause menu, Play Again / Return to Lobby buttons, Ping column (needs ping measurement), spectate killer while dead, manual respawn on Space.

Milestones
1-6 DONE. 6.1 (current): timer + options + draw + gun select/change on death + end-screen alignment, DELIVERED as lan-fps-m6.1.zip (server verified with simulated clients; browser UI NOT yet tested by me). 7: integrate my assets, polish, 10-PC LAN test, then bots.

How to work with me
Complete files with exact paths + Windows commands; small testable steps; explain briefly (I'm a student); no external CDNs/online services at runtime; ask before changing any decision above; end every reply with this updated handoff prompt.

Current status
M6.1 awaiting my browser test (two windows): lobby options + gun buttons, death-screen keys 1-3, timer in the score bar, end-screen alignment, ADS dot on SMG/Shotgun. Open questions: manual respawn on Space? Ping column / Play Again buttons? More guns (sniper)? Next: fix whatever my test finds, then extras I pick, then Milestone 7.

no need of ping, give fps if pressing "`", toggle
Manual spawn
add aim assist (default at 20%)
I am thinking of adding sniper also, if body shot, leave player at 10 hp, if headshot, then oneshot dead
on kill, regen health by 25%
normal rate is start 4s after damage, 4hp per second
if the player is not moving, then he should crouch
Add recoil, more for shotgun, almost none for for smg and highest for sniper, capped to some limit instead of infinitely going up
I also added map
infinite ammo, but you should not remove the reloading
only show the remaining ammo count, for eg, if i shoot a bullet from a gun that has 40 bullets, then it should show 39, there is no fraction as the number of bullets is infinite
I have added almost all the models