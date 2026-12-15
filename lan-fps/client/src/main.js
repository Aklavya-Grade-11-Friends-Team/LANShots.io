import * as THREE from 'three';
import { buildWorld, SPAWNS } from './world.js';
import { Player } from './player.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 200);

const player = new Player(camera, buildWorld(scene));
let spawnIndex = 0;
const respawn = () => player.spawn(SPAWNS[spawnIndex++ % SPAWNS.length]);
respawn();

const overlay = document.getElementById('overlay');
overlay.onclick = () => renderer.domElement.requestPointerLock();
document.addEventListener('pointerlockchange', () => overlay.style.display = document.pointerLockElement ? 'none' : 'flex');
addEventListener('keydown', e => { if (e.code === 'KeyR') respawn(); });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  if (document.pointerLockElement) player.update(dt);
  player.applyCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})(last);
