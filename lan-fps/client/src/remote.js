import * as THREE from 'three';
import { weaponOf } from './config.js';
import { GLTFLoader } from '../lib/three/GLTFLoader.js';

const COLORS = [0x888888, 0xe04040, 0x4080e0]; // no team, red, blue
const TAGCOL = ['#ffffff', '#ff8a8a', '#8ac0ff'];
const mat = c => new THREE.MeshLambertMaterial({ color: c });

function nameTag(name, team) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.lineWidth = 6;
  g.strokeStyle = '#000'; g.fillStyle = TAGCOL[team] || '#fff';
  g.strokeText(name, 128, 44); g.fillText(name, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true, depthWrite: false }));
  s.scale.set(2, 0.5, 1); s.position.y = 2.3;
  return s;
}

// Placeholder gun for remote players. Replace with your .glb later (keep userData.flash for the muzzle flash).
function gunMesh(id) {
  const W = weaponOf(id), g = new THREE.Group(), len = 0.75 * W.len, thick = id === 'shotgun' ? 0.055 : 0.035;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, len * 0.6), mat(0x2a2d33)));
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, len * 0.5), mat(0x555a63)); barrel.position.set(0, 0.02, -len * 0.45); g.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.06), mat(0x2a2d33)); grip.position.set(0, -0.09, 0.08); g.add(grip);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.08), mat(0x1a1c20)); sight.position.set(0, 0.075, -0.05); g.add(sight);
  const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), fm); flash.position.set(0, 0.02, -len * 0.7 - 0.1); flash.visible = false; g.add(flash);
  g.userData.flash = flash;
  const files = { rifle: 'Assault Rifle.glb', smg: 'Submachine Gun.glb', shotgun: 'Shotgun.glb', sniper: 'Sniper Rifle.glb' };
  if (files[id]) new GLTFLoader().load(`./assets/models/${files[id]}`, gltf => {
    const model = gltf.scene;
    model.scale.setScalar(id === 'smg' ? 0.7 : id === 'sniper' ? 0.9 : 0.8);
    model.rotation.y = Math.PI;
    g.add(model);
  }, undefined, err => console.warn('Remote weapon model could not be loaded', err));
  return g;
}

// Other players: placeholder model (torso, head, arms, gun, swinging legs) + name tag, smoothed toward snapshots.
// Enemy name tags are hidden by walls; only TEAMMATES' tags show through walls.
export class Remotes {
  constructor(scene) { this.scene = scene; this.map = new Map(); }
  apply(players, myId, myTeam) {
    const seen = new Set();
    for (const p of players) {
      if (p.id === myId) continue;
      seen.add(p.id);
      let r = this.map.get(p.id);
      if (!r) { r = this.create(p); this.map.set(p.id, r); r.root.position.set(p.x, p.y, p.z); r.yaw = p.yaw; }
      r.target.set(p.x, p.y, p.z); r.tyaw = p.yaw; r.pitch = p.pt || 0;
      if (r.team !== p.team) { r.team = p.team; r.body.material.color.setHex(COLORS[p.team]); }
      if (p.w && r.wid !== p.w) { r.hold.remove(r.gun); r.gun = gunMesh(p.w); r.hold.add(r.gun); r.wid = p.w; } // they picked another gun
      r.tsl = p.sl ? 1 : 0; r.tcr = p.cr ? 1 : 0; r.tads = p.ads ? 1 : 0;
      // alive -> dead: play the fall animation; dead -> alive: stand back up
      if (r.alive && !p.alive) { r.deadT = 0; }
      if (!r.alive && p.alive) { r.deadT = -1; r.root.position.set(p.x, p.y, p.z); r.reload = null; }
      r.alive = p.alive;
      r.protect = !!p.sp;
      const friendly = !!myTeam && p.team === myTeam;
      r.tag.material.depthTest = !friendly;          // teammates: always visible (through walls). Enemies: hidden behind walls.
      r.tag.renderOrder = friendly ? 999 : 0;
    }
    for (const [id, r] of this.map) if (!seen.has(id)) { this.scene.remove(r.root); this.map.delete(id); }
  }
  weaponState(m) { // from the server: reloading animation
    const r = this.map.get(m.id); if (!r) return;
    r.reload = m.st === 'reloading' ? { t: 0, dur: m.dur || 1 } : null;
  }
  flash(id) { const r = this.map.get(id); if (r) r.flashT = 0.05; }
  create(p) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.45), mat(COLORS[p.team])); body.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat(0xffddbb)); head.position.y = 1.55;
    const legGeo = new THREE.BoxGeometry(0.28, 0.8, 0.3); legGeo.translate(0, -0.4, 0); // pivot at the hip
    const legs = [-0.2, 0.2].map(x => { const l = new THREE.Mesh(legGeo, mat(0x2b2b3a)); l.position.set(x, 0.8, 0); return l; });
    // aim group pivots at the shoulders: holds both arms and the gun, tilts up/down with the player's pitch
    const aim = new THREE.Group(); aim.position.set(0, 1.35, 0);
    const gun = gunMesh(p.w);
    const hold = new THREE.Group(); hold.position.set(0.22, -0.2, -0.3); hold.add(gun);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.5), mat(0x3b4a5a)); armR.position.set(0.28, -0.2, -0.2); armR.rotation.y = -0.15;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.6), mat(0x3b4a5a)); armL.position.set(-0.05, -0.2, -0.45); armL.rotation.y = 0.35;
    aim.add(hold, armR, armL);
    const tilt = new THREE.Group(); tilt.add(body, head, aim, ...legs);            // tilt = fall-over rotation (around the feet)
    const tag = nameTag(p.name, p.team);
    const root = new THREE.Group(); root.add(tilt, tag);
    this.scene.add(root);
    const r = { wid: p.w, root, tilt, aim, hold, body, legs, gun, tag, team: p.team, target: new THREE.Vector3(), yaw: p.yaw, tyaw: p.yaw, lx: p.x, lz: p.z, walk: 0,
      alive: p.alive, deadT: p.alive ? -1 : 99, pitch: 0, reload: null, flashT: 0, protect: false, sl: 0, tsl: 0, cr: 0, tcr: 0, ads: 0, tads: 0,
      mats: [body.material, head.material, armR.material, armL.material, ...legs.map(l => l.material)] };
    const characters = ['Adventurer.glb','Astronaut.glb','Beach Character.glb','Casual Character.glb','Farmer.glb','Hoodie Character.glb','King.glb','Punk.glb','Swat.glb','Worker.glb'];
    const hash = [...(p.name || 'Player')].reduce((n, c) => (n + c.charCodeAt(0)) >>> 0, 0);
    new GLTFLoader().load(`./assets/models/Characters/${characters[hash % characters.length]}`, gltf => {
      const model = gltf.scene;
      model.scale.setScalar(0.9);
      model.position.y = 0;
      tilt.add(model);
      body.visible = false; head.visible = false; legs.forEach(leg => { leg.visible = false; });
      armR.visible = false; armL.visible = false;
    }, undefined, err => console.warn('Character model could not be loaded', err));
    return r;
  }
  update(dt) {
    const k = 1 - Math.exp(-15 * dt);
    for (const r of this.map.values()) {
      r.root.position.lerp(r.target, k);
      const d = Math.atan2(Math.sin(r.tyaw - r.yaw), Math.cos(r.tyaw - r.yaw));
      r.yaw += d * k; r.root.rotation.y = r.yaw;
      const sp = dt > 0 ? Math.hypot(r.root.position.x - r.lx, r.root.position.z - r.lz) / dt : 0;
      r.lx = r.root.position.x; r.lz = r.root.position.z;
      r.walk += sp * dt * 1.6;
      const swing = Math.sin(r.walk) * Math.min(sp / 5, 1) * 0.7;
      r.legs[0].rotation.x = swing; r.legs[1].rotation.x = -swing;

      // death animation: fall backwards over 0.6 s, lie there ~2.4 s, then vanish until respawn
      if (!r.alive) {
        if (r.deadT >= 0) r.deadT += dt;
        const q = Math.min(1, Math.max(0, r.deadT) / 0.6), e = q * q * (3 - 2 * q);
        r.tilt.rotation.x = e * (Math.PI / 2 - 0.05);
        r.root.visible = r.deadT < 2.4; r.tag.visible = false; r.legs[0].rotation.x = r.legs[1].rotation.x = 0;
      } else { r.tilt.rotation.x = 0; r.root.visible = true; r.tag.visible = true; }

      // slide = crouched/squashed body (matches the lower server hitbox), ADS = gun pulled toward the center
      r.sl += (r.tsl - r.sl) * k; r.cr += (r.tcr - r.cr) * k; r.ads += (r.tads - r.ads) * k;
      const crouch = r.alive ? Math.max(r.sl, r.cr) : 0;
      r.tilt.scale.y = 1 - 0.38 * crouch; r.tag.position.y = 2.3 - 0.85 * crouch;
      if (crouch > 0.05) { r.legs[0].rotation.x = r.legs[1].rotation.x = -0.9 * crouch; }

      // aim pitch + reload pose
      let tilt = 0;
      if (r.reload) { r.reload.t += dt; const p = Math.min(1, r.reload.t / r.reload.dur); tilt = p < 0.15 ? p / 0.15 : p > 0.88 ? (1 - p) / 0.12 : 1; }
      r.aim.rotation.x = Math.max(-1.2, Math.min(1.2, r.pitch)) * 0.9 - 0.3 * tilt;
      r.hold.rotation.z = 0.5 * tilt; r.hold.position.x = 0.22 - 0.14 * r.ads; r.hold.position.y = -0.2 + 0.03 * r.ads;

      const f = r.gun.userData.flash; if (r.flashT > 0) { r.flashT -= dt; f.visible = r.flashT > 0; } else f.visible = false;
      for (const m of r.mats) { m.transparent = r.protect; m.opacity = r.protect ? 0.45 : 1; } // spawn-protected players look ghostly
    }
  }
}
