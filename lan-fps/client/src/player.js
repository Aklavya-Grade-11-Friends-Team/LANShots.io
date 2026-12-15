import * as THREE from 'three';

export class Player {
  constructor(camera, colliders) {
    this.cam = camera; this.cols = colliders;
    this.pos = new THREE.Vector3(); this.vy = 0; this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.keys = {}; this.r = 0.4; this.h = 1.7; this.eye = 1.6;
    addEventListener('keydown', e => this.keys[e.code] = true);
    addEventListener('keyup', e => this.keys[e.code] = false);
    addEventListener('mousemove', e => {
      if (!document.pointerLockElement) return;
      this.yaw -= e.movementX * 0.002;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.002));
    });
  }
  spawn(p) { this.pos.set(p.x, 0, p.z); this.vy = 0; this.yaw = Math.atan2(p.x, p.z); this.pitch = 0; } // face map center
  hits() {
    const p = this.pos, r = this.r;
    return this.cols.some(b => p.x + r > b.min.x && p.x - r < b.max.x && p.z + r > b.min.z && p.z - r < b.max.z
      && p.y + this.h > b.min.y && p.y < b.max.y);
  }
  update(dt) {
    const k = this.keys, f = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    let vx = 0, vz = 0;
    if (f || s) {
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      vx = -sin * f + cos * s; vz = -cos * f - sin * s;
      const len = Math.hypot(vx, vz); vx = vx / len * 6 * dt; vz = vz / len * 6 * dt;
    }
    this.pos.x += vx; if (this.hits()) this.pos.x -= vx;
    this.pos.z += vz; if (this.hits()) this.pos.z -= vz;
    if (k.Space && this.onGround) this.vy = 8;
    this.vy -= 25 * dt;
    const dy = this.vy * dt; this.pos.y += dy; this.onGround = false;
    if (this.hits()) { if (this.vy < 0) this.onGround = true; this.pos.y -= dy; this.vy = 0; }
    if (this.pos.y <= 0) { this.pos.y = 0; this.vy = 0; this.onGround = true; }
  }
  applyCamera() {
    this.cam.position.set(this.pos.x, this.pos.y + this.eye, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
