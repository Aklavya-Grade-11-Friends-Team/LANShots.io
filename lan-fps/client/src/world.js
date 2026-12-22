import * as THREE from 'three';
import { BOXES, toAABB } from './map.js';
import { GLTFLoader } from '../lib/three/GLTFLoader.js';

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
  // Optional supplied map model. Placeholder geometry remains available as a visible
  // fallback and as the server-authoritative collision layout.
  const loader = new GLTFLoader();
  loader.load('./assets/models/Map.glb', gltf => {
    const map = gltf.scene;
    map.traverse(child => {
      if (child.isMesh) {
        child.receiveShadow = true;
        child.castShadow = true;
      }
    });
    scene.add(map);
  }, undefined, err => console.warn('Map model could not be loaded', err));
  return { colliders: BOXES.map(toAABB) };
}
