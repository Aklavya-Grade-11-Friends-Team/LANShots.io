import * as THREE from 'three';
import { buildWorld, SPAWNS } from './world.js';
import { Player } from './player.js';
import { connect } from './net.js';
import { Remotes } from './remote.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 200);

const player = new Player(camera, buildWorld(scene));
const remotes = new Remotes(scene);
let spawnIndex = 0;
const respawn = () => player.spawn(SPAWNS[spawnIndex++ % SPAWNS.length]);
respawn();

const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
const nameBox = document.getElementById('name');
try { nameBox.value = localStorage.getItem('name') || ''; } catch {}

let net = null, myId = null, sendTimer = 0;
const round = v => Math.round(v * 100) / 100;
const onMsg = m => {
  if (m.t === 'welcome') myId = m.id;
  else if (m.t === 'snap') remotes.apply(m.players, myId);
  else if (m.t === 'full' || m.t === 'closed') {
    status.textContent = m.t === 'full' ? 'Server full (10 players max)' : 'Disconnected from server';
    net = null; remotes.apply([], null); document.exitPointerLock();
  }
};
document.getElementById('play').onclick = () => {
  const name = nameBox.value.trim().slice(0, 16) || 'Player';
  try { localStorage.setItem('name', name); } catch {}
  status.textContent = '';
  if (!net) net = connect(name, onMsg);
  renderer.domElement.requestPointerLock();
};
document.addEventListener('pointerlockchange', () => overlay.style.display = document.pointerLockElement ? 'none' : 'flex');
addEventListener('keydown', e => { if (e.code === 'KeyR' && document.pointerLockElement) respawn(); });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  if (document.pointerLockElement) player.update(dt);
  player.applyCamera();
  remotes.update(dt);
  sendTimer += dt;
  if (net && sendTimer > 0.05) { // report our position 20x per second
    sendTimer = 0;
    net.send({ t: 'state', x: round(player.pos.x), y: round(player.pos.y), z: round(player.pos.z), yaw: round(player.yaw) });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})(last);
