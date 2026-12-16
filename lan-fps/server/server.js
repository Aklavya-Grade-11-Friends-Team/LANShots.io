import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { SPAWNS, BOXES, toAABB, rayBox } from '../client/src/map.js';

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
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

// ---- Multiplayer + combat (Milestone 3). Clients report position; the SERVER decides hits, health and kills. ----
const WALLS = BOXES.map(toAABB);
const DAMAGE = 20, RANGE = 100, RESPAWN_MS = 3000, FIRE_GAP_MS = 90;
const players = new Map();
let nextId = 1, excluded = 0; // one spawn spot is switched off at a time; it rotates every 8 s
const activeSpawns = () => SPAWNS.map((s, i) => i).filter(i => i !== excluded);
setInterval(() => { excluded = (excluded + 1) % SPAWNS.length; }, 8000);
const send = (p, o) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(o)); };
const broadcast = o => { const s = JSON.stringify(o); for (const p of players.values()) if (p.ws.readyState === 1) p.ws.send(s); };

function respawn(p) { // pick the active spawn farthest from other living players
  if (!players.has(p.id)) return;
  let best = null, bestD = -1;
  for (const i of activeSpawns()) {
    const s = SPAWNS[i]; let near = 1e9;
    for (const q of players.values()) if (q !== p && q.alive) near = Math.min(near, Math.hypot(q.x - s.x, q.z - s.z));
    if (near > bestD) { bestD = near; best = s; }
  }
  Object.assign(p, { x: best.x, y: 0, z: best.z, hp: 100, alive: true });
  send(p, { t: 'respawn', x: best.x, z: best.z });
}

function shoot(p, m) {
  const now = Date.now();
  if (!p.alive || now - p.lastShot < FIRE_GAP_MS) return;
  p.lastShot = now;
  const len = Math.hypot(m.dx, m.dy, m.dz);
  if (!(len > 0) || !Number.isFinite(len)) return;
  const o = { x: p.x, y: p.y + 1.6, z: p.z }, d = { x: m.dx / len, y: m.dy / len, z: m.dz / len };
  let best = RANGE, victim = null;
  for (const w of WALLS) { const t = rayBox(o, d, w); if (t !== null && t < best) best = t; }
  for (const q of players.values()) {
    if (q === p || !q.alive) continue;
    const box = { min: { x: q.x - 0.4, y: q.y, z: q.z - 0.4 }, max: { x: q.x + 0.4, y: q.y + 1.8, z: q.z + 0.4 } };
    const t = rayBox(o, d, box);
    if (t !== null && t < best) { best = t; victim = q; }
  }
  broadcast({ t: 'shot', ox: o.x, oy: o.y, oz: o.z, ex: o.x + d.x * best, ey: o.y + d.y * best, ez: o.z + d.z * best });
  if (!victim) return;
  victim.hp -= DAMAGE;
  if (victim.hp <= 0) {
    victim.alive = false; victim.hp = 0; victim.d++; p.k++;
    broadcast({ t: 'kill', killer: p.name, victim: victim.name });
    setTimeout(() => respawn(victim), RESPAWN_MS);
  }
}

const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  if (players.size >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: 'full' })); return ws.close(); }
  const p = { id: nextId++, name: '', x: 0, y: 0, z: 0, yaw: 0, hp: 100, alive: false, k: 0, d: 0, lastShot: 0, ws };
  players.set(p.id, p);
  send(p, { t: 'welcome', id: p.id });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join' && !p.name) {
      p.name = String(m.name || '').slice(0, 16) || 'Player' + p.id;
      respawn(p);
    } else if (m.t === 'state' && p.alive) {
      for (const k of ['x', 'y', 'z', 'yaw']) if (Number.isFinite(m[k])) p[k] = m[k];
    } else if (m.t === 'shoot') {
      shoot(p, m);
    }
  });
  ws.on('close', () => players.delete(p.id));
  ws.on('error', () => {});
});
setInterval(() => { // 20 snapshots per second
  const list = [...players.values()].filter(p => p.name)
    .map(({ id, name, x, y, z, yaw, hp, alive, k, d }) => ({ id, name, x, y, z, yaw, hp, alive, k, d }));
  broadcast({ t: 'snap', players: list, sp: activeSpawns() });
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log('LAN FPS server running. Players join at:');
  for (const n of Object.values(os.networkInterfaces()).flat())
    if (n.family === 'IPv4' && !n.internal) console.log(`  http://${n.address}:${PORT}`);
});
