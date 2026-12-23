// The crosshair: lines + dot + ring + a shape, each can be switched off (size 0). Drawn on a 2D canvas.
// All sizes are real pixels on the screen. Settings > Crosshair changes them; a short text code shares them with friends.
export const XH_SHAPES = ['none', 'heart', 'star', 'diamond', 'triangle', 'bolt', 'arrow'];
export const XH_DEFAULT = { len: 0, thick: 3, gap: 6, top: true, dot: 0, ring: 11.5, ringT: 3, shape: 'none', shapeS: 10, opacity: 100, color: '#ffd21f', out: 0, outColor: '#000000' }; // the ring of the UI design
export const XH_LIMITS = { len: [0, 30], thick: [1, 8], gap: [0, 20], dot: [0, 12], ring: [0, 30], ringT: [1, 8], shapeS: [4, 24], opacity: [20, 100], out: [0, 3] };
const ORDER = ['len', 'thick', 'gap', 'top', 'dot', 'ring', 'ringT', 'shape', 'shapeS', 'opacity', 'color', 'out', 'outColor'];

// name, code (the same codes as in the "Share code" field)
export const XH_PRESETS = [
  ['Ring', 'LS1-0-3-6-1-0-11.5-3-0-10-100-ffd21f-0-000000'],
  ['Dot', 'LS1-0-3-6-1-5-0-2-0-10-100-ff3b4e-1-000000'],
  ['Classic', 'LS1-8-2-4-1-0-0-2-0-10-100-39ff88-1-000000'],
  ['Cross + dot', 'LS1-8-2-5-1-3-0-2-0-10-100-22e5ff-1-000000'],
  ['Small plus', 'LS1-5-2-0-1-0-0-2-0-10-100-ffffff-1-000000'],
  ['T shape', 'LS1-9-2-4-0-0-0-2-0-10-100-39ff88-1-000000'],
  ['Ring + dot', 'LS1-0-3-6-1-4-12-2-0-10-100-ffffff-1-000000'],
  ['Ring cross', 'LS1-7-2-12-1-0-9-2-0-10-100-ffd21f-1-000000'],
  ['Long', 'LS1-22-2-6-1-3-0-2-0-10-100-22e5ff-1-000000'],
  ['Heavy plus', 'LS1-12-5-0-1-0-0-2-0-10-100-ff9a1f-1-000000'],
  ['Heart', 'LS1-0-3-6-1-0-0-2-1-9-100-ff5fd2-1-000000'],
  ['Star', 'LS1-0-3-6-1-0-0-2-2-10-100-ffd21f-1-000000'],
];

function old(x) { // crosshairs saved before version 7.3 had a style number
  const num = (v, d) => Number.isFinite(v) ? v : d, s = num(x.size, 1), t = Math.max(1, num(x.thickness, 3) * s), g = num(x.gap, 6), R = (4 + g * 0.5) * s;
  const base = { ...XH_DEFAULT, color: x.color, opacity: num(x.opacity, 1) * 100, thick: t, ringT: t, ring: 0 };
  return { ...base, ...[{ len: 14 * s, gap: g * s, dot: t * 1.8 }, { len: 20 * s, gap: 0, dot: t * 2.8 }, { len: 14 * s, gap: R, ring: R }, { len: 14 * s, gap: R, ring: R, out: 1 }, { dot: t * 2.2 + 2 }, { ring: (5.5 + g) * s }][x.style] };
}
export function cleanCrosshair(x) { // whatever was saved or pasted -> always a complete, valid crosshair
  const r = { ...XH_DEFAULT }; if (!x || typeof x !== 'object') return r; if ('style' in x) x = old(x);
  for (const [k, [a, b]] of Object.entries(XH_LIMITS)) if (Number.isFinite(x[k])) r[k] = Math.round(Math.max(a, Math.min(b, x[k])) * 2) / 2;
  if (typeof x.top === 'boolean') r.top = x.top;
  if (XH_SHAPES.includes(x.shape)) r.shape = x.shape;
  for (const k of ['color', 'outColor']) if (/^#[0-9a-f]{6}$/i.test(x[k])) r[k] = x[k].toLowerCase();
  return r;
}
export const toCode = x => 'LS1-' + ORDER.map(k => k === 'top' ? (x.top ? 1 : 0) : k === 'shape' ? XH_SHAPES.indexOf(x.shape) : String(x[k]).replace('#', '')).join('-');
export function fromCode(text) { // null = not a crosshair code
  const v = String(text).trim().toLowerCase().split('-'); if (v.shift() !== 'ls1' || v.length !== ORDER.length) return null;
  const x = {}; ORDER.forEach((k, i) => { x[k] = k === 'top' ? v[i] === '1' : k === 'shape' ? XH_SHAPES[v[i]] : k === 'color' || k === 'outColor' ? '#' + v[i] : v[i] === '' ? NaN : Number(v[i]); });
  return Object.keys(XH_LIMITS).some(k => !Number.isFinite(x[k])) || !x.shape || ![x.color, x.outColor].every(c => /^#[0-9a-f]{6}$/.test(c)) ? null : cleanCrosshair(x);
}

const POLY = { // corner points, 1 = the shape size
  diamond: [[0, -1], [0.75, 0], [0, 1], [-0.75, 0]], triangle: [[0, -1], [0.95, 0.7], [-0.95, 0.7]], arrow: [[0, -1], [0.8, 0.9], [0, 0.45], [-0.8, 0.9]],
  bolt: [[0.25, -1], [-0.65, 0.15], [-0.08, 0.15], [-0.25, 1], [0.65, -0.2], [0.08, -0.2]],
  star: Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, r = i % 2 ? 0.42 : 1; return [Math.sin(a) * r, -Math.cos(a) * r]; }),
};
function shapePath(g, name, s) {
  g.beginPath();
  if (name === 'heart') { g.moveTo(0, s * 0.95); g.bezierCurveTo(-s * 1.7, -s * 0.25, -s * 0.75, -s * 1.35, 0, -s * 0.45); g.bezierCurveTo(s * 0.75, -s * 1.35, s * 1.7, -s * 0.25, 0, s * 0.95); }
  else POLY[name].forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s));
  g.closePath();
}
// size = width and height of the canvas on the page, zoom = enlarge (previews)
export function drawCrosshair(canvas, x, size = 200, zoom = 1) {
  const k = window.devicePixelRatio || 1, px = Math.round(size * k); canvas.width = canvas.height = px; canvas.style.width = canvas.style.height = size + 'px'; canvas.style.opacity = x.opacity / 100;
  const g = canvas.getContext('2d'), z = k * zoom, odd = Math.round(x.thick * z) % 2 === 1 ? 0.5 : 0; // odd widths: move half a pixel so that the lines stay sharp
  g.translate(Math.round(px / 2) + odd, Math.round(px / 2) + odd); g.scale(z, z); g.lineJoin = 'round';
  const draw = (color, o) => { // o = how much bigger (the outline is a bigger copy underneath)
    g.fillStyle = g.strokeStyle = color; const t = x.thick / 2 + o, a = x.gap - o, l = x.len + 2 * o;
    if (x.len) { if (x.top) g.fillRect(-t, -a - l, 2 * t, l); g.fillRect(-t, a, 2 * t, l); g.fillRect(-a - l, -t, l, 2 * t); g.fillRect(a, -t, l, 2 * t); }
    if (x.ring) { g.lineWidth = x.ringT + 2 * o; g.beginPath(); g.arc(0, 0, x.ring, 0, Math.PI * 2); g.stroke(); }
    if (x.shape !== 'none') { shapePath(g, x.shape, x.shapeS); if (o) { g.lineWidth = 2 * o; g.stroke(); } g.fill(); }
    if (x.dot) { g.beginPath(); g.arc(0, 0, x.dot / 2 + o, 0, Math.PI * 2); g.fill(); }
  };
  if (x.out) draw(x.outColor, x.out);
  draw(x.color, 0);
}
