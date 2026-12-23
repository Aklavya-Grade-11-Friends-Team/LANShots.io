// Player settings (saved in this browser's localStorage) and the Settings screen. Changes apply instantly.
import { drawCrosshair, cleanCrosshair, toCode, fromCode, XH_DEFAULT, XH_LIMITS, XH_SHAPES, XH_PRESETS } from './crosshair.js';

const KEY = 'lanshots.settings.v2'; // new settings added later automatically get their default (see the merge below)
export const DEFAULTS = {
  sens: 1.0, adsSens: 0.7, toggleAds: false, fov: 75, volume: 60, invertY: false, aimAssist: 20, bob: true, showFps: false, shadows: 'auto', dmgNumbers: true, announcer: true, touchSens: 1, touchAssist: 50, touchSize: 100,
  xh: XH_DEFAULT,
};
export const settings = JSON.parse(JSON.stringify(DEFAULTS));
try { // merge saved values over the defaults
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(DEFAULTS)) {
    if (k === 'xh') settings.xh = cleanCrosshair(saved.xh);
    else if (k in saved && typeof saved[k] === typeof DEFAULTS[k]) settings[k] = saved[k];
  }
} catch {}
const getPath = (o, path) => path.split('.').reduce((a, k) => a[k], o);
const setPath = (o, path, v) => { const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

// ---------- what is on each tab ----------
const range = (label, key, min, max, step, digits = 0) => ({ label, key, type: 'range', min, max, step, digits });
const choice = (label, key, options, cls = '') => ({ label, key, type: 'choice', options, cls }); // options: [[value, text], ...]
const COLORS = ['#ffd21f', '#ff3b4e', '#2f6bff', '#ffffff', '#39ff88', '#22e5ff', '#ff5fd2'];
const xr = (label, key, step = 1, digits = 0) => range(label, 'xh.' + key, ...XH_LIMITS[key], step, digits);
const XH_ROWS = [ // the crosshair page, two columns (left, right, left, right ...). A length or size of 0 switches that part off
  xr('Line length', 'len'), xr('Centre dot', 'dot'), xr('Line thickness', 'thick'), xr('Ring size', 'ring', 0.5, 1), xr('Centre gap', 'gap'), xr('Ring thickness', 'ringT'),
  choice('Top line', 'xh.top', [[true, 'On'], [false, 'Off']]), xr('Outline', 'out', 0.5, 1), xr('Shape size', 'shapeS'), choice('Outline colour', 'xh.outColor', [['#000000', 'Black'], ['#ffffff', 'White']]),
  xr('Opacity', 'opacity'), { label: 'Colour', key: 'xh.color', type: 'color' }];
const TABS = {
  gameplay: [range('Mouse sensitivity', 'sens', 0.1, 6, 0.1, 1), range('Aim-down-sights sensitivity', 'adsSens', 0.1, 6, 0.1, 1), choice('Aim mode', 'toggleAds', [[false, 'Hold'], [true, 'Toggle']]),
    range('Field of view', 'fov', 60, 110, 1), range('Volume', 'volume', 0, 100, 1)],
  crosshair: XH_ROWS,
  video: [choice('Weapon bobbing', 'bob', [[true, 'On'], [false, 'Off']]), choice('Shadows', 'shadows', [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]), choice('Damage numbers', 'dmgNumbers', [[true, 'On'], [false, 'Off']]), choice('FPS counter', 'showFps', [[true, 'On'], [false, 'Off']])],
  audio: [range('Volume', 'volume', 0, 100, 1), choice('Announcer voice', 'announcer', [[true, 'On'], [false, 'Off']])],
  controls: [range('Aim assist %', 'aimAssist', 0, 100, 1), choice('Invert mouse up / down', 'invertY', [[false, 'Off'], [true, 'On']]),
    ...[['Move', 'W A S D'], ['Jump / spawn', 'Space'], ['Slide (running), crouch (standing still)', 'Shift'], ['Shoot / aim', 'Left / right mouse'], ['Reload', 'R'], ['Main gun / pistol', 'Q or wheel'], ['Scoreboard', 'Tab'], ['FPS counter', '`']].map(([label, text]) => ({ label, type: 'key', text }))],
};

const TOUCH_TABS = { // these pages look different on phones and tablets (touch.js)
  gameplay: [range('Look sensitivity', 'touchSens', 0.2, 4, 0.1, 1), range('Aim assist %', 'touchAssist', 0, 100, 1), range('Button size %', 'touchSize', 70, 140, 5), range('Field of view', 'fov', 60, 110, 1), range('Volume', 'volume', 0, 100, 1)],
  controls: [choice('Invert look up / down', 'invertY', [[false, 'Off'], [true, 'On']]),
    ...[['Move', 'Left thumb'], ['Look around', 'Right thumb'], ['Shoot and turn', 'Hold Fire and drag'], ['Slide', 'Slide while running'], ['Crouch', 'Same button, standing']].map(([label, text]) => ({ label, type: 'key', text }))],
};
const rowsOf = name => (document.body.classList.contains('touch') && TOUCH_TABS[name]) || TABS[name];

let changed = () => {}, tab = 'gameplay';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export function setSetting(key, value) { setPath(settings, key, value); try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} changed(); }
export function click(e, fn) { e.tabIndex = 0; e.setAttribute('role', 'button'); e.onclick = fn; e.onkeydown = k => { if (k.code === 'Enter' || k.code === 'Space') { k.preventDefault(); fn(); } }; return e; }

// Presets, preview and share code of the crosshair page. Returns the function that redraws them after a change.
function crosshairTop(panel) {
  const top = el('div', 'xtop'), box = el('div', 'xprev'), big = el('canvas'), grid = el('div', 'xpre'), tiles = []; box.append(big); top.append(box, grid); panel.append(top);
  for (const [name, code] of XH_PRESETS) {
    const xh = fromCode(code), t = el('div', 'xt'), c = el('canvas'); drawCrosshair(c, xh, 60, 0.9); t.append(c, el('span', '', name)); t.setAttribute('aria-label', name);
    click(t, () => { setSetting('xh', { ...xh }); render(); }); tiles.push([t, toCode(xh)]); grid.append(t);
  }
  return () => { drawCrosshair(big, settings.xh, 200, 1.5); const now = toCode(settings.xh); for (const [t, code] of tiles) t.classList.toggle('on', code === now); };
}
function shareRow(panel) { // copy your crosshair as text, or paste one from a friend
  const row = el('div', 'row mini wide'), ctl = el('div', 'ctl'), inp = el('input'), copy = el('button', 'btn', 'Copy'), use = el('button', 'btn bl', 'Use code'); row.append(el('span', '', 'Share code'), ctl); ctl.append(inp, copy, use); panel.append(row);
  inp.id = 'xhCode'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Crosshair code');
  const flash = (b, text) => { const old = b.dataset.t ??= b.textContent; b.textContent = text; setTimeout(() => { b.textContent = old; }, 1300); };
  copy.onclick = () => { inp.value = toCode(settings.xh); inp.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} flash(copy, ok ? 'Copied' : 'Ctrl+C'); }; // navigator.clipboard does not exist on http pages
  use.onclick = () => { const xh = fromCode(inp.value); if (!xh) return flash(use, 'Wrong code'); setSetting('xh', xh); render(); };
  inp.onkeydown = e => { if (e.code === 'Enter') use.onclick(); };
  return () => { inp.value = toCode(settings.xh); };
}
function render() {
  const main = document.getElementById('panel'), xhPage = tab === 'crosshair'; main.textContent = ''; main.classList.toggle('xh', xhPage);
  let panel = main, redraw = () => {}, code = () => {};
  if (xhPage) { redraw = crosshairTop(main); panel = el('div', 'xcols'); main.append(panel); }
  for (const it of rowsOf(tab)) {
    const row = el('div', 'row' + (xhPage ? ' mini' : rowsOf(tab).length > 6 ? ' small' : '')), ctl = el('div', 'ctl'); row.append(el('span', '', it.label), ctl); panel.append(row);
    if (it.type === 'range') {
      const trk = el('div', 'trk'), fill = el('u'), num = el('b', 'num'), inp = el('input'); trk.append(fill); ctl.append(trk, num, inp);
      Object.assign(inp, { type: 'range', min: it.min, max: it.max, step: it.step, value: getPath(settings, it.key) }); inp.setAttribute('aria-label', it.label);
      const show = () => { const v = Number(inp.value); fill.style.width = (v - it.min) / (it.max - it.min) * 100 + '%'; num.textContent = xhPage && !v && it.key !== 'xh.gap' ? 'Off' : v.toFixed(it.digits); };
      inp.oninput = () => { show(); setSetting(it.key, Number(inp.value)); redraw(); code(); }; show();
    } else if (it.type === 'choice') {
      const seg = el('div', 'seg ' + it.cls); ctl.append(seg);
      for (const [v, text] of it.options) { const b = el('i', getPath(settings, it.key) === v ? 'on' : '', text); click(b, () => { setSetting(it.key, v); render(); }); seg.append(b); }
    } else if (it.type === 'color') {
      ctl.classList.add('sw'); ctl.style.justifyContent = 'flex-end';
      for (const c of COLORS) { const b = el('i', settings.xh.color === c ? 'on' : ''); b.style.background = c; b.setAttribute('aria-label', c); click(b, () => { setSetting(it.key, c); render(); }); ctl.append(b); }
      const own = el('input'); own.type = 'color'; own.value = settings.xh.color; own.title = 'Any colour'; own.setAttribute('aria-label', 'Any colour'); ctl.append(own);
      own.oninput = () => { setSetting(it.key, own.value); redraw(); code(); }; own.onchange = render;
    } else { ctl.style.justifyContent = 'flex-end'; ctl.append(el('span', 'key', it.text)); }
  }
  if (xhPage) {
    const row = el('div', 'row mini wide'), ctl = el('div', 'ctl'), seg = el('div', 'seg'); row.append(el('span', '', 'Shape'), ctl); ctl.append(seg); main.append(row);
    for (const s of XH_SHAPES) { const b = el('i', settings.xh.shape === s ? 'on' : '', s); click(b, () => { setSetting('xh.shape', s); render(); }); seg.append(b); }
    code = shareRow(main); redraw(); code(); return;
  }
  const foot = el('div', 'mute', 'Changes save as you go.'); foot.style.marginTop = 'auto'; panel.append(foot);
}
export function openTab(name) { tab = name; document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.dataset.tab === name)); render(); }
export function initSettingsUI(onChange) {
  changed = onChange;
  document.querySelectorAll('.tab').forEach(t => click(t, () => openTab(t.dataset.tab)));
  render(); onChange();
}
export const refreshSettingsUI = render;
