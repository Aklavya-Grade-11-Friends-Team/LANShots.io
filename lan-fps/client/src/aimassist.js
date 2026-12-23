// Aim assist (Settings > Controls, 0-100 %, default 20 %). It only helps YOU aim; the server still decides every hit.
// Near a visible enemy: 1) the mouse gets slower, 2) the aim gently follows the enemy, but only while you are aiming or shooting yourself.
// It never works through walls and never touches the height as long as you already point somewhere between chest and head.
import { CONFIG } from './config.js';

const A = CONFIG.aimAssist, P = CONFIG.player, RAD = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function aimAssist(player, enemies, map, strength, zoom, active, dt) { // enemies: [{x,y,z,sl}], strength 0..1, zoom = FOV multiplier
  player.assistSlow = 1;
  if (!(strength > 0) || player.dead) return;
  const ex = player.pos.x, ey = player.pos.y + player.eye, ez = player.pos.z, yaw = player.aimYaw, pitch = player.aimPitch;
  let best = null;
  for (const e of enemies) {
    const S = e.sl === 1 ? P.slide : e.sl === 2 ? P.crouch : P, dx = e.x - ex, dz = e.z - ez, d = Math.hypot(dx, dz);
    if (d < 0.5 || d > A.range) continue;
    const ty = wrap(Math.atan2(-dx, -dz) - yaw), lo = Math.atan2(e.y + S.bodyY1 - 0.15 - ey, d), hi = Math.atan2(e.y + S.headY - ey, d);
    const tp = pitch < lo ? lo - pitch : pitch > hi ? hi - pitch : 0, off = Math.hypot(ty, tp);
    const cone = Math.min(A.angle * RAD, Math.atan2(1.1, d) + 1.2 * RAD) * Math.max(0.4, zoom);
    if (off > cone || (best && off >= best.off)) continue;
    const cy = e.y + S.bodyY1, len = Math.hypot(dx, cy - ey, dz);
    if (map.raycast({ x: ex, y: ey, z: ez }, { x: dx / len, y: (cy - ey) / len, z: dz / len }, len) < len) continue; // behind a wall
    best = { off, cone, ty, tp, body: Math.atan2(0.12, d) };
  }
  if (!best) return;
  player.assistSlow = 1 - A.slow * strength * (1 - best.off / best.cone * 0.5);
  if (!active) return;
  const k = 1 - Math.exp(-A.pull * strength * dt), ty = Math.sign(best.ty) * Math.max(0, Math.abs(best.ty) - best.body);
  player.yaw += ty * k; player.pitch += best.tp * k;
}
