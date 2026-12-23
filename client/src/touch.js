// Touch controls for phones and tablets. Left half of the screen: a joystick that appears under your thumb. Right half: drag to look around.
// The buttons are on top of that; dragging from "Fire" or "Aim" also turns the view, so you can shoot and aim with one thumb.
// The game switches to touch by itself as soon as a finger touches the screen, and back when a mouse is used on a PC with a touchscreen.
import { settings } from './settings.js';

const phone = matchMedia('(pointer: coarse)').matches; // the main input is a finger
export const touch = { on: phone };
const LOOK = 2.4;                      // how many "mouse pixels" one finger pixel counts
const el = (cls, text) => { const e = document.createElement('div'); e.className = cls; if (text) e.textContent = text; return e; };
const layer = el(''), base = el('tbase'), knob = el('tknob'), fingers = new Map(); // finger id -> what it is doing
layer.id = 'touch'; base.append(knob); layer.append(base);
const buttons = {};
for (const [id, text] of [['fire', 'Fire'], ['aim', 'Aim'], ['jump', 'Jump'], ['slide', 'Slide'], ['reload', 'Reload'], ['swap', 'Pistol'], ['board', 'Score'], ['menu', 'Menu']]) {
  const b = buttons[id] = el('tb t-' + id, text); b.dataset.b = id; layer.append(b);
}
const label = (id, text) => { if (buttons[id].textContent !== text) buttons[id].textContent = text; };
let unit = 4, G = null; // unit = 1 % of the short side of the screen (px); G = the functions main.js gives us

export function initTouch(game) { // { player, fire(on), aim(), reload(), swap(), board(), menu(), changed() }
  G = game; document.getElementById('ui').after(layer); document.body.classList.toggle('touch', touch.on); sizeTouch();
  addEventListener('pointerdown', e => {
    const want = e.pointerType === 'touch' || (e.pointerType === 'mouse' && !phone ? false : touch.on); if (want === touch.on) return;
    touch.on = want; document.body.classList.toggle('touch', want); if (want && document.pointerLockElement) document.exitPointerLock(); if (!want) release(); G.changed();
  }, true);
  layer.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // no scrolling, zooming or text selection while playing
  layer.addEventListener('pointerdown', down); layer.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel']) layer.addEventListener(n, up);
}
export function sizeTouch() { unit = Math.min(innerWidth, innerHeight, 620) / 100 * settings.touchSize / 100; layer.style.setProperty('--u', unit + 'px'); }

function down(e) {
  e.preventDefault(); try { layer.setPointerCapture(e.pointerId); } catch {}
  const id = e.target.dataset && e.target.dataset.b, f = { do: id || (e.clientX < innerWidth * 0.45 ? 'move' : 'look'), x: e.clientX, y: e.clientY }, P = G.player;
  if (f.do === 'move' && [...fingers.values()].some(q => q.do === 'move')) f.do = 'look';
  fingers.set(e.pointerId, f); if (id) buttons[id].classList.add('on');
  if (f.do === 'move') { f.x0 = f.x; f.y0 = f.y; place(f); }
  else if (id === 'fire') G.fire(true);
  else if (id === 'jump') P.keys.Space = true;
  else if (id === 'slide') { // running: slide. Standing still: crouch, tap again to stand up
    if (P.keys.ShiftLeft) P.keys.ShiftLeft = false; else { P.keys.ShiftLeft = true; f.tap = !!P.stick; }
  } else if (id && id !== 'look') G[id]();
}
function move(e) {
  const f = fingers.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
  if (f.do === 'move') place(f);
  else if (f.do === 'look' || f.do === 'fire' || f.do === 'aim') G.player.look(dx * LOOK, dy * LOOK, settings.touchSens, settings.touchSens * 0.65);
}
function up(e) {
  const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (buttons[f.do]) buttons[f.do].classList.remove('on');
  if (f.do === 'move') { G.player.stick = null; base.classList.remove('on'); }
  else if (f.do === 'fire') G.fire(false);
  else if (f.do === 'jump') G.player.keys.Space = false;
  else if (f.do === 'slide' && f.tap) G.player.keys.ShiftLeft = false;
}
function place(f) { // joystick: the direction is free, the speed grows until the thumb is near the edge of the circle
  const R = 11 * unit; let x = f.x - f.x0, y = f.y - f.y0; const d = Math.hypot(x, y);
  if (d > R * 1.4) { f.x0 += x * (1 - R * 1.4 / d); f.y0 += y * (1 - R * 1.4 / d); x = f.x - f.x0; y = f.y - f.y0; } // the circle follows a thumb that moves too far
  const n = Math.hypot(x, y), k = n > R ? R / n : 1; base.classList.add('on'); base.style.left = f.x0 + 'px'; base.style.top = f.y0 + 'px'; knob.style.transform = `translate(${x * k}px,${y * k}px)`;
  G.player.stick = n > R * 0.18 ? { x: x / n, y: y / n, n: Math.min(1, n / (R * 0.75)) } : null;
}
function release() { // let go of everything (death, menu)
  if (!fingers.size && !G.player.stick && !G.player.keys.ShiftLeft) return;
  fingers.clear(); for (const b of Object.values(buttons)) b.classList.remove('on'); base.classList.remove('on'); G.player.stick = null; G.player.keys = {}; G.fire(false);
}
export function showTouch(on) { on = on && touch.on; if (!on && G && touch.on) release(); layer.classList.toggle('show', on); }
export function updateTouch(aiming, other) { // every frame while playing. other = name of the gun you would change to, '' = cannot change
  const P = G.player; label('slide', P.stick ? 'Slide' : P.crouching ? 'Stand' : 'Crouch'); label('swap', other); buttons.swap.style.display = other ? '' : 'none';
  buttons.slide.classList.toggle('dim', !!P.stick && !P.slideReady); buttons.aim.classList.toggle('on', aiming);
}
export function fullScreen() { // hides the address bar. iPhones do not offer this to web pages; the game works there too
  if (!phone || document.fullscreenElement) return; const r = document.documentElement;
  try { const p = r.requestFullscreen && r.requestFullscreen({ navigationUI: 'hide' }); if (p) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); } catch {}
}
