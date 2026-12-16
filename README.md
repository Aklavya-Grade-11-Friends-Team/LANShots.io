# LANShots.io

I'm a student building a LAN-only multiplayer first-person shooter, and I want you to continue as my lead developer. Milestone 4 is DONE (a startup UI bug was just fixed; pending my two-PC test). Start at Milestone 5 (the weapon system below). I'll paste/attach my repo files so you can see the current code.

## Goal
A team deathmatch (TDM) FPS that works with NO internet. All school PCs are Windows and wired on the same LAN. One PC (the host) runs the server, and everyone else joins by opening http://<host-ip>:3000 in a browser (must type http://, not https). Players: min 2, max 10. Bots are planned for later.

## How I work
- I build ONLY at school. I push to GitHub at the end of each session. I have full admin access on school PCs. Tools: VS Code + git.
- Only the host PC needs Node; others use a browser. I use a portable Node zip in lan-fps/node/ (gitignored). start-server.bat uses node\node.exe if present, else system node.
- Firewall: allow Node on private networks, or PowerShell as admin: New-NetFirewallRule -DisplayName "LAN FPS" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
- After changing client files, hard-refresh the browser (Ctrl+Shift+R) to avoid cached JS.

## Tech decisions (already made)
- Client: plain JS ES modules + three.js r160 vendored in client/lib/three/three.module.js via importmap. NO CDN, NO bundler, NO build step.
- Server: Node.js ES modules; one http server (static files from ./client) + WebSocket (ws 8.18.0 vendored in server/vendor/ws, imported from ./vendor/ws/wrapper.mjs; no npm install). Port from PORT env or 3000. WIN_SCORE env overrides the 20-kill limit (for testing).
- Plain http: "Not secure" is harmless; do NOT use secure-context-only APIs. WebSocket is ws://${location.host}.
- Movement: each client simulates its own movement and reports position (state ~20 Hz); the SERVER is authoritative for shots/hits, health, kills, respawns, teams and match state.
- Map data in client/src/map.js (BOXES, toAABB, rayBox; no three.js imports) is shared by the client renderer and the server hit checks (server imports ../client/src/map.js).
- Testing note: I can only test with simulated WebSocket clients and node --check; real-browser UI must be checked carefully by reading code (an earlier bug was that the overlay UI was never initialised on page load, fixed by calling refreshUI() at startup).

## Protocol (JSON over WebSocket) - current
- client->server: {t:'join',name}, {t:'team',team:1|2}, {t:'start'}, {t:'state',x,y,z,yaw}, {t:'shoot',dx,dy,dz}
- server->client: {t:'welcome',id}, {t:'full'}, {t:'snap',ph:'lobby'|'playing'|'ended',sc:[red,blue],win:0|1|2,players:[{id,name,team,x,y,z,yaw,hp,alive,k,d}]} at 20 Hz, {t:'respawn',x,z}, {t:'shot',ox,oy,oz,ex,ey,ez}, {t:'kill',killer,victim}
- Current combat (to be replaced by the weapon system): one gun, 20 dmg, 90 ms fire gap, ray vs wall AABBs and player AABBs (0.8x1.8x0.8), no friendly fire, respawn after 3 s.

## Current code
lan-fps/
  package.json (type: module), .gitignore (node_modules/, node/), start-server.bat, README.md
  server/server.js; server/vendor/ws/
    (server holds: players Map, phase lobby/playing/ended, score, hidden spawn points re-rolled randomly every 8 s outside walls, respawn() picks the spawn farthest from living enemies, startMatch/endMatch, shoot(), snapshot loop)
  client/index.html  HUD (#score, #hp, #feed, #dead, #board) + overlay sections: s-name (name + Connect), s-lobby (rosters, Join Red/Blue, Start), s-resume (click to play), s-end (win screen)
  client/src/main.js    renderer, UI state machine refreshUI() (called at startup, on snapshots, on pointer-lock changes), connect flow, hold-LMB auto-fire, tracers, kill feed, Tab scoreboard, sends state 20 Hz
  client/src/player.js  Player: WASD + jump, gravity, AABB collision, yaw/pitch camera
  client/src/world.js   buildWorld(scene) -> {colliders}
  client/src/map.js     BOXES (60x60 arena, walls, cover), toAABB, rayBox
  client/src/net.js     connect(name,onMsg) -> {send}; emits {t:'closed'} on disconnect
  client/src/remote.js  Remotes: placeholder model (torso colored by team, head, gun, swinging legs) + name tag, hidden when dead, smoothed
One git branch per milestone, clear commits.

## Game rules
- Team deathmatch, 2 teams (Red=1, Blue=2). NO auto-balance: each player picks a team in the lobby. Uneven teams allowed. Match needs >=1 player per team. Anyone can press Start. First team to 20 kills wins -> win screen -> lobby after 10 s. No friendly fire. Late joiners pick a team and spawn straight in.
- Spawn points are hidden (no visible pads) and shuffled randomly around the map every 8 s.
- Controls: WASD + mouse look + jump. No crouch/sprint at first. Bots later: server-side entities using the same input path as real players.

## WEAPON DESIGN (Milestone 5; follow exactly; keep all numbers in one config object)
- Server-authoritative. Client sends fire/reload/switch with aim direction; server validates and resolves everything. All guns are hitscan (instant ray). No lag compensation initially.
- Player: 100 HP, slow regen after 5 sec, spawn with full health + ammo on respawn, 3 s spawn protection, before spawn, give option to choose which gun
- AR: full auto, 600 RPM, 22 dmg body, head x2.0, mag 30, reserve 120, reload 2.2 s, spread 0.5 deg standing / 1.5 moving / 3.0 airborne, falloff 30 m to 70 m down to 70%, switch 0.5 s. TTK about 0.40 s.
- SMG: full auto, 900 RPM, 14 dmg body, head x1.5, mag 40, reserve 140, reload 1.8 s, spread 1.2 / 2.5 / 4.0 deg, falloff 15 m to 40 m down to 50%, switch 0.4 s. TTK about 0.47 s.
- Shotgun: semi-auto, 60 RPM, 10 pellets x 10 dmg, head x1.5 per pellet, mag 6, reserve 24, reload 0.5 s per shell (interruptible by fire or switch, loaded shells kept), pellet cone 4.0 / 5.5 / 7.0 deg, falloff 6 m to 18 m down to 20%, switch 0.6 s. One ammo per shot, not per pellet. Sum pellet damage per target into one damage event.
- Shot resolution (server): validate alive/not reloading/ammo/cooldown (server timestamps) -> spend ammo -> per pellet add random spread in a cone -> ray vs wall AABBs and player hitboxes (head sphere ~0.25 m, body capsule ~0.35 m radius), nearest hit wins -> damage = base x headshot mult x falloff(distance), where falloff is 1.0 until start distance then linear to the minimum at end distance -> apply damage, handle death/score/respawn -> broadcast results.
- Weapon state machine: idle, firing, reloading, switching, dead. Empty mag + fire auto-reloads. Switching cancels a reload (restarts later). Can't fire while reloading or switching (shotgun reload can be interrupted).
- Recoil is visual only on the client (camera kick, eases back); spread is server-side and grows when moving/airborne/sustained fire, recovering over about 0.3 s.
- Messages: client->server fire, reload, switchWeapon; server->clients shotFired, hit, kill, ammoUpdate (owner only), weaponState, respawn.
- Client feedback: muzzle flash, tracer, per-weapon sounds, hitmarker (headshot/kill variants, only after server confirms), damage direction indicator, kill feed, ammo HUD.
- Map collision data must be shared by server and client.
(Gun choice happens before spawning: plan to put a loadout picker in the lobby and on each death/respawn screen. No sound files exist yet; generate simple sounds with WebAudio or wait for my assets.)

## Assets (I supply them)
Models as .glb (1 unit = 1 meter), textures <= 2048px, sounds as .ogg/.mp3. Use placeholders until my assets arrive.

## Milestones
1-4. Skeleton, multiplayer core, combat basics, lobby/teams/match flow: DONE (startup UI bug fixed).
5. Weapon system per the design above (AR, SMG, shotgun, ammo, reload, spread, headshots, falloff, regen, spawn protection, loadout choice, hit feedback, ammo HUD).
6. Integrate my assets (map, player models, weapons, sounds); polish; LAN test with up to 10 PCs; then bots.

## How to work with me
- Give complete files, not fragments, with exact paths, plus Windows commands to run.
- Keep each step small and testable (e.g. two browser tabs on one PC).
- Explain decisions briefly; I'm a student, so teach me as we go.
- Never use external CDNs or online services at runtime; everything must run offline.
- Ask me before changing any decision above.
- End every reply with an updated copy of this handoff prompt, including current status.

Current status: Milestone 4 delivered and the startup-screen bug fixed (lan-fps-m4-fix.zip). I'm re-testing lobby/teams/match on two PCs. Next: Milestone 5 (weapons).