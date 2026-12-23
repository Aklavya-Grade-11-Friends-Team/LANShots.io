// Small effects in the world: bullet marks, dust, sparks, empty cartridges. Everything comes from two fixed pools, so it costs the same with 2 or 10 players.
import * as THREE from 'three';
import { WALL } from './world.js';

const MARKS = 160, BITS = 260, UP = new THREE.Vector3(0, 0, 1), O = new THREE.Object3D(), V = new THREE.Vector3(), C = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);

export class Fx {
  constructor(scene, map) {
    this.map = map; this.markN = 0; this.bitN = 0; this.live = 0;
    const mm = new THREE.MeshBasicMaterial({ color: 0x15130f, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.045, 7), mm, MARKS);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BITS);
    O.position.set(0, 0, 0); O.quaternion.identity(); O.scale.setScalar(0); O.updateMatrix();
    for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, O.matrix); for (let i = 0; i < BITS; i++) { this.bits.setMatrixAt(i, O.matrix); this.bits.setColorAt(i, C.set(0xffffff)); }
    this.data = Array.from({ length: BITS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), s: new THREE.Vector3(), t: 1, life: 0, g: 9, floor: -99, sound: null }));
    for (const m of [this.marks, this.bits]) { m.frustumCulled = false; scene.add(m); }
  }
  clear() { O.scale.setScalar(0); O.updateMatrix(); for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, O.matrix); this.marks.instanceMatrix.needsUpdate = true; } // another map: no old bullet marks
  mark(p, n) { // a round bullet mark flat on a surface
    O.position.copy(p).addScaledVector(n, 0.006); O.quaternion.setFromUnitVectors(UP, n); O.scale.setScalar(rnd(0.8, 1.3)); O.updateMatrix();
    this.marks.setMatrixAt(this.markN = (this.markN + 1) % MARKS, O.matrix); this.marks.instanceMatrix.needsUpdate = true;
  }
  bit(p, v, size, color, life, g = 9, floor = -99, sound = null) {
    const i = this.bitN = (this.bitN + 1) % BITS, b = this.data[i]; b.p.copy(p); b.v.copy(v); b.s.copy(size); b.r.set(rnd(0, 6), rnd(0, 6), 0); b.t = 0; b.life = life; b.g = g; b.floor = floor; b.sound = sound;
    this.bits.setColorAt(i, C.set(color)); this.bits.instanceColor.needsUpdate = true; this.live = Math.max(this.live, life);
  }
  burst(p, n, count, color, speed, size, life) { for (let i = 0; i < count; i++) { const s = size * rnd(0.6, 1.4); this.bit(p, V.set(rnd(-1, 1), rnd(-0.6, 1.2), rnd(-1, 1)).multiplyScalar(speed * 0.6).addScaledVector(n, speed * rnd(0.4, 1)), new THREE.Vector3(s, s, s), color, life * rnd(0.6, 1.2)); } }
  // A bullet flew from o to e ([x,y,z]). Returns true if it hit the arena (then an impact sound makes sense).
  impact(o, e, few) {
    const d = new THREE.Vector3(e[0] - o[0], e[1] - o[1], e[2] - o[2]), len = d.length(); if (len < 0.5) return false; d.multiplyScalar(1 / len);
    const back = Math.min(0.4, len * 0.5), from = { x: e[0] - d.x * back, y: e[1] - d.y * back, z: e[2] - d.z * back }, h = this.map.raycast(from, d, back + 0.3), n = this.map.hitNormal(d), p = new THREE.Vector3();
    if (n) { p.set(from.x + d.x * h, from.y + d.y * h, from.z + d.z * h); }
    else if (len < 149) { this.burst(p.set(...e), d.clone().negate(), 5, 0xffd21f, 2.2, 0.035, 0.3); return false; } // stopped in a player
    else { // out of the arena: did it meet the wall at the edge?
      const M = this.map; let t = 1e9, nx = 0, nz = 0;
      if (d.x) { const q = ((d.x > 0 ? M.max[0] : M.min[0]) - o[0]) / d.x; if (q < t) { t = q; nx = -Math.sign(d.x); nz = 0; } } if (d.z) { const q = ((d.z > 0 ? M.max[2] : M.min[2]) - o[2]) / d.z; if (q < t) { t = q; nx = 0; nz = -Math.sign(d.z); } }
      p.set(o[0] + d.x * t, o[1] + d.y * t, o[2] + d.z * t); if (t > 200 || p.y > WALL || p.y < 0) return false; e[0] = p.x; e[1] = p.y; e[2] = p.z; this.mark(p, V.set(nx, 0, nz).clone()); this.burst(p, new THREE.Vector3(nx, 0, nz), 3, 0x8a8f9c, 1.6, 0.03, 0.4); return true;
    }
    const nv = new THREE.Vector3(n.x, n.y, n.z); this.mark(p, nv); this.burst(p, nv, few ? 2 : 5, 0xb9ad92, 1.8, 0.035, 0.45); return true;
  }
  casing(p, right, shotgun, onLand) { // an empty cartridge flies out to the right
    const down = this.map.raycast({ x: p.x, y: p.y, z: p.z }, { x: 0, y: -1, z: 0 }, 6), k = shotgun ? 1.7 : 1;
    this.bit(p, V.copy(right).multiplyScalar(rnd(1.3, 2)).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(1.2, 1.9), rnd(-0.3, 0.3))), new THREE.Vector3(0.006 * k, 0.006 * k, 0.019 * k), shotgun ? 0xc02020 : 0xd9a520, 1.6, 9.8, p.y - down + 0.01, onLand);
  }
  dust(p, count = 7) { for (let i = 0; i < count; i++) { const a = rnd(0, 6.283), s = rnd(0.03, 0.08); this.bit(V.set(p.x + Math.cos(a) * 0.2, p.y + 0.05, p.z + Math.sin(a) * 0.2).clone(), new THREE.Vector3(Math.cos(a) * rnd(0.6, 1.6), rnd(0.3, 1), Math.sin(a) * rnd(0.6, 1.6)), new THREE.Vector3(s, s, s), 0xc9b26a, rnd(0.3, 0.6), 2); } }
  update(dt) {
    if (this.live <= 0) return; this.live -= dt;
    this.data.forEach((b, i) => {
      if (b.life <= 0) return; b.t += dt;
      if (b.t >= b.life) { b.life = 0; O.scale.setScalar(0); }
      else {
        b.v.y -= b.g * dt; b.p.addScaledVector(b.v, dt); b.r.x += 14 * dt; b.r.y += 9 * dt;
        if (b.p.y < b.floor) { b.p.y = b.floor; b.v.y = Math.abs(b.v.y) * 0.35; b.v.x *= 0.5; b.v.z *= 0.5; if (b.sound) { b.sound(b.p); b.sound = null; } if (b.v.y < 0.3) { b.v.set(0, 0, 0); b.g = 0; b.r.x = 0; } }
        O.position.copy(b.p); O.rotation.set(b.r.x, b.r.y, 0); O.scale.copy(b.s).multiplyScalar(Math.min(1, (b.life - b.t) / b.life * 3));
      }
      O.updateMatrix(); this.bits.setMatrixAt(i, O.matrix);
    });
    this.bits.instanceMatrix.needsUpdate = true; if (this.live <= 0) this.live = this.data.some(b => b.life > 0) ? 0.5 : 0;
  }
}
