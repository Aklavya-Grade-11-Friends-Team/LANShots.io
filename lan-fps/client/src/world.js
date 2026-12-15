import * as THREE from 'three';

// Spawn spots around the map. Later: only some are active at a time and the active set rotates.
export const SPAWNS = [{ x: -22, z: -22 }, { x: 22, z: -22 }, { x: 22, z: 22 }, { x: -22, z: 22 }];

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

  const colliders = [];
  const box = (x, z, w, d, h, color = 0x8a8f98) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, h / 2, z);
    scene.add(m);
    colliders.push({ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: h, z: z + d / 2 } });
  };
  box(0, -30, 60, 1, 4); box(0, 30, 60, 1, 4); box(-30, 0, 1, 60, 4); box(30, 0, 1, 60, 4); // walls
  box(0, 0, 6, 6, 3, 0x9a7b5a);                                                                // center block
  box(-12, -8, 4, 2, 1.5); box(12, 8, 4, 2, 1.5); box(-10, 12, 2, 2, 2.5); box(10, -12, 2, 2, 2.5);
  box(0, -14, 8, 1, 2); box(0, 14, 8, 1, 2);

  for (const s of SPAWNS) { // visual markers only, no collision
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 24), new THREE.MeshLambertMaterial({ color: 0xffcc33 }));
    m.position.set(s.x, 0.05, s.z);
    scene.add(m);
  }
  return colliders;
}
