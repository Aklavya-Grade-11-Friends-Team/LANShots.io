// Small .glb loader (no CDN, no extra library). Supports what our models use: meshes, materials (colour + optional texture),
// skeletons (skins) and animations. Returns { scene, clips } where clips is { Run: AnimationClip, ... }.
import * as THREE from 'three';
import { parseGLB, readAccessor } from './map.js';

const cache = new Map(); // url -> Promise, so every model is downloaded and parsed only once
export function loadGLB(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }).then(build));
  return cache.get(url);
}

function makeMaterial(m, glb) {
  const pbr = (m && m.pbrMetallicRoughness) || {}, c = pbr.baseColorFactor || [1, 1, 1, 1];
  const mat = new THREE.MeshLambertMaterial({ name: (m && m.name) || '' });
  mat.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
  if (m && m.emissiveFactor) mat.emissive.setRGB(...m.emissiveFactor, THREE.LinearSRGBColorSpace);
  if (m && m.doubleSided) mat.side = THREE.DoubleSide;
  if (m && m.alphaMode === 'BLEND') { mat.transparent = true; mat.opacity = c[3]; }
  if (pbr.baseColorTexture) {
    const tex = glb.json.textures[pbr.baseColorTexture.index], img = glb.json.images[tex.source], v = glb.json.bufferViews[img.bufferView];
    const url = URL.createObjectURL(new Blob([glb.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)], { type: img.mimeType }));
    mat.map = new THREE.TextureLoader().load(url); mat.map.flipY = false; mat.map.colorSpace = THREE.SRGBColorSpace;
  }
  return mat;
}

function build(buffer) {
  const glb = parseGLB(buffer), j = glb.json;
  const mats = (j.materials || []).map(m => makeMaterial(m, glb)), plain = makeMaterial(null, glb);
  const jointSet = new Set((j.skins || []).flatMap(s => s.joints));
  const nodes = j.nodes.map((n, i) => {
    const o = jointSet.has(i) ? new THREE.Bone() : new THREE.Group();
    o.name = n.name || '';
    if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); }
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  const scene = new THREE.Group();
  j.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
  for (const r of j.scenes[j.scene || 0].nodes) scene.add(nodes[r]);
  scene.updateMatrixWorld(true);
  const NAMES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' };
  j.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const skin = n.skin !== undefined ? j.skins[n.skin] : null;
    let skeleton = null;
    if (skin) {
      const inv = readAccessor(glb, skin.inverseBindMatrices);
      skeleton = new THREE.Skeleton(skin.joints.map(k => nodes[k]), skin.joints.map((_, k) => new THREE.Matrix4().fromArray(inv.array, k * 16)));
    }
    for (const p of j.meshes[n.mesh].primitives) {
      const g = new THREE.BufferGeometry();
      for (const [k, name] of Object.entries(NAMES)) if (p.attributes[k] !== undefined) { const a = readAccessor(glb, p.attributes[k]); g.setAttribute(name, new THREE.BufferAttribute(a.array, a.size, a.normalized)); }
      if (p.indices !== undefined) g.setIndex(new THREE.BufferAttribute(readAccessor(glb, p.indices).array, 1));
      if (!g.attributes.normal) g.computeVertexNormals();
      const mat = p.material === undefined ? plain : mats[p.material];
      const mesh = skin ? new THREE.SkinnedMesh(g, mat) : new THREE.Mesh(g, mat);
      mesh.name = n.name || ''; nodes[i].add(mesh);
      if (skin) { mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; } // glTF: vertices of a skinned mesh are placed by the bones only
    }
  });
  const clips = {};
  for (const a of j.animations || []) {
    const tracks = [];
    for (const c of a.channels) {
      const s = a.samplers[c.sampler], node = nodes[c.target.node], path = c.target.path;
      if (!node || path === 'weights') continue;
      const T = path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
      const prop = path === 'rotation' ? 'quaternion' : path === 'scale' ? 'scale' : 'position';
      const tr = new T(`${THREE.PropertyBinding.sanitizeNodeName(node.name)}.${prop}`, readAccessor(glb, s.input).array, readAccessor(glb, s.output).array);
      if (s.interpolation === 'STEP') tr.setInterpolation(THREE.InterpolateDiscrete);
      tracks.push(tr);
    }
    clips[a.name.split('|').pop()] = new THREE.AnimationClip(a.name.split('|').pop(), -1, tracks);
  }
  scene.traverse(o => { o.name = THREE.PropertyBinding.sanitizeNodeName(o.name); });
  return { scene, clips };
}

// Object3D.clone() shares skeletons between copies; this gives every copy its own bones and its own materials.
export function cloneModel(src) {
  const copy = src.clone(true), a = [], b = [], mats = new Map();
  src.traverse(o => a.push(o)); copy.traverse(o => b.push(o));
  const twin = new Map(a.map((o, i) => [o, b[i]]));
  a.forEach((o, i) => {
    if (!o.isMesh) return;
    if (!mats.has(o.material)) mats.set(o.material, o.material.clone());
    b[i].material = mats.get(o.material);
    if (o.isSkinnedMesh) { b[i].bind(new THREE.Skeleton(o.skeleton.bones.map(x => twin.get(x)), o.skeleton.boneInverses), o.bindMatrix); b[i].frustumCulled = false; }
  });
  return copy;
}
