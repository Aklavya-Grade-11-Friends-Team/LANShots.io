// What the modes put on the map: places (A, B, C), flags, tags and the bomb, plus the small signs on the screen that show where they are.
// The rules are on the server (server/modes.js); every snapshot brings the list that is drawn here.
import * as THREE from 'three';
import { icon } from './icons.js';

const COL = [0xe8eefc, 0xff3b4e, 0x2f6bff], CSS = ['#e8eefc', 'var(--red)', 'var(--blue)'], YEL = 0xffd21f, V = new THREE.Vector3();
const mesh = (geo, color, opacity = 1) => new THREE.Mesh(geo, opacity < 1 ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }) : new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));

export class Goals {
  // box = the layer for the signs. where(id) = feet of a player, or null if that is me
  constructor(scene, box, where) { this.scene = scene; this.box = box; this.where = where; this.all = new Map(); this.time = 0; this.onBeep = () => {}; this.beep = 0; }
  drop(e) { this.scene.remove(e.o); e.o.traverse(q => { if (q.isMesh) { q.geometry.dispose(); q.material.dispose(); } }); if (e.sign) e.sign.remove(); }
  clear() { for (const e of this.all.values()) this.drop(e); this.all.clear(); }
  apply(list) {
    const seen = new Set();
    for (const g of list || []) {
      const key = g.k + g.id; seen.add(key); let e = this.all.get(key);
      if (!e) { e = { o: this.build(g), sign: document.createElement('div'), look: '' }; this.all.set(key, e); this.scene.add(e.o); e.o.position.set(g.x, g.y, g.z); this.box.append(e.sign); }
      e.g = g;
    }
    for (const [key, e] of this.all) if (!seen.has(key)) { this.drop(e); this.all.delete(key); }
  }
  build(g) {
    const o = new THREE.Group();
    if (g.k === 'zone' || g.k === 'site') {
      const ring = mesh(new THREE.RingGeometry(g.r - 0.16, g.r, 56).rotateX(-Math.PI / 2), YEL, 0.9), wall = mesh(new THREE.CylinderGeometry(g.r, g.r, 0.9, 48, 1, true).translate(0, 0.45, 0), YEL, 0.16), fill = mesh(new THREE.CircleGeometry(g.r, 48).rotateX(-Math.PI / 2), YEL, 0.3);
      ring.position.y = 0.06; fill.position.y = 0.05; o.add(ring, wall, fill);
    } else if (g.k === 'flag') {
      const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8).translate(0, 0.95, 0), 0xd8dde8), cloth = mesh(new THREE.PlaneGeometry(0.85, 0.5, 8, 1).translate(0.45, 1.6, 0), COL[g.team]); pole.castShadow = cloth.castShadow = true; o.add(pole, cloth);
    } else if (g.k === 'tag') {
      const t = mesh(new THREE.BoxGeometry(0.3, 0.44, 0.05).translate(0, 0.75, 0), COL[g.team]); t.material.emissive.setHex(COL[g.team]).multiplyScalar(0.45); o.add(t, mesh(new THREE.RingGeometry(0.36, 0.42, 24).rotateX(-Math.PI / 2).translate(0, 0.05, 0), COL[g.team], 0.8));
    } else {
      const lamp = mesh(new THREE.SphereGeometry(0.05, 10, 8).translate(0.12, 0.27, 0), 0xff2020); lamp.material.emissive.setHex(0xff0000); o.add(mesh(new THREE.BoxGeometry(0.46, 0.22, 0.3).translate(0, 0.11, 0), 0x2b2f3a), mesh(new THREE.BoxGeometry(0.16, 0.06, 0.2).translate(-0.08, 0.24, 0), 0xd9a520), lamp);
    }
    return o;
  }
  // camera = where I look from, me = { team, id, x, y, z } or null, w and h = window size
  update(dt, camera, me, w, h) {
    this.time += dt; this.put = []; const show = !!me; if (this.box.hidden === show) this.box.hidden = !show;
    for (const e of this.all.values()) {
      const { g, o } = e; let x = g.x, y = g.y, z = g.z, up = 2.2, color = CSS[0], text = '', pic = '', near = false;
      if (g.k === 'zone' || g.k === 'site') {
        const col = g.k === 'site' ? YEL : COL[g.own], [ring, wall, fill] = o.children; ring.material.color.setHex(col); wall.material.color.setHex(col); fill.material.color.setHex(g.k === 'site' ? YEL : COL[g.by || g.own]);
        const part = g.k === 'zone' && !g.p && g.own ? 1 : g.p; fill.scale.setScalar(Math.max(0.001, part)); o.visible = !g.off; text = g.id; color = g.k === 'site' ? 'var(--yel)' : CSS[g.own];
      } else if (g.k === 'flag') {
        const at = g.s === 1 ? this.where(g.by) : null, mine = me && g.s === 1 && g.by === me.id; if (at) { x = at.x; y = at.y + 0.45; z = at.z; } o.visible = !mine; near = mine; up = 2.3; pic = 'flag'; color = CSS[g.team];
        o.rotation.y = g.s === 2 ? 0 : this.time * 0.4; o.rotation.z = g.s === 2 ? 0.5 : 0; const P = o.children[1].geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(this.time * 5 + P.getX(i) * 6) * 0.07 * (P.getX(i) - 0.02)); P.needsUpdate = true;
        o.position.set(x, y, z);
      } else if (g.k === 'tag') { o.rotation.y = this.time * 2.5; o.children[0].position.y = Math.sin(this.time * 3) * 0.06; up = 1.3; pic = 'tag'; color = CSS[g.team]; near = !!me && Math.hypot(x - me.x, z - me.z) > 30; }
      else {
        const left = Math.max(0, g.left - (performance.now() - (e.at ??= performance.now()))); if (e.from !== g.left) { e.from = g.left; e.at = performance.now(); }
        const every = Math.max(0.12, Math.min(1, left / 25000)); this.beep += dt; if (!g.off && this.beep >= every) { this.beep = 0; this.onBeep(g); } o.children[2].visible = this.beep < every / 2; pic = 'boom'; color = 'var(--red)'; up = 0.9;
      }
      if (show) this.sign(e, camera, V.set(x, y + up, z), w, h, me, text, pic, color, near || !!g.off);
    }
  }
  sign(e, camera, at, w, h, me, text, pic, color, hide) { // a letter or a picture over the place; at the edge of the screen when it is somewhere else
    const s = e.sign, dist = Math.hypot(at.x - me.x, at.z - me.z), key = [text, pic, color].join(); if (e.look !== key) { e.look = key; s.className = 'mk f' + (pic ? ' pic' : ''); s.innerHTML = `<b></b><small></small>`; s.children[0].innerHTML = pic ? icon(pic) : text; s.style.setProperty('--c', color); }
    s.style.display = hide || dist < 2.5 ? 'none' : ''; if (hide) return;
    at.applyMatrix4(camera.matrixWorldInverse); const back = at.z > 0; at.applyMatrix4(camera.projectionMatrix); let x = at.x, y = at.y; if (back) { x = -x; y = -Math.abs(y) - 0.05; }
    const ex = 1 - 70 / w, top = 1 - 250 / h, low = 1 - 220 / h; if (back || Math.abs(x) > ex || y > top || y < -low) { const k = Math.max(Math.abs(x) / ex, y > 0 ? y / top : -y / low) || 1; if (back || k > 1) { x /= k; y /= k; } }
    let px = (x * 0.5 + 0.5) * w; const py = (0.5 - y * 0.5) * h, dir = px > w / 2 ? -1 : 1; for (let i = 0; i < 6 && dist >= 2.5 && this.put.some(q => Math.abs(q[0] - px) < 40 && Math.abs(q[1] - py) < 48); i++) px += dir * 20; if (dist >= 2.5) this.put.push([px, py]); // signs never cover each other
    s.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`; s.style.opacity = Math.hypot(x * w / h, y) < 0.16 ? 0.35 : 1; // do not hide an enemy behind it
    const m = Math.round(dist) + ' m'; if (s.children[1].textContent !== m) s.children[1].textContent = m;
  }
  // The line under the score: what is happening to me right now. Returns [text, part 0..1 or -1 without a bar]
  task(me) {
    const L = [...this.all.values()].map(e => e.g), in_ = g => Math.hypot(g.x - me.x, g.z - me.z) <= g.r && Math.abs(g.y - me.y) < 2;
    for (const g of L) {
      if (g.k === 'zone' && in_(g)) { if (g.both) return [`Enemies in ${g.id}`, -1]; if (g.own !== me.team) return [`Taking ${g.id}`, g.by === me.team ? g.p : 0]; if (g.p) return [`Holding ${g.id}`, -1]; }
      if (g.k === 'flag' && g.s === 1 && g.by === me.id) { const own = L.find(f => f.k === 'flag' && f.team === me.team); return [own && own.s !== 0 ? 'Your own flag must be home first' : 'Bring the flag home', -1]; }
      if (g.k === 'bomb' && !g.off) return g.own === me.team ? ['Protect the bomb', -1] : in_(g) ? ['Stopping the bomb, stay here', g.p] : g.p ? ['A friend stops the bomb', g.p] : ['Stop the bomb', -1];
      if (g.k === 'site' && !g.off && g.own === me.team && in_(g)) return [`Planting at ${g.id}, stay here`, g.p];
    }
    const site = L.find(g => g.k === 'site' && !g.off); return site && !L.some(g => g.k === 'bomb') ? [site.own === me.team ? 'Plant the bomb at A or B' : 'Defend A and B', -1] : ['', -1];
  }
}
