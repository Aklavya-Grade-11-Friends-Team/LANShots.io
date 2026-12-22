import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { connect } from './net.js';
import { Remotes } from './remote.js';
import { CONFIG, WEAPON_IDS, weaponOf } from './config.js';
import { settings, initSettingsUI } from './settings.js';
import { drawCrosshair } from './crosshair.js';
import { initAudio, setVolume, sfx, reloadSounds } from './audio.js';
import { ViewModel } from './viewmodel.js';
import * as hud from './hud.js';

const SL = CONFIG.player.slide;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.autoClear = false; // we clear by hand: world first, then the gun on top
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 200);
const { colliders } = buildWorld(scene);
const player = new Player(camera, colliders);
const remotes = new Remotes(scene);
const vm = new ViewModel(innerWidth / innerHeight);
player.spawn({ x: 0, z: -20 }); // server assigns the real spawn

const $ = id => document.getElementById(id);
const overlay = $('overlay'), status = $('status'), nameBox = $('name'), kd = $('kd'), deadBox = $('dead'), board = $('board'), cross = $('cross'), fpsEl = $('fps'), slideHint = $('slideHint');
try { nameBox.value = localStorage.getItem('name') || ''; } catch {}

let curW = weaponOf(CONFIG.defaultWeapon); // the gun I am holding right now (set on every spawn)
let myPick = CONFIG.defaultWeapon;          // the gun I chose for my next spawn
try { const g = localStorage.getItem('lanshots.gun'); if (WEAPON_IDS.includes(g)) myPick = g; } catch {}
let net = null, myId = null, myName = '', sendTimer = 0, alive = false, firing = false, lastUI = 0;
let S = { ph: 'lobby', players: [], me: null, sc: [0, 0], win: 0, lim: 20, tl: -1, er: 0, opt: { time: CONFIG.match.defaultTime, score: CONFIG.match.defaultScore } };
const W = { mag: 0, res: 0, st: 'idle' };   // my weapon info, sent by the server (ammoUpdate / weaponState)
let needDraw = false, protUntil = 0, deadUntil = 0, lastFireSend = 0;
let adsHeld = false, adsToggle = false, wasAds = false, wasSliding = false, fovKick = 0, hintShown = false;
let settingsOpen = false, stepAcc = 0, frames = 0, fpsT = 0;
const round = (v, n = 100) => Math.round(v * n) / n;
const ease = x => x * x * (3 - 2 * x);
const dir = new THREE.Vector3(), tmpV = new THREE.Vector3();
const locked = () => !!document.pointerLockElement;

// ---------- settings ----------
function applySettings() {
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  setVolume(settings.volume);
  drawCrosshair(cross, settings.xh);
  fpsEl.style.display = settings.showFps ? 'block' : 'none';
}
initSettingsUI($('s-settings'), applySettings);
document.querySelectorAll('.openSettings').forEach(b => b.onclick = () => { settingsOpen = true; refreshUI(); });
$('closeSettings').onclick = () => { settingsOpen = false; refreshUI(); };

// ---------- menus ----------
function teamTable(t, stats) { // one team: header (name + score) and one aligned row per player (name | K | D)
  const col = document.createElement('div'); col.className = 'team t' + t + (stats ? '' : ' nostats');
  const row = (cls, name, k, d) => {
    const r = document.createElement('div'); r.className = 'trow ' + cls;
    const n = document.createElement('span'); n.className = 'tn'; n.textContent = name; r.appendChild(n);
    if (stats) for (const v of [k, d]) { const c = document.createElement('span'); c.className = 'tv'; c.textContent = v; r.appendChild(c); }
    return r;
  };
  col.appendChild(row('thead', `${t === 1 ? 'RED' : 'BLUE'}  ${S.sc[t - 1]}`, 'K', 'D'));
  for (const p of S.players.filter(p => p.team === t).sort((x, y) => y.k - x.k || x.d - y.d)) {
    const r = row('tbody' + (p.id === myId ? ' me' : ''), p.name, p.k, p.d); col.appendChild(r);
  }
  return col;
}
function rosters(el, stats = true) { // both team tables, side by side
  el.textContent = '';
  const wrap = document.createElement('div'); wrap.className = 'teams';
  wrap.append(teamTable(1, stats), teamTable(2, stats)); el.appendChild(wrap);
  const w = S.players.filter(p => !p.team).map(p => p.name);
  if (w.length) { const d = document.createElement('p'); d.className = 'hint'; d.textContent = 'No team yet: ' + w.join(', '); el.appendChild(d); }
}
function pickGun(id) { // choose the gun for my next spawn (lobby buttons, or keys 1-3 on the death screen)
  if (!WEAPON_IDS.includes(id)) return;
  myPick = id; try { localStorage.setItem('lanshots.gun', id); } catch {}
  if (net) net.send({ t: 'loadout', w: id });
  renderPickers();
}
function renderPickers() {
  for (const el of document.querySelectorAll('.gunPick')) {
    el.textContent = '';
    const lobbyPicker = el.closest('#s-lobby') !== null;
    const ids = lobbyPicker ? WEAPON_IDS : WEAPON_IDS.slice(0, 3);
    ids.forEach((id, i) => {
      const w = weaponOf(id), b = document.createElement('button'); b.className = 'gunBtn' + (id === myPick ? ' sel' : '');
      const n = document.createElement('b'); n.textContent = `${i + 1}  ${w.name}`; const d = document.createElement('small'); d.textContent = w.desc;
      b.append(n, d); b.onclick = () => pickGun(id); el.appendChild(b);
    });
  }
}
function setGun(id) { curW = weaponOf(id); player.ad = curW.ads; vm.setWeapon(curW.id); } // switch what I am holding (called at spawn)
function section(id) { for (const s of overlay.children) s.style.display = s.id === id ? 'block' : 'none'; }
function refreshUI() {
  if (locked() && S.ph !== 'playing') document.exitPointerLock();
  const playing = locked() && S.ph === 'playing';
  overlay.style.display = playing && !settingsOpen ? 'none' : 'flex';
  cross.style.display = playing && alive && player.adsAmt < 0.2 ? 'block' : 'none';
  if (settingsOpen) return section('s-settings');
  if (!net) return section('s-name');
  if (S.ph === 'ended') {
    const myT = S.me && S.me.team, h = $('winText');
    if (!S.win) { h.textContent = 'DRAW'; h.className = 'draw'; }
    else if (myT) { h.textContent = S.win === myT ? 'VICTORY' : 'DEFEAT'; h.className = S.win === myT ? 'win' : 'lose'; }
    else { h.textContent = (S.win === 1 ? 'RED' : 'BLUE') + ' TEAM WINS'; h.className = 'win'; }
    rosters($('endRosters')); $('endCount').textContent = `Back to the lobby in ${Math.ceil(S.er / 1000)} s`; return section('s-end');
  }
  if (S.ph === 'lobby' || !S.me || !S.me.team) {
    rosters($('rosters'), false); renderPickers();
    for (const [id, v] of [['optTime', S.opt.time], ['optScore', S.opt.score]]) if (document.activeElement !== $(id)) $(id).value = v;
    for (const id of ['optTime', 'optScore']) $(id).disabled = S.ph !== 'lobby';
    const n = [1, 2].map(t => S.players.filter(p => p.team === t).length);
    $('start').disabled = S.ph !== 'lobby' || !n[0] || !n[1];
    $('lobbyMsg').textContent = S.ph === 'playing' ? 'Match in progress: pick a team to jump in' : (n[0] && n[1] ? '' : 'Need at least 1 player on each team');
    return section('s-lobby');
  }
  section('s-resume');
}

// ---------- effects ----------
function spatial(x, y, z) { // volume by distance + left/right pan relative to where we look
  const dx = x - camera.position.x, dz = z - camera.position.z, dist = Math.hypot(dx, y - camera.position.y, dz);
  return { gain: Math.max(0.05, 1 / (1 + dist * 0.07)), pan: dist > 0.1 ? 0.9 * (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / dist : 0 };
}
function tracer(m) { // one line per pellet (the shotgun sends several end points)
  const o = m.id === myId ? vm.muzzleWorld(camera, tmpV).clone() : new THREE.Vector3(m.o[0], m.o[1] - 0.3, m.o[2]);
  for (const e of (m.ends || [m.end])) {
    const g = new THREE.BufferGeometry().setFromPoints([o, new THREE.Vector3(e[0], e[1], e[2])]);
    const mt = new THREE.LineBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0.8 });
    const line = new THREE.LineSegments(g, mt); scene.add(line);
    setTimeout(() => { scene.remove(line); g.dispose(); mt.dispose(); }, 70);
  }
}

// ---------- network messages ----------
const onMsg = m => {
  if (m.t === 'welcome') { myId = m.id; net && net.send({ t: 'loadout', w: myPick }); }
  else if (m.t === 'snap') {
    const me = m.players.find(p => p.id === myId) || null;
    S = { ph: m.ph, players: m.players, me, sc: m.sc, win: m.win, lim: m.lim, tl: m.tl, er: m.er, opt: m.opt };
    remotes.apply(m.players, myId, me && me.team);
    alive = !!me && me.alive && m.ph === 'playing';
    if (me) {
      hud.setHealth(me.hp);
      kd.textContent = `Kills ${me.k}  ·  Deaths ${me.d}`;
      hud.setProtection(alive && me.sp ? Math.max(0.1, (protUntil - performance.now()) / 1000) : 0);
    }
    if (m.ph === 'playing') hud.setScore(m.sc[0], m.sc[1], m.lim, m.tl);
    $('score').style.display = m.ph === 'playing' ? 'flex' : 'none';
    deadBox.style.display = m.ph === 'playing' && me && me.team && !me.alive ? 'flex' : 'none';
    if (performance.now() - lastUI > 250) { lastUI = performance.now(); refreshUI(); }
  }
  else if (m.t === 'respawn') { setGun(m.w); player.spawn(m); needDraw = true; adsHeld = adsToggle = false; protUntil = performance.now() + m.prot * 1000; hud.reloadBar(0); sfx('spawn'); }
  else if (m.t === 'ammoUpdate') { W.mag = m.mag; W.res = m.res; hud.setAmmo(m.mag, m.res, curW.mag); }
  else if (m.t === 'weaponState') {
    if (m.id === myId) {
      W.st = m.st;
      if (m.st === 'reloading') { adsToggle = false; vm.startReload(m.dur); hud.reloadBar(m.dur); reloadSounds(m.dur); }
      else { vm.stopReload(); hud.reloadBar(0); if (m.st === 'idle' && needDraw) { vm.draw(); needDraw = false; } }
    } else {
      remotes.weaponState(m);
      const r = remotes.map.get(m.id);
      if (r && m.st === 'reloading') reloadSounds(m.dur, spatial(r.root.position.x, 1.2, r.root.position.z));
    }
  }
  else if (m.t === 'shotFired') {
    tracer(m);
    if (m.id === myId) { vm.fire(); const R = curW.recoil; player.kick(R.pitch, R.yaw); sfx('shot'); }
    else { remotes.flash(m.id); sfx('shot', spatial(m.o[0], m.o[1], m.o[2])); }
  }
  else if (m.t === 'hit') {
    if (m.k === 'dealt') { hud.hitmarker(m.head, m.kill); sfx(m.kill ? 'kill' : m.head ? 'headshot' : 'hit'); if (m.kill && m.victim) hud.eliminated(m.victim); }
    else { // damage direction: angle of the attacker relative to where I look (0 = ahead, clockwise)
      const dx = m.ox - player.pos.x, dz = m.oz - player.pos.z, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
      hud.damageIndicator(Math.atan2(dx * c - dz * s, -dx * s - dz * c)); sfx('hurt');
    }
  }
  else if (m.t === 'kill') hud.feedLine(`${m.killer}${m.head ? ' ☠' : ''} ▸ ${m.victim}`, m.killer === myName);
  else if (m.t === 'died') {
    player.die(); sfx('death'); firing = false; adsHeld = adsToggle = false;
    $('deadMsg').textContent = `Eliminated by ${m.by}`; renderPickers(); deadUntil = performance.now() + m.respawnMs;
  }
  else if (m.t === 'full' || m.t === 'closed') {
    status.textContent = m.t === 'full' ? 'Server full (10 players max)' : 'Disconnected from server';
    net = null; remotes.apply([], null, 0); alive = false; refreshUI();
  }
};

// ---------- lobby options ----------
for (const [id, list, fmt] of [['optTime', CONFIG.match.timeMinutes, v => v ? v + ' min' : 'No limit'], ['optScore', CONFIG.match.scoreLimits, v => v + ' kills']]) {
  for (const v of list) { const o = document.createElement('option'); o.value = v; o.textContent = fmt(v); $(id).appendChild(o); }
}
const sendOpts = () => net && net.send({ t: 'opts', time: Number($('optTime').value), score: Number($('optScore').value) });
$('optTime').onchange = $('optScore').onchange = sendOpts;
renderPickers();

// ---------- input ----------
$('connect').onclick = () => {
  initAudio();
  const name = nameBox.value.trim().slice(0, 16) || 'Player';
  try { localStorage.setItem('name', name); } catch {}
  status.textContent = ''; myName = name;
  if (!net) net = connect(name, onMsg);
  refreshUI();
};
$('joinRed').onclick = () => net && net.send({ t: 'team', team: 1 });
$('joinBlue').onclick = () => net && net.send({ t: 'team', team: 2 });
$('start').onclick = () => net && net.send({ t: 'start' });
$('playBtn').onclick = () => { initAudio(); renderer.domElement.requestPointerLock(); };
document.addEventListener('pointerlockchange', () => { if (!locked()) { firing = false; adsHeld = adsToggle = false; } refreshUI(); });
addEventListener('pointerdown', () => initAudio());
addEventListener('contextmenu', e => e.preventDefault()); // right mouse = aim, not a browser menu
addEventListener('mousedown', e => {
  if (!locked()) return;
  if (e.button === 0) firing = true;
  else if (e.button === 2) { if (settings.toggleAds) adsToggle = !adsToggle; else adsHeld = true; }
});
addEventListener('mouseup', e => {
  if (e.button === 0) firing = false;
  else if (e.button === 2 && !settings.toggleAds) adsHeld = false;
});
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Backquote') { e.preventDefault(); settings.showFps = !settings.showFps; applySettings(); return; }
  if (e.code === 'Tab' && S.ph === 'playing') { e.preventDefault(); rosters(board); board.style.display = 'block'; }
  if ((e.code === 'Space' || e.code === 'ShiftLeft') && locked()) e.preventDefault();
  if (!net || e.repeat) return;
  if (/^Digit[1-9]$/.test(e.code) && deadBox.style.display === 'flex') pickGun(WEAPON_IDS[Number(e.code.slice(5)) - 1]); // death screen: number keys choose the next gun
  if (e.code === 'Space' && deadBox.style.display === 'flex') net.send({ t: 'respawn' });
  if (e.code === 'KeyR' && locked() && alive) net.send({ t: 'reload' });
});
addEventListener('keyup', e => { if (e.code === 'Tab') board.style.display = 'none'; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vm.resize(innerWidth / innerHeight);
});

function tryFire(t) { // the server decides everything (ammo, cooldown, reload); we just ask every frame while the trigger is held
  if (!firing || !net || !locked() || !alive || t - lastFireSend < 12) return;
  if (W.mag === 0) {
    if (W.st !== 'reloading' && t - lastFireSend > 250) { net.send({ t: 'reload' }); sfx('dry'); lastFireSend = t; }
    return;
  }
  lastFireSend = t; player.aim(dir);
  net.send({ t: 'fire', ads: player.adsAmt > 0.5 ? 1 : 0, assist: settings.aimAssist, ox: round(player.pos.x), oy: round(player.pos.y + player.eye), oz: round(player.pos.z),
    dx: round(dir.x, 1000), dy: round(dir.y, 1000), dz: round(dir.z, 1000) });
}

// ---------- main loop ----------
refreshUI();
let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  const wasG = player.onGround;
  player.adsWant = alive && locked() && W.st !== 'reloading' && (settings.toggleAds ? adsToggle : adsHeld);
  if (locked() && alive) player.update(dt);
  if (locked() && alive) { // footsteps + landing thud + slide whoosh
    if (player.sliding && !wasSliding) sfx('slide');
    if (player.onGround && !player.sliding) { stepAcc += player.speed * dt; if (stepAcc > 2.2) { stepAcc = 0; sfx('step', { gain: 0.6 }); } }
    if (!wasG && player.onGround) sfx('land', { gain: 0.8 });
  }
  wasSliding = player.sliding;
  player.applyCamera(dt);
  // camera FOV: zoom while aiming, small widening kick while sliding
  fovKick += ((player.sliding ? 6 : 0) - fovKick) * Math.min(1, dt * 8);
  const fov = settings.fov * (1 + (curW.ads.fovMult - 1) * ease(player.adsAmt)) + fovKick;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const isAds = player.adsAmt > 0.5; if (isAds !== wasAds) { wasAds = isAds; if (alive) sfx('ads', { gain: 0.6 }); }
  cross.style.display = locked() && alive && S.ph === 'playing' && player.adsAmt < 0.2 ? 'block' : 'none'; // the sight's red dot replaces the crosshair when aiming
  remotes.update(dt);
  if (net) tryFire(t);
  sendTimer += dt;
  if (net && sendTimer > 0.05) { // report our position 20x per second
    sendTimer = 0;
    net.send({ t: 'state', x: round(player.pos.x), y: round(player.pos.y), z: round(player.pos.z), yaw: round(player.yaw, 1000), pitch: round(player.pitch, 1000),
      g: player.onGround ? 1 : 0, sl: player.sliding ? 1 : 0, cr: player.crouching ? 1 : 0, ads: player.adsAmt > 0.5 ? 1 : 0 });
  }
  if (deadBox.style.display === 'flex') $('deadTimer').textContent = 'Respawning in ' + Math.max(0, (deadUntil - t) / 1000).toFixed(1) + ' s';
  if (S.me && alive && S.me.sp) hud.setProtection(Math.max(0.1, (protUntil - t) / 1000));
  vm.visible = alive && S.ph === 'playing';
  if (vm.visible !== hintShown) { hintShown = vm.visible; slideHint.style.display = hintShown ? 'block' : 'none'; }
  if (vm.visible) {
    hud.setSlide(player.slideReady, 1 - player.slideCd / SL.cooldown);
    vm.update(dt, { moving: player.moving, speed: player.speed, grounded: player.onGround, sliding: player.sliding, ads: player.adsAmt });
  }
  renderer.clear();
  renderer.render(scene, camera);
  if (vm.visible) { renderer.clearDepth(); renderer.render(vm.scene, vm.camera); }
  frames++; fpsT += dt; if (fpsT >= 0.5) { fpsEl.textContent = Math.round(frames / fpsT) + ' FPS'; frames = 0; fpsT = 0; }
  requestAnimationFrame(loop);
})(last);
