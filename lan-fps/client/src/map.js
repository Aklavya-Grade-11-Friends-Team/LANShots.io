// Map data shared by the client (renders it) and the server (hit checks). No three.js imports here.
export const SPAWNS = [{ x: -22, z: -22 }, { x: 22, z: -22 }, { x: 22, z: 22 }, { x: -22, z: 22 }];
const G = 0x8a8f98;
// [x, z, width, depth, height, color]
export const BOXES = [
  [0, -30, 60, 1, 4, G], [0, 30, 60, 1, 4, G], [-30, 0, 1, 60, 4, G], [30, 0, 1, 60, 4, G], // outer walls
  [0, 0, 6, 6, 3, 0x9a7b5a], [-12, -8, 4, 2, 1.5, G], [12, 8, 4, 2, 1.5, G], [-10, 12, 2, 2, 2.5, G],
  [10, -12, 2, 2, 2.5, G], [0, -14, 8, 1, 2, G], [0, 14, 8, 1, 2, G],
];
export const toAABB = ([x, z, w, d, h]) => ({ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: h, z: z + d / 2 } });

// Ray vs box (slab method). Returns distance along the ray, or null on a miss.
export function rayBox(o, d, b) {
  let t0 = 0, t1 = Infinity;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < b.min[a] || o[a] > b.max[a]) return null; continue; }
    let n = (b.min[a] - o[a]) / d[a], f = (b.max[a] - o[a]) / d[a];
    if (n > f) [n, f] = [f, n];
    t0 = Math.max(t0, n); t1 = Math.min(t1, f);
    if (t0 > t1) return null;
  }
  return t0;
}
