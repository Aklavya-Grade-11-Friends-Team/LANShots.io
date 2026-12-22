# LAN FPS
Offline team-deathmatch FPS for a school LAN. Host PC runs `start-server.bat`; others open the printed http:// URL in a browser.

## Milestone 5: weapon system
- Guns: AR, SMG, Shotgun (all numbers in `client/src/config.js`). Pick your spawn weapon in the lobby, on the pause screen, or with 1/2/3 while dead.
- Controls: WASD, Space, mouse, hold left mouse to shoot (shotgun: click), R reload, 1/2/3 or mouse wheel switch weapon, Tab scoreboard, Esc = pause + Settings.
- Settings page: sensitivity, invert Y, FOV, volume, camera recoil, weapon bob, FPS counter, 5 crosshair styles (+ size/thickness/gap/opacity/color). Saved in the browser.
- Health bar top-right (green -> yellow -> red), ammo bottom-right, hit markers, damage-direction arcs, kill feed.
- Server is authoritative for shots, ammo, reload, damage, regen, spawn protection.
- Additional controls and rules: Sniper (body shot leaves 10 HP; headshot kills), 25% health on kill, 4-second/4 HP regeneration, crouch when stationary, capped recoil, infinite ammo with magazine reloads, manual respawn with Space, aim assist (20% default), and FPS toggle with Backquote (`).
- Supplied `.glb` map, character, and weapon models are loaded from `client/assets/models/`.

Hard-refresh the browser (Ctrl+Shift+R) after updating files.
`server/vendor/ws` is the bundled ws library (no npm install needed).
