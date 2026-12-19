// HUD helpers: health bar, ammo, hit markers, damage direction, kill feed, protection indicator.
import { CONFIG } from './config.js';

const $ = id => document.getElementById(id);
const els = { fill: $('hpfill'), hpText: $('hptext'), vigLow: $('vigLow'), vigProt: $('vigProt'), prot: $('prot'),
  ammoMag: $('ammoMag'), ammoRes: $('ammoRes'), rbar: $('rbar'), rtext: $('rtext'),
  s1: $('s1'), s2: $('s2'), timer: $('timer'), limit: $('limit'), elim: $('elim'), slideFill: $('slideFill'), slideHint: $('slideHint'),
  hit: $('hit'), dmgs: $('dmgs'), feed: $('feed') };

// Health bar: width = HP%, color slides green -> yellow -> red (hue 120 -> 60 -> 0)
export function setHealth(hp, max = CONFIG.player.maxHp) {
  const f = Math.max(0, Math.min(1, hp / max));
  els.fill.style.width = (f * 100) + '%';
  els.fill.style.backgroundColor = `hsl(${Math.round(f * 120)}, 85%, 45%)`;
  els.hpText.textContent = Math.ceil(hp);
  els.vigLow.style.opacity = f < 0.35 ? String((0.35 - f) / 0.35 * 0.9) : '0';
}
export function setProtection(secLeft) { // secLeft <= 0 hides it
  const on = secLeft > 0;
  els.prot.style.display = on ? 'block' : 'none'; els.vigProt.style.opacity = on ? '1' : '0';
  if (on) els.prot.textContent = `SPAWN PROTECTION ${secLeft.toFixed(1)}s`;
}
export function setAmmo(mag, res, magSize = 30) {
  els.ammoMag.textContent = mag; els.ammoRes.textContent = '/ ' + res;
  els.ammoMag.classList.toggle('low', mag <= Math.ceil(magSize * 0.25));
}
export function setScore(red, blue, limit, timeLeftMs = -1) { // top-center scoreboard; timeLeftMs -1 = no time limit
  els.s1.textContent = red; els.s2.textContent = blue; els.limit.textContent = limit ? 'FIRST TO ' + limit : '';
  if (timeLeftMs < 0) els.timer.textContent = '';
  else { const t = Math.ceil(timeLeftMs / 1000); els.timer.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); els.timer.classList.toggle('low', t <= 30); }
}
export function setSlide(ready, cooldownFrac) { // ready: true = can slide now; cooldownFrac 0..1 = how much of the cooldown is done
  els.slideHint.classList.toggle('ready', ready);
  els.slideFill.style.width = (ready ? 100 : Math.round(cooldownFrac * 100)) + '%';
}
export function eliminated(name) { // center banner after a kill
  const e = els.elim; e.textContent = ''; const a = document.createElement('span'); a.textContent = 'ELIMINATED';
  const b = document.createElement('b'); b.textContent = name; e.append(a, b);
  e.classList.remove('show'); void e.offsetWidth; e.classList.add('show');
}
export function reloadBar(seconds) { // seconds=0 hides it
  if (!seconds) { els.rbar.parentElement.style.display = 'none'; els.rtext.style.display = 'none'; return; }
  els.rtext.style.display = 'block';
  const bar = els.rbar.parentElement; bar.style.display = 'block';
  els.rbar.style.transition = 'none'; els.rbar.style.width = '0%'; void els.rbar.offsetWidth;
  els.rbar.style.transition = `width ${seconds}s linear`; els.rbar.style.width = '100%';
}
export function hitmarker(head, kill) {
  const h = els.hit; h.setAttribute('class', ''); void h.getBoundingClientRect(); // restart the CSS animation (SVG: use setAttribute, not className)
  h.setAttribute('class', kill ? 'kill' : head ? 'head' : 'norm');
}
export function damageIndicator(angle) { // angle: 0 = attacker straight ahead, clockwise positive
  const d = document.createElement('div'); d.className = 'dmg'; d.style.transform = `rotate(${angle}rad)`;
  els.dmgs.appendChild(d); setTimeout(() => d.remove(), 1300);
}
export function feedLine(text, mine = false) {
  const d = document.createElement('div'); d.textContent = text; if (mine) d.className = 'mine';
  els.feed.appendChild(d); while (els.feed.children.length > 6) els.feed.firstChild.remove();
  setTimeout(() => d.remove(), 5000);
}
