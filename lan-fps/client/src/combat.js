// Pure combat math shared by the server (real hit checks) and tests. No three.js imports.
import { CONFIG } from './config.js';

// Damage multiplier by distance: 1.0 until falloff.start, then linear down to falloff.min at falloff.end.
export function falloff(f, dist) {
  if (dist <= f.start) return 1;
  if (dist >= f.end) return f.min;
  return 1 - (1 - f.min) * (dist - f.start) / (f.end - f.start);
}

// Ray vs sphere. Returns distance along the ray or null.
export function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t = -b - s;
  if (t >= 0) return t;
  return -b + s >= 0 ? 0 : null; // origin inside the sphere
}

// Ray vs vertical capsule: axis from (x,y0,z) to (x,y1,z), radius r.
export function rayCapsuleY(o, d, x, y0, y1, z, r) {
  let best = null;
  const take = t => { if (t !== null && (best === null || t < best)) best = t; };
  // side of the cylinder (2D circle test in x/z, then clip by height)
  const ox = o.x - x, oz = o.z - z;
  const a = d.x * d.x + d.z * d.z;
  if (a > 1e-12) {
    const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      for (const t of [(-b - s) / a, (-b + s) / a]) {
        if (t < 0) continue;
        const y = o.y + d.y * t;
        if (y >= y0 && y <= y1) { take(t); break; }
      }
    }
  }
  take(raySphere(o, d, { x, y: y0, z }, r));
  take(raySphere(o, d, { x, y: y1, z }, r));
  return best;
}

// Test one ray against a player at (x,y,z). Returns { t, head } or null. Head wins if it is hit first (or nearly the same time).
// p.sl = 1 while the player is sliding: head and body are lower, so they are a smaller target.
export function rayPlayer(o, d, p) {
  const P = CONFIG.player, S = P.slide;
  const headY = p.sl ? S.headY : (p.cr ? 1.05 : P.headY);
  const bodyY1 = p.sl ? S.bodyY1 : (p.cr ? 0.8 : P.bodyY1);
  const th = raySphere(o, d, { x: p.x, y: p.y + headY, z: p.z }, P.headR);
  const tb = rayCapsuleY(o, d, p.x, p.y + P.bodyY0, p.y + bodyY1, p.z, P.bodyR);
  if (th === null && tb === null) return null;
  if (th !== null && (tb === null || th <= tb + 0.05)) return { t: th, head: true };
  return { t: tb, head: false };
}

// Random direction inside a cone of half-angle `deg` around unit vector d (uniform over the disc).
export function randomInCone(d, deg, rnd = Math.random) {
  if (deg <= 0) return { x: d.x, y: d.y, z: d.z };
  // build two vectors perpendicular to d
  let ux, uy, uz;
  if (Math.abs(d.y) < 0.99) { ux = d.z; uy = 0; uz = -d.x; } else { ux = 1; uy = 0; uz = 0; } // cross(up, d) or x axis
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = d.y * uz - d.z * uy, vy = d.z * ux - d.x * uz, vz = d.x * uy - d.y * ux; // v = d x u
  const r = Math.tan(deg * Math.PI / 180) * Math.sqrt(rnd()), a = rnd() * Math.PI * 2;
  const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
  const x = d.x + ux * cx + vx * cy, y = d.y + uy * cx + vy * cy, z = d.z + uz * cx + vz * cy;
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}
