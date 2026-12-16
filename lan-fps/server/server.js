import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';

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

// ---- Multiplayer (Milestone 2): clients report their position, server relays snapshots ----
const players = new Map();
let nextId = 1;
const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  if (players.size >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: 'full' })); return ws.close(); }
  const p = { id: nextId++, name: '', x: 0, y: 0, z: 0, yaw: 0, ws };
  players.set(p.id, p);
  ws.send(JSON.stringify({ t: 'welcome', id: p.id }));
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') p.name = String(m.name || '').slice(0, 16) || 'Player' + p.id;
    else if (m.t === 'state') for (const k of ['x', 'y', 'z', 'yaw']) if (Number.isFinite(m[k])) p[k] = m[k];
  });
  ws.on('close', () => players.delete(p.id));
  ws.on('error', () => {});
});
setInterval(() => { // 20 snapshots per second
  const list = [...players.values()].filter(p => p.name).map(({ id, name, x, y, z, yaw }) => ({ id, name, x, y, z, yaw }));
  const snap = JSON.stringify({ t: 'snap', players: list });
  for (const p of players.values()) if (p.ws.readyState === 1) p.ws.send(snap);
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log('LAN FPS server running. Players join at:');
  for (const n of Object.values(os.networkInterfaces()).flat())
    if (n.family === 'IPv4' && !n.internal) console.log(`  http://${n.address}:${PORT}`);
});
