import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { connect } from './net.js';
import { Remotes } from './remote.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 200);
const { colliders } = buildWorld(scene);
const player = new Player(camera, colliders);
const remotes = new Remotes(scene);
player.spawn({ x: 0, z: -20 }); // server assigns the real spawn

const $ = id => document.getElementById(id);
const overlay = $('overlay'), status = $('status'), nameBox = $('name'), hud = $('hp'), feed = $('feed'), deadBox = $('dead'), board = $('board');
try { nameBox.value = localStorage.getItem('name') || ''; } catch {}

let net = null, myId = null, sendTimer = 0, alive = false, firing = false, lastShot = 0, lastUI = 0;
let S = { ph: 'lobby', players: [], me: null, sc: [0, 0], win: 0 };
const round = (v, n = 100) => Math.round(v * n) / n;
const dir = new THREE.Vector3();
const locked = () => !!document.pointerLockElement;

function rosters(el) { // both team lists with kills/deaths
  el.textContent = '';
  [1, 2].forEach(t => {
    const col = document.createElement('div'); col.className = 'col t' + t;
    const h = document.createElement('h3'); h.textContent = `${t === 1 ? 'RED' : 'BLUE'}  ${S.sc[t - 1]}`; col.appendChild(h);
    for (const p of S.players.filter(p => p.team === t)) {
      const r = document.createElement('div'); r.textContent = `${p.name}   ${p.k}/${p.d}`; col.appendChild(r);
    }
    el.appendChild(col);
  });
  const w = S.players.filter(p => !p.team).map(p => p.name);
  if (w.length) { const d = document.createElement('p'); d.textContent = 'No team yet: ' + w.join(', '); el.appendChild(d); }
}
function section(id) { for (const s of overlay.children) s.style.display = s.id === id ? 'block' : 'none'; }
function refreshUI() {
  if (locked() && S.ph !== 'playing') document.exitPointerLock();
  overlay.style.display = locked() && S.ph === 'playing' ? 'none' : 'flex';
  if (!net) return section('s-name');
  if (S.ph === 'ended') {
    $('winText').textContent = S.win ? (S.win === 1 ? 'RED' : 'BLUE') + ' TEAM WINS!' : 'Match over';
    rosters($('endRosters')); return section('s-end');
  }
  if (S.ph === 'lobby' || !S.me || !S.me.team) {
    rosters($('rosters'));
    const n = [1, 2].map(t => S.players.filter(p => p.team === t).length);
    $('start').disabled = S.ph !== 'lobby' || !n[0] || !n[1];
    $('lobbyMsg').textContent = S.ph === 'playing' ? 'Match in progress: pick a team to jump in' : (n[0] && n[1] ? '' : 'Need at least 1 player on each team');
    return section('s-lobby');
  }
  section('s-resume');
}
function tracer(m) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(m.ox, m.oy - 0.25, m.oz), new THREE.Vector3(m.ex, m.ey, m.ez)]);
  const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffee88 }));
  scene.add(line);
  setTimeout(() => { scene.remove(line); g.dispose(); }, 80);
}
function feedLine(text) {
  const d = document.createElement('div'); d.textContent = text; feed.appendChild(d);
  setTimeout(() => d.remove(), 5000);
}
const onMsg = m => {
  if (m.t === 'welcome') myId = m.id;
  else if (m.t === 'snap') {
    const me = m.players.find(p => p.id === myId) || null;
    S = { ph: m.ph, players: m.players, me, sc: m.sc, win: m.win };
    remotes.apply(m.players, myId);
    alive = !!me && me.alive && m.ph === 'playing';
    if (me) hud.textContent = `HP ${me.hp}  ·  Kills ${me.k}  ·  Deaths ${me.d}`;
    $('score').textContent = m.ph === 'playing' ? `RED ${m.sc[0]}  :  ${m.sc[1]} BLUE` : '';
    deadBox.style.display = m.ph === 'playing' && me && me.team && !me.alive ? 'flex' : 'none';
    if (performance.now() - lastUI > 250) { lastUI = performance.now(); refreshUI(); }
  }
  else if (m.t === 'respawn') player.spawn(m);
  else if (m.t === 'shot') tracer(m);
  else if (m.t === 'kill') feedLine(`${m.killer} ▸ ${m.victim}`);
  else if (m.t === 'full' || m.t === 'closed') {
    status.textContent = m.t === 'full' ? 'Server full (10 players max)' : 'Disconnected from server';
    net = null; remotes.apply([], null); alive = false; refreshUI();
  }
};
$('connect').onclick = () => {
  const name = nameBox.value.trim().slice(0, 16) || 'Player';
  try { localStorage.setItem('name', name); } catch {}
  status.textContent = '';
  if (!net) net = connect(name, onMsg);
  refreshUI();
};
$('joinRed').onclick = () => net && net.send({ t: 'team', team: 1 });
$('joinBlue').onclick = () => net && net.send({ t: 'team', team: 2 });
$('start').onclick = () => net && net.send({ t: 'start' });
$('s-resume').onclick = () => renderer.domElement.requestPointerLock();
document.addEventListener('pointerlockchange', () => { if (!locked()) firing = false; refreshUI(); });
addEventListener('mousedown', e => { if (e.button === 0) firing = true; });
addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
addEventListener('keydown', e => { if (e.code === 'Tab' && S.ph === 'playing') { e.preventDefault(); rosters(board); board.style.display = 'block'; } });
addEventListener('keyup', e => { if (e.code === 'Tab') board.style.display = 'none'; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});
refreshUI();
let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  if (locked() && alive) player.update(dt);
  player.applyCamera();
  remotes.update(dt);
  if (net && locked() && alive && firing && t - lastShot >= 100) { // hold the mouse to auto-fire
    lastShot = t; camera.getWorldDirection(dir);
    net.send({ t: 'shoot', dx: round(dir.x, 1000), dy: round(dir.y, 1000), dz: round(dir.z, 1000) });
  }
  sendTimer += dt;
  if (net && sendTimer > 0.05) { // report our position 20x per second
    sendTimer = 0;
    net.send({ t: 'state', x: round(player.pos.x), y: round(player.pos.y), z: round(player.pos.z), yaw: round(player.yaw) });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})(last);
