// First-person gun + hands, drawn in its own scene on top of the world (so it never clips into walls).
// Placeholder boxes for now; when your .glb model arrives, replace buildGun() and keep the named parts
// (mag, slide, lhand, muzzle, dot) so the animations keep working.
// ADS: the red dot of the sight sits at local (0, DOT_Y, *). Aiming moves the gun so that point is exactly at the screen center.
import * as THREE from 'three';
import { weaponOf } from './config.js';
import { settings } from './settings.js';
import { GLTFLoader } from '../lib/three/GLTFLoader.js';

const mat = c => new THREE.MeshLambertMaterial({ color: c });
const DARK = 0x2a2d33, METAL = 0x555a63, SKIN = 0xd9a77c, SLEEVE = 0x3b4a5a, CREAM = 0xcdbfa3;
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };
const cyl = (r, len, c, x, y, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat(c)); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m; };
const DOT_Y = 0.088; // height of the sight's red dot above the gun origin
const HIP = { x: 0.2, y: -0.22, z: -0.32 }, ADS_POS = { x: 0, y: -DOT_Y, z: -0.27 };

// Look of each gun (placeholder boxes): len shortens/lengthens the front part, body = main colour, barrelR = barrel thickness.
// The sight (and so the ADS alignment) is identical on every gun.
const STYLE = {
  rifle:   { body: DARK,     barrelR: 0.014 },
  smg:     { body: 0x3a3f55, barrelR: 0.012 },
  shotgun: { body: 0x5a3f2a, barrelR: 0.022 },
};
function buildGun(id) {
  const st = STYLE[id] || STYLE.rifle, L = weaponOf(id).len, B = st.body;
  const fz = z => z < -0.3 ? -0.3 + (z + 0.3) * L : z; // squeeze / stretch everything in front of the receiver
  const g = new THREE.Group(), parts = {};
  g.add(box(0.06, 0.09, 0.42, B, 0, 0, -0.18), box(0.07, 0.07, 0.2 * L, METAL, 0, 0, fz(-0.5)), cyl(st.barrelR, 0.3 * L, METAL, 0, 0.02, fz(-0.7)),
    box(0.05, 0.1, 0.2, B, 0, -0.01, 0.14), box(0.04, 0.1, 0.05, B, 0, -0.09, 0.02));
  // holographic sight: base, two side walls, top bar (open window in the middle) + a red dot
  g.add(box(0.05, 0.012, 0.08, DARK, 0, 0.051, -0.1), box(0.008, 0.045, 0.07, DARK, -0.025, 0.078, -0.1), box(0.008, 0.045, 0.07, DARK, 0.025, 0.078, -0.1),
    box(0.058, 0.008, 0.07, DARK, 0, 0.104, -0.1));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a2a, depthTest: false }));
  dot.position.set(0, DOT_Y, -0.12); dot.renderOrder = 10; g.add(dot); parts.dot = dot;
  parts.mag = box(0.04, 0.15, 0.07, METAL, 0, -0.11, -0.14); parts.mag.rotation.x = 0.15;
  parts.slide = box(0.03, 0.03, 0.09, METAL, 0.04, 0.03, -0.1); parts.muzzleZ = fz(-0.86);
  g.add(parts.mag, parts.slide);
  // hands + sleeves (left hand supports the front, right hand holds the grip)
  const rh = new THREE.Group(); rh.add(box(0.055, 0.06, 0.08, SKIN, 0, -0.1, 0.03), box(0.06, 0.06, 0.3, SLEEVE, 0.02, -0.15, 0.22)); rh.children[1].rotation.x = -0.35; g.add(rh);
  const lh = new THREE.Group(); lh.add(box(0.06, 0.055, 0.09, SKIN, 0, -0.035, 0), box(0.06, 0.06, 0.34, SLEEVE, -0.07, -0.1, 0.2)); lh.children[1].rotation.set(-0.25, -0.35, 0);
  lh.position.set(0, 0, fz(-0.45)); g.add(lh); parts.lhand = lh; parts.lhandBase = lh.position.clone();
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, parts.muzzleZ); g.add(muzzle); parts.muzzle = muzzle;
  parts.magBase = parts.mag.position.clone(); parts.slideBase = parts.slide.position.clone();
  // muzzle flash: two crossed additive quads
  const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flash = new THREE.Group(); flash.add(new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm));
  const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm); f2.rotation.z = Math.PI / 4; flash.add(f2);
  flash.position.copy(muzzle.position); flash.visible = false; g.add(flash); parts.flash = flash;
  const files = {
    rifle: 'Assault Rifle.glb',
    smg: 'Submachine Gun.glb',
    shotgun: 'Shotgun.glb',
    sniper: 'Sniper Rifle.glb',
  };
  if (files[id]) new GLTFLoader().load(`./assets/models/${files[id]}`, gltf => {
    const model = gltf.scene;
    model.scale.setScalar(id === 'smg' ? 0.7 : id === 'sniper' ? 0.9 : 0.8);
    model.rotation.y = Math.PI;
    model.position.set(0, -0.02, -0.12);
    g.add(model);
  }, undefined, err => console.warn('Weapon model could not be loaded', err));
  return { group: g, parts };
}

const ease = x => x * x * (3 - 2 * x);
const clamp01 = x => Math.max(0, Math.min(1, x));

export class ViewModel {
  constructor(aspect) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.01, 10); // fixed FOV: the gun does not zoom with the world camera
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(1, 2, 1); this.scene.add(dl);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.gun = buildGun('rifle'); this.root.add(this.gun.group);
    this.visible = false;
    this.kick = 0; this.slideT = 0; this.flashT = 0;
    this.reload = null;   // { t, dur }
    this.draw_ = null;    // { t, dur } raise animation after spawning
    this.bob = 0; this.time = 0; this.tiltCur = 0; this.slideCur = 0; this.ads = 0;
  }
  setWeapon(id) { this.root.remove(this.gun.group); this.gun = buildGun(id); this.root.add(this.gun.group); this.reload = null; this.kick = 0; this.slideT = 0; } // swap the model (called on every spawn)
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
  // --- events from the network layer ---
  draw() { this.reload = null; this.draw_ = { t: 0, dur: 0.45 }; this.visible = true; } // raise after spawning
  startReload(dur) { this.draw_ = null; this.reload = { t: 0, dur }; }
  stopReload() { this.reload = null; }
  fire() {
    this.kick = Math.min(1.4, this.kick + 0.55); this.slideT = 1; this.flashT = 0.05;
    const f = this.gun.parts.flash; f.rotation.z = Math.random() * 6.28; f.scale.setScalar((0.8 + Math.random() * 0.6) * (1 - 0.65 * this.ads)); // small flash when aimed so it does not hide the dot
  }
  muzzleWorld(mainCamera, out) { // where tracers should start (world space)
    this.scene.updateMatrixWorld(true);
    this.gun.parts.muzzle.getWorldPosition(out);
    return out.applyMatrix4(mainCamera.matrixWorld);
  }
  // --- per-frame animation ---
  update(dt, st) { // st: { moving, speed, grounded, sliding, ads (0..1) }
    this.time += dt;
    const P = this.gun.parts, r = this.root;
    this.ads = ease(clamp01(st.ads));
    const a = this.ads, h = 1 - a; // h = how much "hip" is left (bob and sway fade out while aiming)
    let px = HIP.x + (ADS_POS.x - HIP.x) * a, py = HIP.y + (ADS_POS.y - HIP.y) * a, pz = HIP.z + (ADS_POS.z - HIP.z) * a, rx = 0, ry = 0, rz = 0;

    // idle breathing + walking bob
    px += Math.sin(this.time * 1.6) * 0.0015 * h; py += Math.sin(this.time * 1.3) * 0.0022 * h;
    if (settings.bob && st.moving && st.grounded && !st.sliding) {
      this.bob += dt * st.speed * 1.5;
      px += Math.cos(this.bob) * 0.006 * h; py += Math.abs(Math.sin(this.bob)) * 0.008 * h; rz += Math.cos(this.bob) * 0.01 * h;
    }
    if (!st.grounded) { py += 0.015 * h; rx += 0.03 * h; } // gun floats a bit in the air

    // sliding: gun drops and cants sideways
    this.slideCur += ((st.sliding ? 1 : 0) - this.slideCur) * Math.min(1, dt * 12);
    const sc = this.slideCur;
    py += -0.03 * sc; rz += 0.22 * sc * h + 0.04 * sc * a; rx += 0.08 * sc; px += 0.02 * sc * h;

    // recoil: gun jumps back and rotates up, then eases home (smaller while aimed)
    this.kick *= Math.exp(-14 * dt);
    const km = 1 - 0.5 * a;
    pz += this.kick * 0.045 * km; py += this.kick * 0.004; rx += this.kick * 0.09 * km;
    // slide / bolt kick on every shot (the gun's "slide" part)
    this.slideT *= Math.exp(-28 * dt);
    P.slide.position.z = P.slideBase.z + this.slideT * 0.055;
    // muzzle flash
    if (this.flashT > 0) { this.flashT -= dt; P.flash.visible = this.flashT > 0; } else P.flash.visible = false;

    // reload animation: tilt, mag out, mag in, rack the slide
    P.mag.position.copy(P.magBase); P.mag.visible = true;
    P.lhand.position.copy(P.lhandBase);
    let tiltTarget = 0;
    if (this.reload) {
      const R = this.reload; R.t += dt;
      const p = clamp01(R.t / R.dur);
      tiltTarget = p < 0.18 ? ease(p / 0.18) : p > 0.88 ? ease((1 - p) / 0.12) : 1;
      let off = 0, vis = true;
      if (p >= 0.28 && p < 0.45) off = -0.35 * ease((p - 0.28) / 0.17);
      else if (p >= 0.45 && p < 0.58) vis = false;
      else if (p >= 0.58 && p < 0.78) off = -0.35 * (1 - ease((p - 0.58) / 0.2));
      P.mag.position.y = P.magBase.y + off; P.mag.visible = vis;
      P.lhand.position.y = P.lhandBase.y - 0.09 * (p > 0.15 && p < 0.8 ? 1 : 0);
      P.lhand.position.z = P.lhandBase.z + (p > 0.15 && p < 0.8 ? 0.28 : 0);
      if (p > 0.84 && p < 0.96) P.slide.position.z = P.slideBase.z + Math.sin((p - 0.84) / 0.12 * Math.PI) * 0.06;
    }
    this.tiltCur += (tiltTarget - this.tiltCur) * Math.min(1, dt * 14);
    const tl = this.tiltCur;
    rz += -0.5 * tl; rx += -0.28 * tl; ry += 0.25 * tl; py += -0.05 * tl; px += -0.05 * tl;

    // draw: the gun rises from below after spawning
    if (this.draw_) {
      const D = this.draw_; D.t += dt; const p = clamp01(D.t / D.dur), dip = 1 - ease(p);
      py += -0.32 * dip; rx += -0.7 * dip; rz += 0.25 * dip;
      if (p >= 1) this.draw_ = null;
    }
    r.position.set(px, py, pz); r.rotation.set(rx, ry, rz);
  }
}
