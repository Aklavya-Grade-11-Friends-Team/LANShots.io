// Powers on the server: who may use what, and what it does to the players. Numbers: client/src/config.js, CONFIG.powers.
import { CONFIG, POWERS } from '../client/src/config.js';
import { throwPath, shieldHit, smokeBlocks } from '../client/src/powers.js';

const P = CONFIG.player, r2 = v => Math.round(v * 100) / 100;
const eyeOf = p => ({ x: p.x, y: p.y + (p.sl === 1 ? P.slide.eye : p.sl === 2 ? P.crouch.eye : P.eye), z: p.z });
const middle = p => ({ x: p.x, y: p.y + (p.sl ? 0.6 : 1), z: p.z });

export class Powers {
  // game: { map(), players, isEnemy(a, b), origin(p, msg), damage(victim, by, dmg, head, weapon, now), send(p, msg), broadcast(msg) }
  constructor(game) { this.G = game; this.clear(); this.nextId = 1; }
  clear() { this.zones = []; this.later = []; } // zones = smoke clouds and shields that exist right now, later = thrown things that have not gone off yet
  tell(p, now) { this.G.send(p, { t: 'pw', ks: p.pow, cd: p.pow.map(k => Math.max(0, (p.pcd[k] || 0) - now)) }); }

  sees(a, b) { // nothing solid and no smoke in between
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 0.05) return true;
    return !this.smoked(a, b) && this.G.map().raycast(a, { x: dx / l, y: dy / l, z: dz / l }, l) >= l - 0.02;
  }
  smoked(a, b) { return this.zones.some(z => z.k === 'smoke' && smokeBlocks(z, a, b)); }
  shieldOnRay(o, d, max) { let best = max, hit = null; for (const z of this.zones) if (z.k === 'shield') { const t = shieldHit(z, o, d); if (t < best) { best = t; hit = z; } } return hit && { t: best, zone: hit }; }
  hurtShield(z, dmg) { z.hp -= dmg; if (z.hp <= 0) this.zones = this.zones.filter(q => q !== z); }

  use(p, i, m, now) { // returns true if it worked
    const k = p.pow[i], C = POWERS[k]; if (!C || !p.alive || now < (p.pcd[k] || 0)) return false;
    const len = Math.hypot(m.dx, m.dy, m.dz); if (!(len > 0) || !Number.isFinite(len)) return false;
    const d = { x: m.dx / len, y: m.dy / len, z: m.dz / len }, o = this.G.origin(p, m), msg = { t: 'power', id: p.id, k };
    const friends = [...this.G.players.values()].filter(q => q.alive && (q === p || (!this.G.isEnemy(p, q) && q.team === p.team)));
    if (k === 'heal') {
      const who = friends.filter(q => q.hp < P.maxHp && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) <= C.radius); if (!who.length) return false; // nobody needs it: do not waste it
      for (const q of who) q.heal = C.hp; msg.ids = who.map(q => q.id);
    } else if (k === 'scan') {
      const ids = [...this.G.players.values()].filter(q => q.alive && this.G.isEnemy(p, q) && Math.hypot(q.x - p.x, q.z - p.z) <= C.radius).map(q => q.id);
      for (const q of friends) this.G.send(q, { t: 'scan', ids, ms: C.time * 1000 }); for (const id of ids) this.G.send(this.G.players.get(id), { t: 'seen', ms: C.time * 1000 });
      if (p.bot) p.scanned = ids;
    } else if (k === 'shield') {
      const l = Math.hypot(d.x, d.z) || 1, f = { x: d.x / l, y: 0, z: d.z / l }, map = this.G.map(), eye = eyeOf(p), dist = Math.max(0.6, Math.min(C.dist, map.raycast(eye, f, C.dist + 0.4) - 0.4)), x = eye.x + f.x * dist, z = eye.z + f.z * dist;
      const down = map.raycast({ x, y: eye.y, z }, { x: 0, y: -1, z: 0 }, 4);
      this.zones.push({ id: this.nextId++, k, x: r2(x), y: r2(eye.y - Math.min(down, eye.y - p.y + 0.6)), z: r2(z), yaw: r2(Math.atan2(f.x, f.z)), w: C.width, h: C.height, hp: C.hp, until: now + C.life * 1000 });
    } else if (C.throw) {
      const path = throwPath(this.G.map(), o, d, C.throw); msg.path = path.map(q => q.map(r2));
      this.later.push({ at: now + C.throw.fuse * 1000, k, by: p, end: { x: path.at(-1)[0], y: path.at(-1)[1], z: path.at(-1)[2] } });
      if (k !== 'smoke' && P.endProtectOnFire) p.protectUntil = 0;
    }
    p.pcd[k] = now + C.cd * 1000; this.G.broadcast(msg); this.tell(p, now); return true;
  }

  goOff({ k, by, end }, now) {
    const C = POWERS[k], G = this.G, all = [...G.players.values()].filter(q => q.alive && G.isEnemy(by, q));
    if (k === 'smoke') {
      const down = G.map().raycast(end, { x: 0, y: -1, z: 0 }, 12);
      this.zones.push({ id: this.nextId++, k, x: r2(end.x), y: r2(end.y - Math.min(down, 12) + 1.3), z: r2(end.z), r: C.radius, until: now + C.life * 1000 }); return;
    }
    G.broadcast({ t: 'burst', k, x: r2(end.x), y: r2(end.y), z: r2(end.z) });
    if (!G.players.has(by.id)) return; // left the server in the meantime
    if (k === 'flash') for (const q of all) {
      const e = eyeOf(q), dx = end.x - e.x, dy = end.y - e.y, dz = end.z - e.z, l = Math.hypot(dx, dy, dz) || 1; if (l > C.radius || now < q.protectUntil || !this.sees(e, end)) continue;
      const c = Math.cos(q.pitch), look = (dx * -Math.sin(q.yaw) * c + dy * Math.sin(q.pitch) + dz * -Math.cos(q.yaw) * c) / l; // 1 = looks straight at it, 0 = it is beside, -1 = behind
      const s = C.blind * (look > 0.5 ? 1 : look > 0 ? 0.55 : 0) * (1 - 0.5 * l / C.radius); if (s < 0.25) continue;
      q.blindUntil = now + s * 1000; G.send(q, { t: 'blind', ms: Math.round(s * 1000) });
    }
    if (k === 'boom') for (const q of all) {
      const c = middle(q), l = Math.hypot(c.x - end.x, c.y - end.y, c.z - end.z); if (l > C.radius || now < q.protectUntil) continue;
      const from = { x: end.x, y: end.y + 0.15, z: end.z }, top = eyeOf(q); if (!this.sees2(from, c) && !this.sees2(from, top)) continue; // walls and shields protect
      G.damage(q, by, C.dmg + (C.min - C.dmg) * Math.max(0, l - 1) / (C.radius - 1), false, k, now); if (!G.running()) return;
    }
  }
  sees2(a, b) { // for the explosion: smoke does not matter, shields do
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1, d = { x: dx / l, y: dy / l, z: dz / l };
    return this.G.map().raycast(a, d, l) >= l - 0.02 && !this.shieldOnRay(a, d, l);
  }
  tick(now) {
    if (this.zones.length) this.zones = this.zones.filter(z => now < z.until);
    for (const e of this.later.filter(q => now >= q.at)) { this.later = this.later.filter(q => q !== e); this.goOff(e, now); if (!this.G.running()) return; }
  }
  view() { return this.zones.map(z => z.k === 'smoke' ? { id: z.id, k: z.k, x: z.x, y: z.y, z: z.z, r: z.r } : { id: z.id, k: z.k, x: z.x, y: z.y, z: z.z, yaw: z.yaw, w: z.w, h: z.h, hp: r2(z.hp / POWERS.shield.hp) }); }
}
