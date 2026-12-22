// Player settings (saved in this browser's localStorage). Changes apply instantly.
import { XH_STYLES, drawCrosshair } from './crosshair.js';

const KEY = 'lanshots.settings.v1'; // new settings added later automatically get their default (see the merge below)
export const DEFAULTS = {
  sens: 1.0, invertY: false, fov: 75, volume: 0.6, recoil: 1.0, bob: true, showFps: true, toggleAds: false, adsSens: 0.7, aimAssist: 20,
  xh: { style: 0, size: 1, thickness: 3, gap: 6, color: '#ffffff', opacity: 1 },
};
const clone = o => JSON.parse(JSON.stringify(o));
export const settings = clone(DEFAULTS);
try { // merge saved values over the defaults (so new settings added later still get defaults)
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(DEFAULTS)) {
    if (k === 'xh') Object.assign(settings.xh, saved.xh || {});
    else if (k in saved && typeof saved[k] === typeof DEFAULTS[k]) settings[k] = saved[k];
  }
} catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };

const getPath = (o, path) => path.split('.').reduce((a, k) => a[k], o);
const setPath = (o, path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

// Wires every <input data-key="sens"> / <input data-key="xh.size"> in `root` to the settings object.
export function initSettingsUI(root, onChange) {
  const preview = root.querySelector('#xhPreview'), picker = root.querySelector('#xhPicker');
  const thumbs = [];
  XH_STYLES.forEach((name, i) => { // little clickable previews of every crosshair style
    const b = document.createElement('button'); b.className = 'xhBtn'; b.title = name;
    const c = document.createElement('canvas'); c.style.width = c.style.height = '72px'; b.appendChild(c);
    b.onclick = () => { settings.xh.style = i; changed(); };
    picker.appendChild(b); thumbs.push(c);
  });
  const redraw = () => {
    drawCrosshair(preview, settings.xh, true);
    thumbs.forEach((c, i) => { drawCrosshair(c, { ...settings.xh, style: i, size: 2.2, thickness: 3, gap: 6 }, true); c.parentElement.classList.toggle('sel', i === settings.xh.style); });
    root.querySelector('#xhName').textContent = XH_STYLES[settings.xh.style];
  };
  const sync = () => root.querySelectorAll('[data-key]').forEach(el => {
    const v = getPath(settings, el.dataset.key);
    if (el.type === 'checkbox') el.checked = v; else el.value = v;
    const out = root.querySelector(`[data-out="${el.dataset.key}"]`);
    if (out) out.textContent = el.type === 'range' ? Number(v).toFixed(el.step && el.step.includes('.') ? 2 : 0) : '';
  });
  const changed = () => { save(); sync(); redraw(); onChange(); };
  root.querySelectorAll('[data-key]').forEach(el => el.addEventListener('input', () => {
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
    setPath(settings, el.dataset.key, v); changed();
  }));
  root.querySelector('#resetSettings').onclick = () => {
    Object.assign(settings, clone(DEFAULTS)); changed();
  };
  changed();
}
