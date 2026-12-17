// Crosshair drawing (2D canvas). Style 0 is the default; the others come from your second reference image.
export const XH_STYLES = ['Gap + square', 'Cross + dot', 'Ring cross', 'Outline cross', 'Dot'];
export const XH_CANVAS = 200; // logical canvas size (half = 100 px from the center)

export function drawCrosshair(canvas, xh, preview = false) {
  const W = XH_CANVAS;
  if (canvas.width !== W) { canvas.width = W; canvas.height = W; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, W, W);
  if (preview) { g.fillStyle = '#3a4a3a'; g.fillRect(0, 0, W, W); }
  g.save();
  g.translate(W / 2, W / 2);
  const s = xh.size, t = Math.max(1, xh.thickness * s), gap = xh.gap * s, L = 14 * s;
  g.globalAlpha = xh.opacity; g.fillStyle = g.strokeStyle = xh.color;
  g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 2; // thin dark halo so it stays visible on any background
  const bars = (from, to, cap) => { // four bars (up, down, left, right) between radius `from` and `to`
    g.lineWidth = t; g.lineCap = cap;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      g.beginPath(); g.moveTo(dx * from, dy * from); g.lineTo(dx * to, dy * to); g.stroke();
    }
  };
  const R = (4 + xh.gap * 0.5) * s; // ring radius for styles 2 and 3
  switch (xh.style) {
    case 0: { // gapped cross with a small square in the middle
      bars(gap + t / 2, gap + t / 2 + L, 'round');
      const q = t * 1.8; g.fillRect(-q / 2, -q / 2, q, q); break;
    }
    case 1: { // solid cross with a filled dot
      bars(0, L + 6 * s, 'butt');
      g.beginPath(); g.arc(0, 0, t * 1.4, 0, Math.PI * 2); g.fill(); break;
    }
    case 2: { // bars attached to a ring (hollow middle)
      g.lineWidth = t * 1.1; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
      bars(R + t * 0.5, R + L, 'butt'); break;
    }
    case 3: { // outlined bars + outlined circle
      g.lineWidth = Math.max(1, t * 0.35);
      g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
      g.strokeRect(-t / 2, -(R + L), t, L - 0); g.strokeRect(-t / 2, R, t, L);
      g.strokeRect(-(R + L), -t / 2, L, t); g.strokeRect(R, -t / 2, L, t); break;
    }
    default: { // 4: dot only
      g.beginPath(); g.arc(0, 0, t * 1.1 + 1, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
}
