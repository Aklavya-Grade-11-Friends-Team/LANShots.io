import * as THREE from 'three';

const COLORS = [0x888888, 0xe04040, 0x4080e0]; // no team, red, blue

function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.lineWidth = 6;
  g.strokeStyle = '#000'; g.fillStyle = '#fff';
  g.strokeText(name, 128, 44); g.fillText(name, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(2, 0.5, 1); s.position.y = 2.3;
  return s;
}

// Other players: placeholder model (torso, head, gun, swinging legs) + name tag, smoothed toward snapshots.
export class Remotes {
  constructor(scene) { this.scene = scene; this.map = new Map(); }
  apply(players, myId) {
    const seen = new Set();
    for (const p of players) {
      if (p.id === myId) continue;
      seen.add(p.id);
      let r = this.map.get(p.id);
      if (!r) { r = this.create(p); this.map.set(p.id, r); r.group.position.set(p.x, p.y, p.z); r.yaw = p.yaw; }
      r.target.set(p.x, p.y, p.z); r.tyaw = p.yaw; r.group.visible = p.alive;
      if (r.team !== p.team) { r.team = p.team; r.body.material.color.setHex(COLORS[p.team]); }
    }
    for (const [id, r] of this.map) if (!seen.has(id)) { this.scene.remove(r.group); this.map.delete(id); }
  }
  create(p) {
    const mat = c => new THREE.MeshLambertMaterial({ color: c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.45), mat(COLORS[p.team])); body.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat(0xffddbb)); head.position.y = 1.65;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.6), mat(0x222222)); gun.position.set(0.3, 1.15, -0.4);
    const legGeo = new THREE.BoxGeometry(0.28, 0.8, 0.3); legGeo.translate(0, -0.4, 0); // pivot at the hip
    const legs = [-0.2, 0.2].map(x => { const l = new THREE.Mesh(legGeo, mat(0x2b2b3a)); l.position.set(x, 0.8, 0); return l; });
    const group = new THREE.Group(); group.add(body, head, gun, ...legs, nameTag(p.name));
    this.scene.add(group);
    return { group, body, legs, team: p.team, target: new THREE.Vector3(), yaw: p.yaw, tyaw: p.yaw, lx: p.x, lz: p.z, walk: 0 };
  }
  update(dt) {
    const k = 1 - Math.exp(-15 * dt);
    for (const r of this.map.values()) {
      r.group.position.lerp(r.target, k);
      const d = Math.atan2(Math.sin(r.tyaw - r.yaw), Math.cos(r.tyaw - r.yaw));
      r.yaw += d * k; r.group.rotation.y = r.yaw;
      const sp = dt > 0 ? Math.hypot(r.group.position.x - r.lx, r.group.position.z - r.lz) / dt : 0;
      r.lx = r.group.position.x; r.lz = r.group.position.z;
      r.walk += sp * dt * 1.6;
      const swing = Math.sin(r.walk) * Math.min(sp / 5, 1) * 0.7;
      r.legs[0].rotation.x = swing; r.legs[1].rotation.x = -swing;
    }
  }
}
