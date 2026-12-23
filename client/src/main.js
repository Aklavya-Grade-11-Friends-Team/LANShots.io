// Entry point: loads the models, connects the parts (network, player, other players, HUD, menus) and runs the frame loop.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { MAP_FILE } from './map.js';
import { Player } from './player.js';
import { connect } from './net.js';
import { Remotes } from './remote.js';
import { CONFIG, WEAPON_IDS, SECONDARY, weaponOf } from './config.js';
import { settings, initSettingsUI, setSetting, refreshSettingsUI, openTab, click } from './settings.js';
import { drawCrosshair } from './crosshair.js';
import { initAudio, setVolume, sfx, reloadSounds, stopReloadSounds, reloadDone, say } from './audio.js';
import { ViewModel } from './viewmodel.js';
import { loadGuns, gunIcons } from './guns.js';
import { Fx } from './fx.js';
import { aimAssist } from './aimassist.js';
import * as hud from './hud.js';
import { touch, initTouch, sizeTouch, showTouch, updateTouch, fullScreen } from './touch.js';
import { portrait, showPreview, skinName } from './skins.js';

const $ = id => document.getElementById(id);
const SL = CONFIG.player.slide;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.autoClear = false; // we clear by hand: world first, then the gun on top
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 400);

let world;
try { [world] = await Promise.all([buildWorld(scene), loadGuns(), document.fonts.load("800 38px 'Barlow Condensed'")]); }
catch (e) { $('loading').textContent = 'Could not load the game files'; throw e; }
$('loading').remove();
let map = world.map, maps = [], mapFile = MAP_FILE, mapBusy = false; // maps = all arenas of the server, mapFile = the one I have loaded
const player = new Player(camera, map), remotes = new Remotes(scene, map), fx = new Fx(scene, map), icons = gunIcons();
remotes.onStep = (r, quiet) => { const p = r.root.position, at = spatial(p.x, p.y, p.z); if (at.dist < 30) sfx('step', { ...at, gain: at.gain * (quiet ? 0.12 : r.team && r.team === myTeam() ? 0.5 : 1.5) }); }; // enemies are louder than friends, crouching is almost silent
remotes.onFall = r => { const p = r.root.position; sfx('fall', spatial(p.x, p.y, p.z)); fx.dust(p); };
const vm = new ViewModel(innerWidth / innerHeight);

// ---------- state ----------
let curW = weaponOf(CONFIG.defaultWeapon); // the gun I am holding right now (set on every spawn)
let myPick = CONFIG.defaultWeapon;          // the gun I chose for my next spawn
try { const g = localStorage.getItem('lanshots.gun'); if (WEAPON_IDS.includes(g)) myPick = g; $('name').value = localStorage.getItem('name') || ''; } catch {}
let net = null, myId = null, sendTimer = 0, alive = false, firing = false, lastUI = 0;
let S = { ph: 'lobby', players: [], me: null, sc: [0, 0], win: 0, tl: -1, er: 0, opt: { time: CONFIG.match.defaultTime, score: CONFIG.match.defaultScore } };
const W = { mag: 0, res: 0, st: 'idle' };   // my weapon info, sent by the server (ammoUpdate / weaponState)
let needDraw = false, protUntil = 0, deadUntil = 0, deadBy = '', lastFireSend = 0;
let adsHeld = false, adsToggle = false, wasAds = false, wasSliding = false, fovKick = 0;
let settingsOpen = false, boardOpen = false, stepAcc = 0, frames = 0, fpsT = performance.now();
let skins = [], mySkin = '', skinsOpen = false, link = '';  // all characters of the server / the one I like / skin screen open / online address ('' = LAN only)
try { mySkin = localStorage.getItem('lanshots.skin') || ''; } catch {}
let rtt = 0, pingT = 0, late = 0, viewDelay = CONFIG.lag.viewDelay * 1000; // connection: round trip (ms), how unevenly snapshots arrive (ms), how far in the past others are shown (ms)
const mine = { next: 0, open: 0, at: 0 };          // my shots that are already shown but not yet confirmed by the server (only online, see tryFire)
let clock = null, viewT = 0;                       // clock = my time minus server time (ms), viewT = server time (ms) of the picture on my screen
let slowFor = 0, autoLow = false, heartT = 0, told = {}, usedSwitch = false; // told = announcements already made in this match
const solo = () => S.opt.mode === 'ffa' || S.opt.mode === 'gun', myTeam = () => solo() || !S.me ? 0 : S.me.team;
const announce = text => { if (settings.announcer) say(text); };
const setShadows = () => world.setShadows(settings.shadows === 'on' || (settings.shadows === 'auto' && !autoLow));
const round = (v, n = 100) => Math.round(v * n) / n;
const ease = x => x * x * (3 - 2 * x);
const dir = new THREE.Vector3(), tmpV = new THREE.Vector3();
const mouseLocked = () => !!document.pointerLockElement;
const locked = () => touch.on ? inMatch() && !settingsOpen : mouseLocked(); // "I am controlling my player": touch needs no locked mouse
const setPixels = () => renderer.setPixelRatio(touch.on && !autoLow ? Math.min(devicePixelRatio || 1, 1.5) : 1); // phones have tiny pixels: draw a bit finer, unless that is too slow
const inMatch = () => S.ph === 'playing' && !!S.me && !!S.me.ig;
const lockMouse = () => { if (touch.on) return fullScreen(); try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} }; // the browser may refuse; then "Click to play" stays

const mapReady = () => !mapBusy && (!S.opt.map || S.opt.map === mapFile);
async function useMap(file) { // the lobby picked another arena
  if (mapBusy || !file || file === mapFile) return; mapBusy = true;
  try { const w = await buildWorld(scene, file); world.dispose(); world = w; map = player.map = remotes.world = fx.map = w.map; fx.clear(); setShadows(); }
  catch (e) { console.error('Could not load map', file, e); }
  mapFile = file; mapBusy = false;
}

// ---------- settings ----------
initSettingsUI(() => {
  camera.fov = settings.fov; camera.updateProjectionMatrix(); setVolume(settings.volume / 100);
  sizeTouch(); setShadows(); drawCrosshair($('cross'), settings.xh); $('fps').style.display = settings.showFps ? 'block' : 'none';
});
$('closeSettings').onclick = () => { settingsOpen = false; if (inMatch()) lockMouse(); refreshUI(); };
$('leaveMatch').onclick = () => { // back to the lobby, still connected
  if (!inMatch()) return; net.send({ t: 'leave' }); S.me.ig = 0; S.me.alive = alive = false; settingsOpen = false; deadBy = ''; hud.setProtection(0); stopReloadSounds(myId); refreshUI();
};
function quit(text) { // back to the name screen
  if (net) net.close(); net = null; clock = null; stopReloadSounds(myId); $('status').textContent = text;
  S.me = null; S.players = []; S.ph = 'lobby'; deadBy = ''; link = ''; mine.open = 0; settingsOpen = skinsOpen = boardOpen = firing = alive = false; remotes.apply([], null, 0); hud.setProtection(0); refreshUI();
}
$('openSkins').onclick = () => { skinsOpen = true; refreshUI(); };
$('closeSkins').onclick = () => { skinsOpen = false; refreshUI(); };
$('copyLink').onclick = () => { // navigator.clipboard does not exist on http pages
  const i = document.createElement('input'); i.value = link; i.style.cssText = 'position:fixed;opacity:0'; document.body.append(i); i.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} i.remove();
  $('copyLink').textContent = ok ? 'Copied' : link; setTimeout(() => { $('copyLink').textContent = 'Copy online link'; }, ok ? 1300 : 15000);
};
document.querySelectorAll('[data-quit]').forEach(b => { b.onclick = () => quit('You left the game'); });
document.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { openTab(b.dataset.open === 'crosshair' ? 'crosshair' : 'gameplay'); settingsOpen = true; refreshUI(); }; });

// ---------- menus ----------
function fitUI() { // the design is 1280x720: scale it to the window
  const s = touch.on ? Math.min(innerWidth / 1100, innerHeight / 560) : Math.min(innerWidth / 1280, innerHeight / 720), ui = $('ui'); // touch: everything bigger, game.css then uses a tighter layout
  ui.style.width = innerWidth / s + 'px'; ui.style.height = innerHeight / s + 'px'; ui.style.transform = `scale(${s})`; document.documentElement.style.setProperty('--s', s + 'px'); sizeTouch();
}
fitUI();
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function put(parent, kids, key) { // replace the children only when something changed (keeps clicks and keyboard focus working)
  if (parent._key === key) return; parent._key = key; parent.replaceChildren(...kids());
}
function teamBox(t, stats) { // one team: header and one row per player. stats = kills / deaths instead of gun / ready
  const best = (x, y) => y.k - x.k || y.a - x.a || x.d - y.d, everyone = solo() && stats;
  let list = everyone ? [...S.players].sort(best) : S.players.filter(p => p.team === t); if (stats) list.sort(best);
  const mvp = stats && S.ph === 'ended' && [...S.players].sort(best)[0], half = Math.ceil(list.length / 2), from = everyone && t === 2 ? half : 0; // solo modes: one ranking over both columns
  if (everyone) list = t === 1 ? list.slice(0, half) : list.slice(half);
  const team = t === 1 ? 'Red' : 'Blue', box = [], th = el('div', `th ${t === 1 ? 'r' : 'bl'} f sl`, everyone ? (list.length ? `${from + 1} - ${from + list.length}` : '-') : stats ? `${team} ${S.sc[t - 1]}` : solo() ? 'Solo ' : team + ' ');
  const kd = (...v) => { const s = el('span', 'kd'); s.append(...v.map(x => el('b', '', x))); return s; };
  th.append(stats ? kd('K', 'A', 'D', 'Hit') : el('small', '', `${list.length} player${list.length === 1 ? '' : 's'}`)); box.push(th);
  for (const p of list) {
    const r = el('div', 'p sl' + (p.id === myId ? ' me' : '')); r.append(portrait(p.sk), el('span', 'n', p.name));
    if (stats) { if (p === mvp && p.k) { const m = el('b', 'rd f', 'MVP'); m.style.margin = '0 auto 0 14px'; r.append(m); } r.append(kd(p.k, p.a, p.d, p.ac + '%')); }
    else if (p.bt) r.append(el('b', 'bot f', 'Bot'));
    else { const s = el('span'); s.append(el('i', 'tag', weaponOf(p.w).name), S.ph === 'playing' && p.ig ? el('b', 'rd f', 'Playing') : p.rd ? el('b', 'rd f', 'Ready') : el('b', 'wt f', 'Waiting')); r.append(s); }
    box.push(r);
  }
  return { box, many: list.length > 5 };
}
function fillTeam(e, t, stats) {
  const key = JSON.stringify([stats, S.ph, S.sc, S.opt.mode, S.players.filter(p => solo() || p.team === t).map(p => [p.id, p.name, p.team, p.k, p.d, p.a, p.ac, p.w, p.rd, p.ig, p.sk])]);
  if (e._key === key) return; const { box, many } = teamBox(t, stats); e.classList.toggle('many', many); put(e, () => box, key);
}
for (const id of ['endTeams', 'boardTeams']) $(id).append(el('div', 'team'), el('div', 'team'));
const tables = id => [1, 2].forEach(t => fillTeam($(id).children[t - 1], t, true));

function pickGun(id) { // choose the gun for my next spawn (lobby buttons, or keys 1-4 on the death screen)
  if (!WEAPON_IDS.includes(id)) return;
  myPick = id; try { localStorage.setItem('lanshots.gun', id); } catch {}
  if (net) net.send({ t: 'loadout', w: id });
  renderGuns();
}
function renderGuns() {
  const cards = withKeys => WEAPON_IDS.map((id, i) => {
    const w = weaponOf(id), c = el('div', 'card' + (id === myPick ? ' on' : ''), withKeys ? `${i + 1} ${w.name}` : w.name);
    if (!withKeys) c.append(el('small', '', w.desc)); return click(c, () => pickGun(id));
  });
  put($('lobbyGuns'), () => cards(false), myPick); put($('deadGuns'), () => cards(true), myPick);
}
renderGuns();
function renderSkins() { // the skin screen: mine is marked, characters of other people cannot be picked (bots give theirs away)
  const me = S.me && S.me.sk, owner = id => S.players.find(p => p.sk === id && !p.bt && p.id !== myId); $('skinTitle').textContent = skinName(me || '');
  put($('skinGrid'), () => skins.map(id => {
    const o = owner(id), t = el('div', 'sk' + (id === me ? ' on' : o ? ' off' : '')); t.append(portrait(id, ''), el('b', '', skinName(id)), el('small', '', id === me ? 'You' : o ? o.name : ''));
    return o ? t : click(t, () => { mySkin = id; try { localStorage.setItem('lanshots.skin', id); } catch {} if (net) net.send({ t: 'skin', s: id }); });
  }), JSON.stringify([me, skins, skins.map(id => (owner(id) || {}).name)]));
}
function renderOptions() {
  const open = S.ph === 'lobby'; $('optTime').parentElement.classList.toggle('locked', !open);
  $('switchTeam').style.visibility = solo() ? 'hidden' : ''; // no teams in solo modes
  $('mapLab').style.display = $('optMap').style.display = maps.length > 1 ? '' : 'none'; $('optMap').parentElement.classList.toggle('six', maps.length > 1); // one button that goes to the next map
  if (maps.length > 1) { const i = Math.max(0, maps.findIndex(m => m.file === S.opt.map)); put($('optMap'), () => [click(el('i', 'on', maps[i].name), () => net && net.send({ t: 'opts', ...S.opt, map: maps[(i + 1) % maps.length].file }))], i); }
  const plain = l => l.map(v => [v, v || '-']), B = CONFIG.bots;
  for (const [id, key, list] of [['optMode', 'mode', Object.entries(CONFIG.modes)], ['optTime', 'time', plain(CONFIG.match.timeMinutes)], ['optScore', 'score', plain(CONFIG.match.scoreLimits)], ['optBots', 'bots', plain(B.fill)], ['optSkill', 'skill', Object.entries(B.skills).map(([k, v]) => [k, v.name])]]) {
    put($(id), () => list.map(([v, text]) => click(el('i', S.opt[key] === v ? 'on' : '', text), () => net && net.send({ t: 'opts', ...S.opt, [key]: v }))), S.opt[key]);
    const off = (key === 'score' && S.opt.mode === 'gun') || (key === 'skill' && !S.opt.bots); $(id).style.opacity = off ? 0.35 : 1; // gun game always ends after the last gun
  }
}
function show(id) { for (const s of ['s-join', 's-lobby', 's-skins', 's-settings', 's-dead', 's-end', 's-play']) $(s).classList.toggle('show', s === id); }
function refreshUI() { // decides which screen is visible
  const playing = inMatch();
  if (mouseLocked() && !playing) document.exitPointerLock();
  showTouch(playing && alive && !settingsOpen);
  $('hud').classList.toggle('show', playing && alive && !settingsOpen);
  $('board').classList.toggle('show', playing && boardOpen && !settingsOpen); if (boardOpen) tables('boardTeams');
  $('closeSettings').textContent = playing ? 'Back to game' : 'Back'; $('leaveMatch').style.display = playing ? '' : 'none'; $('quitGame').style.display = net ? '' : 'none';
  if (settingsOpen) return show('s-settings');
  if (!net) return show('s-join');
  if (S.ph === 'ended') {
    const won = S.win === (solo() ? myId : S.me && S.me.team), who = solo() && S.players.find(p => p.id === S.win);
    $('winText').textContent = !S.win ? 'Draw' : won ? 'Victory' : who ? `${who.name} wins` : 'Defeat';
    tables('endTeams'); $('endCount').textContent = `Back to the lobby in ${Math.ceil(S.er / 1000)}`; return show('s-end');
  }
  if (playing) skinsOpen = false;
  if (skinsOpen) { renderSkins(); return show('s-skins'); }
  if (!playing) { // lobby (also for people who join while a match is running)
    fillTeam($('lobbyRed'), 1, false); fillTeam($('lobbyBlue'), 2, false); renderOptions();
    const n = S.players.length, ready = S.players.filter(p => p.rd).length, running = S.ph === 'playing', empty = solo() ? n < 2 : [1, 2].some(t => !S.players.some(p => p.team === t));
    $('roomCount').textContent = `${n} player${n === 1 ? '' : 's'}`; $('copyLink').style.display = link ? '' : 'none';
    put($('pips'), () => S.players.map((_, i) => el('i', i < ready ? 'on' : '')), n + '/' + ready);
    $('readyText').textContent = running ? 'A match is running.' : empty ? (solo() ? 'You need one more player or bots.' : 'Both teams need a player.') : `${ready} of ${n} ready. Starts when everyone is.`;
    $('readyBtn').textContent = running ? 'Join match' : S.me && S.me.rd ? 'Not ready' : "I'm ready"; $('readyBtn').disabled = !S.me;
    return show('s-lobby');
  }
  show(!alive && S.me && !S.me.alive && deadBy ? 's-dead' : !locked() ? 's-play' : '');
}

// ---------- effects ----------
function spatial(x, y, z) { // volume by distance + left/right pan relative to where we look
  const dx = x - camera.position.x, dz = z - camera.position.z, dist = Math.hypot(dx, y - camera.position.y, dz);
  return { dist, gain: Math.max(0.05, 1 / (1 + dist * 0.07)), pan: dist > 0.1 ? 0.9 * (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / dist : 0 };
}
function tracer(m) { // one line per pellet, from the real barrel tip; marks and dust where the bullets land
  const ends = m.ends || [m.end]; let solid = null; ends.forEach(e => { if (fx.impact(m.o, e, ends.length > 1)) solid = e; });
  if (solid) { const at = spatial(solid[0], solid[1], solid[2]); if (at.dist < 25) sfx('impact', { ...at, gain: at.gain * 0.35 }); }
  if (m.id !== myId && alive) { // did it fly past my ears?
    const e = ends[0], d = tmpV.set(e[0] - m.o[0], e[1] - m.o[1], e[2] - m.o[2]), l = d.length() || 1, c = camera.position, t = Math.max(0, Math.min(l, ((c.x - m.o[0]) * d.x + (c.y - m.o[1]) * d.y + (c.z - m.o[2]) * d.z) / l)), x = m.o[0] + d.x / l * t, y = m.o[1] + d.y / l * t, z = m.o[2] + d.z / l * t;
    if (t > 3 && t < l - 0.5 && Math.hypot(x - c.x, y - c.y, z - c.z) < 1.8) sfx('whizz', { ...spatial(x, y, z), gain: 0.5 });
  }
  const o = (m.id === myId ? vm.muzzleWorld(camera, tmpV) : remotes.muzzle(m.id, tmpV) || tmpV.set(m.o[0], m.o[1] - 0.2, m.o[2])).clone();
  const g = new THREE.BufferGeometry().setFromPoints((m.ends || [m.end]).flatMap(e => [o, new THREE.Vector3(e[0], e[1], e[2])]));
  const mt = new THREE.LineBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0.8 }), line = new THREE.LineSegments(g, mt);
  line.frustumCulled = false; scene.add(line);
  setTimeout(() => { scene.remove(line); g.dispose(); mt.dispose(); }, 70);
}
function myShot() { // everything I see and hear when my gun fires
  vm.fire(); player.kick(); sfx(shotSound(curW.id)); actionSound(curW.id); if (curW.semi) firing = false; // pistol: one shot per click
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), eject = () => fx.casing(new THREE.Vector3(0.17, -0.11, -0.45).applyMatrix4(camera.matrixWorld), right, curW.id === 'shotgun', p => sfx('shell', { gain: 0.5, dist: p.distanceTo(camera.position) }));
  if (curW.id === 'shotgun') setTimeout(eject, 330); else if (curW.id === 'sniper') setTimeout(eject, 620); else eject();
}
const shotSound = id => id === 'rifle' ? 'shot' : 'shot_' + id;
function actionSound(id, opts = {}) { // pump or bolt after a shot
  if (id === 'shotgun') sfx('bolt', { ...opts, delay: 0.28 }); else if (id === 'sniper') sfx('bolt', { ...opts, delay: 0.5 });
}

// ---------- network messages ----------
const onMsg = m => {
  if (m.t === 'link') { link = m.url; refreshUI(); }
  else if (m.t === 'pong') { const ms = performance.now() - m.c; rtt = rtt ? rtt + (ms - rtt) * 0.3 : ms; }
  else if (m.t === 'welcome') { myId = m.id; maps = m.maps || []; skins = m.skins || []; link = m.link || ''; rtt = late = 0; mine.open = 0; if (net) net.send({ t: 'loadout', w: myPick }); }
  else if (m.t === 'snap') {
    const me = m.players.find(p => p.id === myId) || null, was = S.ph, off = performance.now() - m.n;
    clock = clock === null || off < clock ? off : clock + (off - clock) * 0.01; // the quickest message shows the real difference between the clocks
    late = Math.max(off - clock, late * 0.985); viewDelay += (Math.max(CONFIG.lag.viewDelay * 1000, Math.min(250, 65 + late)) - viewDelay) * 0.05; // uneven connection (Wi-Fi, internet): show the others a little later, so they still move smoothly
    S = { ph: m.ph, players: m.players, me, sc: m.sc, win: m.win, tl: m.tl, er: m.er, opt: m.opt };
    useMap(m.opt.map);
    if (m.ph !== 'playing') deadBy = '';
    remotes.apply(m.players, myId, myTeam(), m.n / 1000);
    if (was === 'lobby' && m.ph === 'playing') told = {};
    if (was === 'playing' && m.ph === 'ended' && me) { const won = m.win === (solo() ? myId : me.team); sfx(!m.win || won ? 'win' : 'lose'); announce(!m.win ? 'Draw' : won ? 'Victory' : 'Defeat'); }
    alive = !!me && me.alive && m.ph === 'playing';
    if (me) { vm.setSkin(me.sk, myTeam()).catch(e => console.error(e)); hud.setHealth(me.hp); }
    if (!alive) hud.setProtection(0);
    if (m.ph === 'playing') {
      const top = Math.max(0, ...m.players.filter(p => p.id !== myId).map(p => p.k)), sc = solo() ? [me ? me.k : 0, top] : m.sc; // solo modes: left = me, right = the best of the others
      hud.setScore(sc[0], sc[1], m.tl);
      const once = (k, text, sound) => { if (!told[k] && inMatch()) { told[k] = 1; sfx(sound); announce(text); hud.medal(text); } };
      if (m.tl > 0 && m.tl < 60000 && m.opt.time > 1) once('minute', 'One minute left', 'minute');
      if (Math.max(...sc) === m.lim - 1) once('point', 'Match point', 'minute');
      const sec = Math.ceil(m.tl / 1000); if (m.tl > 0 && sec <= 10 && told.sec !== sec) { told.sec = sec; sfx('tick'); }
    }
    if (m.ph !== was || performance.now() - lastUI > 200) { lastUI = performance.now(); refreshUI(); }
  }
  else if (m.t === 'respawn') {
    const first = !inMatch(); S.ph = 'playing'; if (S.me) { S.me.ig = 1; S.me.alive = true; } // this message arrives just before the next snapshot
    curW = weaponOf(m.w); player.setWeapon(curW); vm.setWeapon(curW.id); hud.setGunName(curW.name); player.spawn(m);
    needDraw = true; adsHeld = adsToggle = false; deadBy = ''; protUntil = performance.now() + m.prot * 1000; sfx('spawn');
    if (first) { sfx('start'); announce(S.opt.mode === 'gun' ? 'Gun game' : solo() ? 'Everyone for themselves' : 'Fight'); }
    if (first && !locked()) { settingsOpen = false; lockMouse(); } // works if you clicked "ready" just now, otherwise "Click to play" appears
  }
  else if (m.t === 'weapon') { // the server put another gun into my hands
    curW = weaponOf(m.w); player.setWeapon(curW); vm.setWeapon(curW.id); vm.draw(CONFIG.switchTime); hud.setGunName(curW.name); adsToggle = false; W.st = 'idle'; stopReloadSounds(myId); mine.open = 0; mine.next = performance.now() + CONFIG.switchTime * 1000 + 30;
    if (S.opt.mode === 'gun') { sfx('levelup'); hud.medal(`Next gun: ${curW.name}`); } else { sfx('switch'); usedSwitch = true; }
  }
  else if (m.t === 'ammoUpdate') { W.mag = m.mag; W.res = m.res; hud.setAmmo(m.mag, m.res, curW.mag); }
  else if (m.t === 'weaponState') {
    if (m.st === 'dead') stopReloadSounds(m.id); else if (m.st === 'idle') reloadDone(m.id);
    if (m.id === myId) {
      W.st = m.st;
      if (m.st === 'reloading') { adsToggle = false; vm.startReload(m.dur); hud.setGunName('Reloading'); reloadSounds(myId, m.dur); if (curW.semi) firing = false; }
      else { vm.gun && vm.stopReload(); hud.setGunName(curW.name); if (m.st === 'idle' && needDraw) { vm.draw(); needDraw = false; } }
    } else {
      remotes.weaponState(m);
      const r = remotes.map.get(m.id); if (r && m.st === 'reloading') reloadSounds(m.id, m.dur, spatial(r.root.position.x, 1.2, r.root.position.z));
    }
  }
  else if (m.t === 'shotFired') {
    if (m.id === myId) { tracer(m); if (mine.open > 0) mine.open--; else myShot(); }
    else { remotes.fired(m.id); tracer(m); const r = remotes.map.get(m.id), at = spatial(m.o[0], m.o[1], m.o[2]); sfx(shotSound(r ? r.wid : 'rifle'), at); if (r) actionSound(r.wid, at); }
  }
  else if (m.t === 'hit') {
    if (m.k === 'dealt') {
      const r = remotes.map.get(m.vid);
      if (r && settings.dmgNumbers) { const q = tmpV.copy(r.root.position); q.y += r.sl ? 1.4 : 2; q.project(camera); if (q.z < 1) hud.damageNumber(m.vid, m.dmg, m.head, (q.x * 0.5 + 0.5) * innerWidth + 26, (0.5 - q.y * 0.5) * innerHeight + 20); }
      hud.hitmarker(m.head, m.kill); sfx(m.kill ? 'kill' : m.head ? 'headshot' : 'hit'); if (m.kill && m.victim) hud.eliminated(m.victim); }
    else { // damage direction: angle of the attacker relative to where I look (0 = ahead, clockwise)
      const dx = m.ox - player.pos.x, dz = m.oz - player.pos.z, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
      hud.damageIndicator(Math.atan2(dx * c - dz * s, -dx * s - dz * c)); sfx('hurt');
    }
  }
  else if (m.t === 'kill') {
    hud.feedLine(m.kid === myId ? 'You' : m.killer, icons[m.w], m.head, m.vid === myId ? 'You' : m.victim, solo() ? 0 : m.team); remotes.killed(m.vid, m.dx, m.dz);
    if (m.kid === myId) {
      const text = m.mu >= 5 ? 'Rampage' : m.mu === 4 ? 'Quad kill' : m.mu === 3 ? 'Triple kill' : m.mu === 2 ? 'Double kill' : m.st === 10 ? 'Unstoppable' : m.st === 5 ? 'On fire' : m.head ? 'Headshot' : '';
      if (text) { hud.medal(text); if (text !== 'Headshot') { sfx('medal', { delay: 0.15 }); announce(text); } }
    } else if (m.aid === myId) { hud.medal('Assist'); sfx('assist'); }
  }
  else if (m.t === 'died') {
    player.die(); alive = false; sfx('death'); firing = false; adsHeld = adsToggle = false;
    deadBy = m.by; $('deadBy').textContent = m.by; $('deadInfo').textContent = `${m.head ? 'Headshot' : 'Hit'} with the ${weaponOf(m.w).name}, ${m.hp} HP left`;
    $('deadPick').textContent = S.opt.mode === 'gun' ? 'Two kills give you the next gun' : 'Pick your gun for the next life'; $('deadGuns').style.display = S.opt.mode === 'gun' ? 'none' : ''; deadUntil = performance.now() + m.respawnMs; refreshUI();
  }
  else if (m.t === 'full' || m.t === 'closed') {
    quit(m.t === 'full' ? 'Server full (10 players max)' : 'Disconnected from the server');
  }
};

// ---------- buttons ----------
$('status').textContent = 'Connected to ' + location.host;
$('joinForm').onsubmit = e => {
  e.preventDefault(); initAudio();
  const name = $('name').value.trim().slice(0, 16) || 'Player';
  try { localStorage.setItem('name', name); } catch {}
  $('status').textContent = 'Connected to ' + location.host;
  if (touch.on) fullScreen(); if (!net) net = connect(name, mySkin, onMsg);
  $('name').blur(); refreshUI();
};
$('switchTeam').onclick = () => net && S.me && net.send({ t: 'team', team: 3 - S.me.team });
$('readyBtn').onclick = () => net && S.me && net.send({ t: 'ready', r: S.me.rd ? 0 : 1 });
$('playBtn').onclick = lockMouse;
function spawnNow() { if (net && deadBy && !settingsOpen && performance.now() >= deadUntil) { net.send({ t: 'spawn' }); if (!locked()) lockMouse(); } }
$('spawnBtn').onclick = spawnNow;
initTouch({ player, fire: on => { firing = on; }, aim: () => { adsToggle = !adsToggle; }, reload: () => net && net.send({ t: 'reload' }), swap: () => net && net.send({ t: 'switch' }),
  board: () => { boardOpen = !boardOpen; refreshUI(); }, menu: () => { boardOpen = false; settingsOpen = true; refreshUI(); },
  changed: () => { firing = adsHeld = adsToggle = false; setPixels(); fitUI(); refreshSettingsUI(); refreshUI(); } });
setPixels();

// ---------- input ----------
document.addEventListener('pointerlockchange', () => {
  if (!locked()) { firing = false; adsHeld = adsToggle = false; if (inMatch()) settingsOpen = true; } // Esc in a match opens the settings
  else settingsOpen = false;
  refreshUI();
});
for (const n of ['pointerdown', 'pointerup']) addEventListener(n, () => initAudio()); // phones allow sound only after the finger is lifted
addEventListener('gesturestart', e => e.preventDefault()); // iPhone: no zooming with two fingers
addEventListener('contextmenu', e => e.preventDefault()); // right mouse = aim, not a browser menu
addEventListener('mousedown', e => {
  if (!mouseLocked()) return;
  if (e.button === 0) firing = true;
  else if (e.button === 2) { if (settings.toggleAds) adsToggle = !adsToggle; else adsHeld = true; }
});
addEventListener('mouseup', e => {
  if (!mouseLocked()) return;
  if (e.button === 0) firing = false;
  else if (e.button === 2 && !settings.toggleAds) adsHeld = false;
});
addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('#name, #xhCode') && e.code !== 'Escape') return; // typing
  if (e.code === 'Backquote') { e.preventDefault(); if (!e.repeat) { setSetting('showFps', !settings.showFps); refreshSettingsUI(); } return; } // ` = FPS counter on / off
  if (e.code === 'Tab' && inMatch() && !settingsOpen) { e.preventDefault(); if (!boardOpen) { boardOpen = true; refreshUI(); } }
  if ((e.code === 'Space' || e.code === 'ShiftLeft') && locked()) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape' && skinsOpen) { skinsOpen = false; return refreshUI(); }
  if (e.code === 'Escape' && !locked() && (net || settingsOpen)) { settingsOpen = !settingsOpen; return refreshUI(); }
  if (!net || !inMatch()) return;
  if (S.me && !S.me.alive && deadBy) { // death screen: 1-4 = gun for the next life, Space = spawn
    if (/^Digit[1-9]$/.test(e.code)) pickGun(WEAPON_IDS[Number(e.code.slice(5)) - 1]);
    else if (e.code === 'Space' && !settingsOpen) { e.preventDefault(); spawnNow(); }
  } else if (e.code === 'KeyR' && locked() && alive) net.send({ t: 'reload' });
  else if (e.code === 'KeyQ' && locked() && alive) net.send({ t: 'switch' });
});
let wheelT = 0; addEventListener('wheel', e => { if (locked() && alive && inMatch() && Math.abs(e.deltaY) > 10 && performance.now() - wheelT > 300) { wheelT = performance.now(); net.send({ t: 'switch' }); } }, { passive: true });
addEventListener('keyup', e => { if (e.code === 'Tab' && boardOpen) { boardOpen = false; refreshUI(); } });
addEventListener('blur', () => { firing = false; adsHeld = false; boardOpen = false; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); fitUI(); drawCrosshair($('cross'), settings.xh);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vm.resize(innerWidth / innerHeight);
});

function tryFire(t) { // the server decides everything (ammo, cooldown, reload); we just ask every frame while the trigger is held
  if (!firing || !net || !locked() || !alive || !mapReady() || W.st === 'reloading' || t - lastFireSend < 12) return;
  lastFireSend = t; player.aim(dir);
  net.send({ t: 'fire', ads: player.adsAmt > 0.7 ? 1 : 0, ox: round(player.pos.x), oy: round(player.pos.y + player.eye), oz: round(player.pos.z),
    dx: round(dir.x, 1e5), dy: round(dir.y, 1e5), dz: round(dir.z, 1e5), rt: Math.round(viewT) }); // rt = the moment I see on my screen, for lag compensation
  // Online the answer of the server takes a moment. So that the gun does not feel slow, my own shot is shown at once; the server still decides what it hits.
  if (mine.open && t - mine.at > 600 + rtt) mine.open = 0; // the server did not accept it
  if (rtt > 35 && t >= mine.next && W.mag - mine.open > 0) { const gap = 60000 / curW.rpm; mine.next = t - mine.next < gap ? mine.next + gap : t + gap; mine.open++; mine.at = t; myShot(); }
}

// ---------- main loop ----------
refreshUI();
let last = performance.now();
(function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min((t - last) / 1000, 0.05)); last = t;
  const live = alive && mapReady(), active = live && locked(), wasG = player.onGround, vy0 = player.vy;
  player.adsWant = active && W.st !== 'reloading' && (touch.on || settings.toggleAds ? adsToggle : adsHeld);
  const zoom = 1 + (curW.ads.fovMult - 1) * ease(player.adsAmt);
  if (live) { // also with the settings open: you stop, but you still fall and finish a slide
    if (!active) player.keys = {}; player.update(dt);
    const foes = []; if (active) for (const r of remotes.map.values()) if (r.alive && (!r.team || r.team !== S.me.team) && !r.protect) foes.push({ x: r.root.position.x, y: r.root.position.y, z: r.root.position.z, sl: r.sl });
    if (active) aimAssist(player, foes, map, (touch.on ? settings.touchAssist : settings.aimAssist) / 100, zoom, firing || player.mouseT < 0.15 || (player.adsAmt > 0.5 && player.moving), dt);
    if (player.sliding && !wasSliding) { sfx('slide'); fx.dust(player.pos); }
    if (player.padded) sfx('pad');
    if (player.onGround && !player.sliding && !player.crouching) { stepAcc += player.speed * dt; if (stepAcc > 2.2) { stepAcc = 0; sfx('step', { gain: 0.6 }); } }
    if (!wasG && player.onGround && vy0 < -3) { sfx('land', { gain: 0.8 }); if (vy0 < -7) fx.dust(player.pos); }
    if (S.me && S.me.hp <= 30 && t - heartT > 850) { heartT = t; sfx('heart', { gain: 0.9 - S.me.hp * 0.015 }); }
  }
  wasSliding = player.sliding;
  player.applyCamera(dt);
  // camera FOV: zoom while aiming, small widening kick while sliding
  fovKick += ((player.sliding ? 6 : 0) - fovKick) * Math.min(1, dt * 8);
  const fov = settings.fov * zoom + fovKick;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const isAds = player.adsAmt > 0.5; if (isAds !== wasAds) { wasAds = isAds; if (alive) sfx('ads', { gain: 0.6 }); }
  if (clock !== null) viewT = t - clock - viewDelay;
  if (net && t - pingT > 2000) { pingT = t; net.send({ t: 'ping', c: Math.round(performance.now()) }); }
  if (skinsOpen && !settingsOpen) showPreview($('skinView'), S.me && S.me.sk, dt);
  remotes.update(dt, viewT / 1000); fx.update(dt); world.follow(camera.position);
  if (net) tryFire(t);
  sendTimer += dt;
  if (net && sendTimer > 0.05) { // report our position 20x per second
    sendTimer = 0;
    if (alive && mapReady()) net.send({ t: 'state', x: round(player.pos.x), y: round(player.pos.y), z: round(player.pos.z), yaw: round(player.aimYaw, 1000), pitch: round(player.aimPitch, 1000),
      g: player.onGround ? 1 : 0, sl: player.sliding ? 1 : player.crouching ? 2 : 0, ads: player.adsAmt > 0.5 ? 1 : 0 });
  }
  vm.visible = alive && S.ph === 'playing';
  if (vm.visible) {
    hud.setProtection(S.me && S.me.sp ? Math.max(0.1, (protUntil - t) / 1000) : 0);
    hud.setSlide(player.slideReady, player.sliding ? 1 - player.slideT / SL.time : 1 - player.slideCd / SL.cooldown, player.sliding ? SL.cooldown : player.slideCd);
    if (touch.on) updateTouch(player.adsWant, S.opt.mode === 'gun' ? '' : curW.id === SECONDARY ? weaponOf(myPick).name : weaponOf(SECONDARY).name);
    const hint = !mapReady() ? 'Loading the map' : touch.on ? '' : !usedSwitch && t % 12000 < 4000 && S.opt.mode !== 'gun' ? 'Q for the pistol' : 'Shift to slide'; if ($('hint').textContent !== hint) $('hint').textContent = hint;
    vm.update(dt, { yaw: player.yaw, pitch: player.pitch, vy: player.vy, moving: player.moving, speed: player.speed, grounded: player.onGround, sliding: player.sliding, ads: player.adsAmt, scope: curW.scope });
  } else if (deadBy) { const w = Math.ceil((deadUntil - t) / 1000), text = w > 0 ? 'Back in ' + w : touch.on ? '' : 'Press space to spawn'; $('spawnBtn').disabled = w > 0; if ($('deadTimer').textContent !== text) $('deadTimer').textContent = text; }
  const scoped = vm.visible && vm.scoped && !settingsOpen;
  $('scope').style.display = scoped ? 'block' : 'none';
  $('cross').style.display = active && player.adsAmt < 0.2 ? 'block' : 'none'; // the sights replace the crosshair when aiming
  renderer.clear();
  renderer.render(scene, camera);
  if (vm.visible) { renderer.clearDepth(); renderer.render(vm.scene, vm.camera); }
  if (inMatch() && locked() && !document.hidden && settings.shadows === 'auto' && !autoLow) { // slow PC: switch the shadows off by itself after 3 slow seconds
    slowFor = dt > 1 / 42 ? slowFor + dt : Math.max(0, slowFor - dt * 2); if (slowFor > 3) { autoLow = true; setShadows(); setPixels(); }
  }
  frames++; if (t - fpsT >= 500) { if (settings.showFps) $('fps').textContent = Math.round(frames * 1000 / (t - fpsT)) + ' FPS'; frames = 0; fpsT = t; }
})(last);

