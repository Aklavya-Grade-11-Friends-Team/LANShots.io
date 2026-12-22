import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { BOXES, toAABB, rayBox } from '../client/src/map.js';
import { CONFIG, weaponOf, WEAPON_IDS } from '../client/src/config.js';
import { falloff, rayPlayer, randomInCone } from '../client/src/combat.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 10;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.normalize(path.join(root, url === '/' ? 'index.html' : url));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---- Multiplayer, teams, combat. Clients report position; the SERVER decides hits, health, kills, ammo and match state. ----
const WALLS = BOXES.map(toAABB);
const M = CONFIG.match, P = CONFIG.player;
const END_SCREEN_MS = Number(process.env.END_MS) || 10000;
const MIN_MS = Number(process.env.MIN_MS) || 60000; // length of one "minute" of the match timer (env MIN_MS=2000 makes tests fast)
const opts = { time: M.defaultTime, score: Number(process.env.WIN_SCORE) || M.defaultScore }; // lobby options: minutes (0 = unlimited) and kill limit
let matchEnd = 0, endReturn = 0; // timestamps (ms): when the timer runs out / when the end screen returns to the lobby
const players = new Map();
let nextId = 1, phase = 'lobby', score = [0, 0], winner = 0, spawnPts = []; // phase: lobby | playing | ended (winner 0 on 'ended' = draw)
const wOf = p => weaponOf(p.wid);
const named = () => [...players.values()].filter(p => p.name);
const send = (p, o) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(o)); };
const broadcast = o => { const s = JSON.stringify(o); for (const p of players.values()) if (p.ws.readyState === 1) p.ws.send(s); };
const r2 = v => Math.round(v * 100) / 100;

function rerollSpawns() { // hidden spawn points, re-randomised every 8 s, never inside walls or crates
  spawnPts = [];
  for (let tries = 0; spawnPts.length < 4 && tries < 500; tries++) {
    const x = (Math.random() - 0.5) * 54, z = (Math.random() - 0.5) * 54;
    if (!WALLS.some(b => x > b.min.x - 0.8 && x < b.max.x + 0.8 && z > b.min.z - 0.8 && z < b.max.z + 0.8)) spawnPts.push({ x, z });
  }
}
rerollSpawns(); setInterval(rerollSpawns, 8000);

// ---------------- weapon: state machine (idle | firing | reloading | dead) ----------------
const fullAmmo = p => { const W = wOf(p); p.mag = W.mag; p.res = 0; };
const sendAmmo = p => send(p, { t: 'ammoUpdate', mag: p.mag, res: p.res });
function setState(p, st, durSec = 0, now = Date.now()) { // changes the weapon state and tells everyone (for animations)
  p.st = st; p.until = now + durSec * 1000;
  broadcast({ t: 'weaponState', id: p.id, st, dur: durSec });
}
function startReload(p, now) {
  const W = wOf(p);
  if (p.mag >= W.mag || p.st === 'reloading') return;
  p.ads = 0; // reloading cancels aiming
  setState(p, 'reloading', W.reload, now);
}
function stepReload(p, now) {
  const W = wOf(p); // infinite ammunition: reload refills only the magazine
  p.mag = W.mag; p.res = 0; sendAmmo(p);
  setState(p, 'idle', 0, now);
}

// The origin of a shot: trust the client's eye if it is close to our last known position and no wall is in between
// (this fixes "bullets pass through wall edges": our position is up to ~50 ms old, the client's is fresh).
function resolveOrigin(p, m) {
  const srv = { x: p.x, y: p.y + (p.sl ? P.slide.eye : P.eye), z: p.z };
  const c = { x: m.ox, y: m.oy, z: m.oz };
  if (![c.x, c.y, c.z].every(Number.isFinite)) return srv;
  const dx = c.x - srv.x, dy = c.y - srv.y, dz = c.z - srv.z, len = Math.hypot(dx, dy, dz);
  if (len > CONFIG.originMaxOffset) return srv;
  if (len > 1e-6) {
    const d = { x: dx / len, y: dy / len, z: dz / len };
    for (const w of WALLS) { const t = rayBox(srv, d, w); if (t !== null && t < len) return srv; }
  }
  return c;
}

function fire(p, m, now) {
  if (phase !== 'playing' || !p.alive) return;
  const W = wOf(p);
  if (p.st === 'reloading') return;
  if (now < p.nextShot) return;
  if (p.mag <= 0) { startReload(p, now); return; } // empty mag + fire = auto reload
  const len = Math.hypot(m.dx, m.dy, m.dz);
  if (!(len > 0) || !Number.isFinite(len)) return;
  const dir = { x: m.dx / len, y: m.dy / len, z: m.dz / len };
  // Optional client-side assistance: bend the authoritative ray a little toward the closest
  // enemy within 3 degrees. The setting is 0-100 and is defaulted to 20% by the client.
  const assist = Math.max(0, Math.min(100, Number(m.assist) || 0)) / 100;
  let targetDir = null, targetScore = 1;
  if (assist > 0) {
    for (const q of players.values()) {
      if (q === p || !q.alive || q.team === p.team) continue;
      const tx = q.x - o.x, ty = q.y + P.eye - o.y, tz = q.z - o.z;
      const tl = Math.hypot(tx, ty, tz);
      if (!tl) continue;
      const dot = (tx * dir.x + ty * dir.y + tz * dir.z) / tl;
      const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (angle < 3 * Math.PI / 180 && angle < targetScore) {
        targetScore = angle;
        targetDir = { x: tx / tl, y: ty / tl, z: tz / tl };
      }
    }
  }
  if (targetDir) {
    dir.x += (targetDir.x - dir.x) * assist;
    dir.y += (targetDir.y - dir.y) * assist;
    dir.z += (targetDir.z - dir.z) * assist;
    const dl = Math.hypot(dir.x, dir.y, dir.z);
    dir.x /= dl; dir.y /= dl; dir.z /= dl;
  }
  const o = resolveOrigin(p, m);

  const interval = 60000 / W.rpm;
  p.nextShot = (now - p.nextShot < interval) ? p.nextShot + interval : now + interval; // keeps the RPM exact while holding the trigger
  p.mag--; sendAmmo(p);
  p.st = 'firing'; p.until = p.nextShot;
  if (P.endProtectOnFire) p.protectUntil = 0;

  // spread: stance base + sustained-fire heat, then aiming down sights shrinks it
  const base = p.air ? W.spread.air : p.sl ? W.spread.slide : (now - p.lastMove < 150 ? W.spread.move : W.spread.stand);
  const aimed = m.ads === undefined ? p.ads : (m.ads ? 1 : 0); // the fire message carries the freshest ADS state
  const deg = (base + p.heat) * (aimed ? W.ads.spreadMult : 1);
  p.heat = Math.min(CONFIG.spread.heatMax, p.heat + W.heatPerShot);

  const ends = [], hits = new Map(); // hits: victim -> { dmg, head } summed over all pellets of this shot
  for (let i = 0; i < (W.pellets || 1); i++) {
    const d = randomInCone(dir, deg);
    let best = CONFIG.range, victim = null, head = false;
    for (const w of WALLS) { const t = rayBox(o, d, w); if (t !== null && t < best) best = t; }
    for (const q of players.values()) {
      if (q === p || !q.alive || q.team === p.team) continue; // no friendly fire
      const h = rayPlayer(o, d, q);
      if (h && h.t < best) { best = h.t; victim = q; head = h.head; }
    }
    ends.push([r2(o.x + d.x * best), r2(o.y + d.y * best), r2(o.z + d.z * best)]);
    if (victim && now >= victim.protectUntil) { // spawn protection ignores the hit
      const h = hits.get(victim) || { dmg: 0, head: false };
      h.dmg += W.dmg * (head ? W.headMult : 1) * falloff(W.falloff, best); h.head = h.head || head;
      hits.set(victim, h);
    }
  }
  broadcast({ t: 'shotFired', id: p.id, o: [r2(o.x), r2(o.y), r2(o.z)], end: ends[0], ends });
  for (const [victim, h] of hits) {
    if (!victim.alive) continue; // already killed by an earlier victim's kill in this same loop (cannot happen, but safe)
    let dead = false;
    if (W.id === 'sniper') {
      if (h.head) { victim.hp = 0; dead = true; }
      else {
        victim.hp = victim.hp > 10 ? 10 : victim.hp;
        dead = victim.hp <= 0;
      }
    } else {
      victim.hp -= h.dmg; dead = victim.hp <= 0;
    }
    victim.lastDamage = now;
    send(p, { t: 'hit', k: 'dealt', dmg: r2(h.dmg), head: h.head, kill: dead, victim: dead ? victim.name : undefined });
    send(victim, { t: 'hit', k: 'taken', dmg: r2(h.dmg), ox: r2(p.x), oz: r2(p.z) });
    if (dead) killPlayer(victim, p, h.head, now);
  }
}

function killPlayer(v, killer, head, now) {
  v.alive = false; v.hp = 0; v.d++; killer.k++; score[killer.team - 1]++;
  killer.hp = Math.min(P.maxHp, killer.hp + P.maxHp * 0.25);
  v.st = 'dead'; v.until = 0; v.sl = 0; v.ads = 0;
  broadcast({ t: 'weaponState', id: v.id, st: 'dead', dur: 0 });
  broadcast({ t: 'kill', killer: killer.name, victim: v.name, head });
  send(v, { t: 'died', by: killer.name, head, respawnMs: P.respawnMs });
  if (score[killer.team - 1] >= opts.score) return endMatch(killer.team);
  v.respawnTimer = setTimeout(() => respawn(v), P.respawnMs);
}

function respawn(p) { // choose the spawn farthest from living enemies; full health, ammo and spawn protection
  if (phase !== 'playing' || !p.team || !players.has(p.id)) return;
  let best = spawnPts[0], bestD = -1;
  for (const s of spawnPts) {
    let near = 1e9;
    for (const q of players.values()) if (q.alive && q.team !== p.team) near = Math.min(near, Math.hypot(q.x - s.x, q.z - s.z));
    if (near > bestD) { bestD = near; best = s; }
  }
  const now = Date.now();
  p.wid = p.nextWid; // the gun picked in the lobby / on the death screen
  Object.assign(p, { x: best.x, y: 0, z: best.z, hp: P.maxHp, alive: true, heat: 0, nextShot: 0, sl: 0, cr: 0, ads: 0,
    lastDamage: -1e9, protectUntil: now + P.spawnProtect * 1000, lastMove: 0, air: false });
  fullAmmo(p);
  send(p, { t: 'respawn', x: best.x, z: best.z, prot: P.spawnProtect, w: p.wid });
  sendAmmo(p);
  setState(p, 'idle', 0, now);
}
function startMatch() {
  const n = [0, 0];
  for (const p of named()) if (p.team) n[p.team - 1]++;
  if (phase !== 'lobby' || !n[0] || !n[1]) return;
  phase = 'playing'; score = [0, 0]; winner = 0;
  matchEnd = opts.time ? Date.now() + opts.time * MIN_MS : 0;
  for (const p of named()) { clearTimeout(p.respawnTimer); p.k = p.d = 0; p.alive = false; }
  for (const p of named()) respawn(p);
}
function endMatch(w) { // w = 1 / 2 = winning team, 0 = draw (time ran out with equal scores)
  phase = 'ended'; winner = w; matchEnd = 0; endReturn = Date.now() + END_SCREEN_MS;
  for (const p of named()) { clearTimeout(p.respawnTimer); p.alive = false; p.st = 'dead'; }
  setTimeout(() => { if (phase === 'ended') phase = 'lobby'; }, END_SCREEN_MS);
}

// ---------------- connections ----------------
const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  if (players.size >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: 'full' })); return ws.close(); }
  const p = { id: nextId++, name: '', team: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: P.maxHp, alive: false, k: 0, d: 0, ws,
    wid: CONFIG.defaultWeapon, nextWid: CONFIG.defaultWeapon, respawnTimer: null, mag: 0, res: 0, sl: 0, ads: 0, st: 'dead', until: 0, nextShot: 0, heat: 0,     lastDamage: -1e9, protectUntil: 0, lastMove: 0, air: false, cr: 0 };
  players.set(p.id, p);
  send(p, { t: 'welcome', id: p.id });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const now = Date.now();
    if (m.t === 'join' && !p.name) {
      p.name = String(m.name || '').slice(0, 16) || 'Player' + p.id;
    } else if (!p.name) {
      return;
    } else if (m.t === 'team' && (m.team === 1 || m.team === 2)) {
      if (phase === 'lobby' || (phase === 'playing' && !p.team)) { p.team = m.team; respawn(p); } // late joiners drop straight in
    } else if (m.t === 'loadout') { // choose a gun: it becomes active at the next spawn (match start, respawn, joining a team)
      if (WEAPON_IDS.includes(m.w)) p.nextWid = m.w;
    } else if (m.t === 'opts') { // match options, only in the lobby
      if (phase === 'lobby') {
        if (M.timeMinutes.includes(m.time)) opts.time = m.time;
        if (M.scoreLimits.includes(m.score)) opts.score = m.score;
      }
    } else if (m.t === 'start') {
      startMatch();
    } else if (m.t === 'state' && p.alive) {
      if (Number.isFinite(m.x) && Number.isFinite(m.z) && Math.hypot(m.x - p.x, m.z - p.z) > 0.04) p.lastMove = now;
      for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) if (Number.isFinite(m[k])) p[k] = m[k];
      p.air = !m.g; p.sl = m.sl ? 1 : 0; p.cr = m.cr ? 1 : 0; p.ads = m.ads && p.st !== 'reloading' ? 1 : 0;
    } else if (m.t === 'fire') {
      fire(p, m, now);
    } else if (m.t === 'reload') {
      if (p.alive && phase === 'playing') startReload(p, now);
    } else if (m.t === 'respawn') {
      if (phase === 'playing' && p.team && !p.alive) {
        clearTimeout(p.respawnTimer);
        respawn(p);
      }
    }
  });
  ws.on('close', () => {
    clearTimeout(p.respawnTimer); players.delete(p.id);
    if (phase === 'playing') { // a team emptied out: back to the lobby
      const n = [0, 0];
      for (const q of named()) if (q.team) n[q.team - 1]++;
      if (!n[0] || !n[1]) phase = 'lobby';
    }
  });
  ws.on('error', () => {});
});

// ---------------- fast tick: reload timers, heat recovery, health regen ----------------
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now(), dt = (now - lastTick) / 1000; lastTick = now;
  if (phase === 'playing' && matchEnd && now >= matchEnd) return endMatch(score[0] > score[1] ? 1 : score[1] > score[0] ? 2 : 0); // time up: higher score wins, equal = draw
  if (phase !== 'playing') return;
  for (const p of named()) {
    if (!p.alive) continue;
    if (p.heat > 0) p.heat = Math.max(0, p.heat - CONFIG.spread.heatMax / CONFIG.spread.recoverTime * dt);
    if (p.st === 'reloading' && now >= p.until) stepReload(p, now);
    else if (p.st === 'firing' && now >= p.until) p.st = 'idle'; // shots are announced by shotFired
    if (p.hp < P.maxHp && now - p.lastDamage > P.regenDelay * 1000) p.hp = Math.min(P.maxHp, p.hp + P.regenPerSec * dt);
  }
}, 20);

setInterval(() => { // 20 snapshots per second
  const now = Date.now();
  const list = named().map(p => ({ id: p.id, name: p.name, team: p.team, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pt: p.pitch,
    hp: Math.ceil(p.hp), w: p.wid, alive: p.alive, k: p.k, d: p.d, sl: p.sl, cr: p.cr, ads: p.ads, sp: now < p.protectUntil ? 1 : 0 }));
  broadcast({ t: 'snap', ph: phase, sc: score, win: winner, lim: opts.score, opt: opts,
    tl: phase === 'playing' && matchEnd ? Math.max(0, matchEnd - now) : -1, // ms left on the match timer (-1 = no time limit)
    er: phase === 'ended' ? Math.max(0, endReturn - now) : 0,               // ms until the end screen returns to the lobby
    players: list });
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log('LAN FPS server running. Players join at:');
  for (const n of Object.values(os.networkInterfaces()).flat())
    if (n.family === 'IPv4' && !n.internal) console.log(`  http://${n.address}:${PORT}`);
});
