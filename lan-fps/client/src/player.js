import * as THREE from 'three';
import { settings } from './settings.js';
import { CONFIG } from './config.js';

const PL = CONFIG.player, SL = PL.slide;
const ease = x => x * x * (3 - 2 * x);

export class Player {
  constructor(camera, colliders) {
    this.cam = camera; this.cols = colliders;
    this.pos = new THREE.Vector3(); this.vy = 0; this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.keys = {}; this.r = 0.4; this.h = 1.7; this.eye = PL.eye;
    this.moving = false; this.speed = 0; this.crouching = false;
    this.kickP = 0; this.kickY = 0;       // visual-only recoil (does NOT change where bullets go)
    this.dead = false; this.deadT = 0;    // death camera
    // sliding
    this.sliding = false; this.slideT = 0; this.slideDir = { x: 0, z: 0 }; this.slideCd = 0; this.shiftPrev = false; this.slideStarted = false;
    // aiming down sights: adsWant is set by main.js (mouse), adsAmt animates 0 -> 1
    this.adsWant = false; this.adsAmt = 0; this.ad = CONFIG.weapons[CONFIG.defaultWeapon].ads; // this.ad = current gun's ADS numbers (set by main.js)
    addEventListener('keydown', e => this.keys[e.code] = true);
    addEventListener('keyup', e => this.keys[e.code] = false);
    addEventListener('blur', () => { this.keys = {}; });
    addEventListener('mousemove', e => {
      if (!document.pointerLockElement || this.dead) return;
      const s = 0.002 * settings.sens * (1 + (settings.adsSens - 1) * ease(this.adsAmt)); // slower turning while zoomed
      this.yaw -= e.movementX * s;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * s * (settings.invertY ? -1 : 1)));
    });
  }
  spawn(p) {
    this.pos.set(p.x, 0, p.z); this.vy = 0; this.yaw = Math.atan2(p.x, p.z); this.pitch = 0; this.dead = false; this.deadT = 0; this.kickP = this.kickY = 0; // face map center
    this.endSlide(false); this.slideCd = 0; this.adsAmt = 0; this.eye = PL.eye; this.h = 1.7;
  }
  kick(pitch, yaw) {
    const m = 1 + (this.ad.recoilMult - 1) * ease(this.adsAmt);
    this.kickP = Math.max(-0.18, Math.min(0.18, this.kickP + pitch * m));
    this.kickY = Math.max(-0.12, Math.min(0.12, this.kickY + yaw * m * (Math.random() * 2 - 1)));
  }
  die() { this.dead = true; this.deadT = 0; this.endSlide(false); this.adsWant = false; }
  aim(out) { // exact aim direction from yaw/pitch (no recoil kick) - this is what the server gets
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  hits() {
    const p = this.pos, r = this.r;
    return this.cols.some(b => p.x + r > b.min.x && p.x - r < b.max.x && p.z + r > b.min.z && p.z - r < b.max.z
      && p.y + this.h > b.min.y && p.y < b.max.y);
  }
  startSlide(dx, dz) {
    this.sliding = true; this.slideT = 0; this.slideDir = { x: dx, z: dz }; this.h = SL.height; this.slideStarted = true;
  }
  endSlide(cooldown = true) {
    if (!this.sliding) return;
    this.sliding = false; this.h = 1.7;
    if (cooldown) this.slideCd = SL.cooldown;
    // (no ceilings exist in the map yet. When you add overhead geometry, check hits() here and stay low if blocked.)
  }
  get slideReady() { return this.slideCd <= 0 && !this.sliding; }
  update(dt) {
    const k = this.keys, f = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = 0, wz = 0; // wanted move direction (unit)
    if (f || s) { wx = -sin * f + cos * s; wz = -cos * f - sin * s; const len = Math.hypot(wx, wz); wx /= len; wz /= len; }

    // ---- slide: press Shift while moving on the ground ----
    this.slideCd = Math.max(0, this.slideCd - dt);
    const shift = !!(k.ShiftLeft || k.ShiftRight);
    if (shift && !this.shiftPrev && !this.sliding && this.slideCd <= 0 && this.onGround && (wx || wz) && this.speed >= SL.minSpeed) this.startSlide(wx, wz);
    this.shiftPrev = shift;

    let vx = 0, vz = 0;
    if (this.sliding) {
      this.slideT += dt;
      const q = Math.min(1, this.slideT / SL.time), v = SL.speed + (SL.endSpeed - SL.speed) * ease(q);
      vx = this.slideDir.x * v * dt; vz = this.slideDir.z * v * dt;
      if (this.slideT >= SL.time || !this.onGround) this.endSlide();
    } else if (wx || wz) {
      const sp = PL.walkSpeed * (1 + (this.ad.speedMult - 1) * ease(this.adsAmt)) * dt;
      vx = wx * sp; vz = wz * sp;
    }
    const x0 = this.pos.x, z0 = this.pos.z;
    this.pos.x += vx; if (this.hits()) { this.pos.x -= vx; if (this.sliding) this.endSlide(); }
    this.pos.z += vz; if (this.hits()) { this.pos.z -= vz; if (this.sliding) this.endSlide(); }
    this.speed = dt > 0 ? Math.hypot(this.pos.x - x0, this.pos.z - z0) / dt : 0;
    this.moving = this.speed > 0.5;
    if (k.Space && this.onGround) { this.vy = 8; if (this.sliding) this.endSlide(); } // jumping cancels a slide
    this.vy -= 25 * dt;
    const dy = this.vy * dt; this.pos.y += dy; this.onGround = false;
    if (this.hits()) { if (this.vy < 0) this.onGround = true; this.pos.y -= dy; this.vy = 0; }
    if (this.pos.y <= 0) { this.pos.y = 0; this.vy = 0; this.onGround = true; }
    this.crouching = this.onGround && !this.sliding && !this.moving;
    if (this.crouching) { this.h = 1.05; } else if (!this.sliding) { this.h = 1.7; }
  }
  applyCamera(dt = 0) {
    // ADS animates toward adsWant; camera height eases between standing and sliding
    const step = dt / this.ad.time;
    this.adsAmt = Math.max(0, Math.min(1, this.adsAmt + (this.adsWant && !this.dead ? step : -step)));
    const targetEye = this.sliding ? SL.eye : (this.crouching ? 1.05 : PL.eye);
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 16);
    this.kickP *= Math.exp(-9 * dt); this.kickY *= Math.exp(-9 * dt); // recoil eases back
    const ks = settings.recoil;
    let y = this.pos.y + this.eye, roll = this.sliding ? 0.035 : 0, pitch = this.pitch + this.kickP * ks;
    if (this.dead) { // fall to the floor and roll over
      this.deadT += dt; const q = Math.min(1, this.deadT / 0.6), e = q * q * (3 - 2 * q);
      y = this.pos.y + this.eye - 1.25 * e; roll = 1.1 * e; pitch = Math.max(-1.2, this.pitch - 0.5 * e);
    }
    this.cam.position.set(this.pos.x, y, this.pos.z);
    this.cam.rotation.set(pitch, this.yaw + this.kickY * ks, roll, 'YXZ');
  }
}
