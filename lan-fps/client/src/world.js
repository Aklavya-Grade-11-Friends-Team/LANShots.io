import * as THREE from 'three';
import { BOXES, SPAWNS, toAABB } from './map.js';

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x87a7c4);
  scene.fog = new THREE.Fog(0x87a7c4, 30, 90);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(20, 40, 10);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: 0x6b7b6b }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (const [x, z, w, d, h, c] of BOXES) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, h / 2, z);
    scene.add(m);
  }
  const markers = SPAWNS.map(s => { // yellow = active spawn, gray = switched off (server decides)
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 24), new THREE.MeshLambertMaterial({ color: 0xffcc33 }));
    m.position.set(s.x, 0.05, s.z);
    scene.add(m);
    return m;
  });
  return { colliders: BOXES.map(toAABB), markers };
}
