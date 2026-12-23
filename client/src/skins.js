// Pictures of the characters (lobby, tables, skin screen) and the turning 3D preview on the skin screen.
// A picture is client/assets/chars/<name>.png; a new character without one is drawn here from its model.
import * as THREE from 'three';
import { Rig } from './rig.js';

export const skinName = id => { const s = String(id).replace(/[_-]+/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

class Stage { // a small extra 3D scene with one character
  constructor(w, h, canvas) {
    this.R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); this.R.setSize(w, h, false);
    this.scene = new THREE.Scene(); this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8890b0, 2.4)); const d = new THREE.DirectionalLight(0xfff0d8, 2.2); d.position.set(1.5, 3, 4); this.scene.add(d);
    this.cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 20); this.id = ''; this.rig = null; this.angle = 0.35; this.job = 0;
  }
  async set(id, clip = 'Idle') {
    const job = ++this.job, rig = await Rig.create(id, 0); if (job !== this.job) return; // another one was picked in the meantime
    if (this.rig) this.scene.remove(this.rig.model); this.rig = rig; this.id = id; this.scene.add(rig.model);
    const c = rig.clips[clip] || rig.clips.Idle_Gun; this.mixer = new THREE.AnimationMixer(rig.model); if (c) this.mixer.clipAction(c).play(); this.mixer.update(0.1);
  }
  draw(dt = 0) { if (!this.rig) return; this.mixer.update(dt); this.rig.model.rotation.y = this.angle; this.R.render(this.scene, this.cam); }
}

async function pictures(model) { // some characters have pictures on their skin (textures); wait until those are loaded, or the portrait is black
  const maps = []; model.traverse(o => { for (const m of [o.material].flat()) if (m && m.map) maps.push(m.map); });
  for (let i = 0; i < 60 && maps.some(m => !m.image); i++) await new Promise(r => setTimeout(r, 50));
}
let studio = null, queue = Promise.resolve(); const made = new Map();
export function drawPortrait(id) { // head and shoulders, one after the other. Returns a promise of a picture address
  if (!made.has(id)) made.set(id, queue = queue.catch(() => {}).then(async () => {
    studio ||= new Stage(128, 128); studio.angle = 0.3; studio.cam.position.set(0, 1.62, 2.1); studio.cam.lookAt(0, 1.52, 0); await studio.set(id); await pictures(studio.rig.model); studio.draw(); return studio.R.domElement.toDataURL('image/png');
  }));
  return made.get(id);
}
export function portrait(id, cls = 'face') {
  const i = document.createElement('img'); i.className = cls; i.alt = ''; i.title = skinName(id); i.draggable = false;
  i.onerror = () => { i.onerror = null; drawPortrait(id).then(u => { i.src = u; }).catch(() => {}); }; i.src = `./assets/chars/${encodeURIComponent(id)}.png`; return i;
}

let big = null;
export function showPreview(canvas, id, dt) { // called every frame while the skin screen is open
  if (!big) { big = new Stage(canvas.width, canvas.height, canvas); big.cam.position.set(0, 1.15, 4.9); big.cam.lookAt(0, 0.95, 0); }
  if (id && big.want !== id) { big.want = id; big.set(id).catch(e => console.error('Could not load skin', id, e)); }
  big.angle += dt * 0.7; big.draw(dt);
}
