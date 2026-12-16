import * as THREE from 'three';
import { buildWorld } from './world.js';
import { SPAWNS } from './map.js';
import { Player } from './player.js';
import { connect } from './net.js';
import { Remotes } from './remote.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 200);

const { colliders, markers } = buildWorld(scene);
const player = new Player(camera, colliders);
const remotes = new Remotes(scene);
player.spawn(SPAWNS[0]); // placeholder until the server assigns a spawn

const $ = id => document.getElementById(id);
const overlay = $('overlay'), status = $('status'), nameBox = $('name'), hud = $('hp'), feed = $('feed'), deadBox = $('dead');
try { nameBox.value = localStorage.getItem('name') || ''; } catch {}

let net = null, myId = null, sendTimer = 0, alive = true, firing = false, lastShot = 0;
const round = (v, n = 100) => Math.round(v * n) / n;
const dir = new THREE.Vector3();

function tracer(m) { // short-lived bullet line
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
    remotes.apply(m.players, myId);
    const me = m.players.find(p => p.id === myId);
    if (me) {
      alive = me.alive;
      hud.textContent = `HP ${me.hp}  ·  Kills ${me.k}  ·  Deaths ${me.d}`;
      deadBox.style.display = alive ? 'none' : 'flex';
    }
    markers.forEach((mk, i) => mk.material.color.setHex(m.sp.includes(i) ? 0xffcc33 : 0x555555));
  }
  else if (m.t === 'respawn') player.spawn(m);
  else if (m.t === 'shot') tracer(m);
  else if (m.t === 'kill') feedLine(`${m.killer} ▸ ${m.victim}`);
  else if (m.t === 'full' || m.t === 'closed') {
    status.textContent = m.t === 'full' ? 'Server full (10 players max)' : 'Disconnected from server';
    net = null; remotes.apply([], null); document.exitPointerLock();
  }
};
$('play').onclick = () => {
  const name = nameBox.value.trim().slice(0, 16) || 'Player';
  try { localStorage.setItem('name', name); } catch {}
  status.textContent = '';
  if (!net) net = connect(name, onMsg);
  renderer.domElement.requestPointerLock();
};
document.addEventListener('pointerlockchange', () => {
  overlay.style.display = document.pointerLockElement ? 'none' : 'flex';
  if (!document.pointerLockElement) firing = false;
});
addEventListener('mousedown', e => { if (e.button === 0) firing = true; });
addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  const locked = !!document.pointerLockElement;
  if (locked && alive) player.update(dt);
  player.applyCamera();
  remotes.update(dt);
  if (net && locked && alive && firing && t - lastShot >= 100) { // hold the mouse to auto-fire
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
