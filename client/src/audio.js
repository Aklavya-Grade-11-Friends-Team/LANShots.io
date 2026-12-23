// All sounds are made with WebAudio (no files, works offline).
// REAL SOUND FILES: put <name>.ogg or .mp3 into client/assets/sounds/. The file then replaces the generated sound with the same name (names: see
// SOUNDS below). step_1.ogg, step_2.ogg ... = several versions, a random one is played each time.
let ctx = null, master = null, noiseBuf = null, volume = 0.6, room = null, drive = null;
const files = {}; // name -> [AudioBuffer, ...]

export function initAudio() { // call from a click / key press (browsers block audio until the user interacts)
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor(); // stops loud overlapping shots from clipping
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // echo of the arena: noise that fades out, used as the "room" for gunshots
    const len = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let low = 0; for (let i = 0; i < len; i++) { const t = i / len; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t); q[i] = low * Math.pow(1 - t, 3.2) * Math.min(1, i / 500); } }
    room = ctx.createConvolver(); room.buffer = ir; room.connect(master);
    drive = new Float32Array(1024); for (let i = 0; i < 1024; i++) drive[i] = Math.tanh((i / 511.5 - 1) * 2.6);
    loadFiles();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
async function loadFiles() {
  try {
    const r = await fetch('./assets/sounds/list.json'); if (!r.ok) return;
    for (const f of await r.json()) try { const b = await ctx.decodeAudioData(await (await fetch('./assets/sounds/' + encodeURIComponent(f))).arrayBuffer()); (files[f.replace(/\.\w+$/, '').replace(/_\d+$/, '')] ??= []).push(b); } catch (e) { console.warn('Could not load sound', f, e); }
  } catch {}
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), vary = k => 1 + (Math.random() * 2 - 1) * k;
function dest(opts) { // per-sound output: gain, stereo pan, muffled when far away, a bit of echo
  const g = ctx.createGain(); g.gain.value = opts.gain ?? 1; let end = g;
  if (opts.dist > 6) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(20000 / (1 + opts.dist * 0.11), 900, 20000); end.connect(f); end = f; }
  if (opts.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(opts.pan, -1, 1); end.connect(p); end = p; }
  end.connect(master);
  if (opts.wet) { const w = ctx.createGain(); w.gain.value = opts.wet; end.connect(w); w.connect(room); }
  return g;
}
function noise(out, t, dur, type, freq, q, gain, sweep = 0) { // filtered noise burst with exponential decay
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.5, dur + 0.02);
}
function tone(out, t, dur, f0, f1, gain, type = 'sine') { // pitch-sweeping oscillator
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const click = (o, t, f = 1800, gain = 0.5) => { noise(o, t, 0.04, 'bandpass', f, 2, gain); tone(o, t, 0.03, f * 0.4, f * 0.2, gain * 0.5, 'square'); };

// A gunshot = sharp crack + body (pushed through distortion) + low punch + the clack of the mechanism. Every shot is slightly different.
function blast(o, t, { crack, body, dur, low, lowDur, clack = 0 }) {
  const v = vary(0.06), w = ctx.createWaveShaper(), out = ctx.createGain(); w.curve = drive; out.gain.value = 0.62; w.connect(out); out.connect(o);
  noise(w, t, 0.018, 'highpass', 3500 * v, 0.7, 1.6);
  noise(w, t, dur * 0.55, 'bandpass', crack * v, 0.6, 1.5, crack * 0.35);
  noise(w, t + 0.004, dur, 'lowpass', body * v, 0.8, 1.5, body * 0.25);
  tone(w, t, lowDur, low * 2.6 * v, low, 1.5);
  if (clack) noise(o, t + clack, 0.03, 'bandpass', 3200 * v, 3, 0.35);
}
const chime = (o, t, notes, gap, len, gain) => notes.forEach((f, i) => tone(o, t + i * gap, len, f, f, gain, 'triangle'));

const WET = { shot: 0.35, shot_smg: 0.25, shot_shotgun: 0.5, shot_sniper: 0.8, shot_pistol: 0.35, kill: 0.15, death: 0.3 }; // how much echo
const SOUNDS = {
  shot: (o, t) => blast(o, t, { crack: 2400, body: 1300, dur: 0.2, low: 52, lowDur: 0.13, clack: 0.045 }),
  shot_smg: (o, t) => blast(o, t, { crack: 3100, body: 1700, dur: 0.11, low: 75, lowDur: 0.08, clack: 0.035 }),
  shot_shotgun: (o, t) => blast(o, t, { crack: 1500, body: 850, dur: 0.42, low: 36, lowDur: 0.26 }),
  shot_sniper: (o, t) => { blast(o, t, { crack: 2900, body: 1000, dur: 0.6, low: 34, lowDur: 0.32 }); noise(o, t + 0.05, 0.9, 'lowpass', 900, 0.7, 0.35, 200); },
  shot_pistol: (o, t) => blast(o, t, { crack: 2700, body: 1500, dur: 0.15, low: 64, lowDur: 0.1, clack: 0.04 }),
  whizz: (o, t) => noise(o, t, 0.16, 'bandpass', 3800, 5, 0.9, 1200),
  impact: (o, t) => { noise(o, t, 0.05, 'bandpass', 1500 + Math.random() * 1500, 1.5, 0.5); noise(o, t, 0.09, 'lowpass', 500, 0.8, 0.4); },
  shell: (o, t) => { const f = 3600 * vary(0.15); tone(o, t, 0.05, f, f * 0.98, 0.09, 'triangle'); tone(o, t + 0.09, 0.04, f * 1.1, f, 0.05, 'triangle'); },
  switch: (o, t) => { noise(o, t, 0.12, 'bandpass', 1100, 0.7, 0.25, 2200); click(o, t + 0.12, 1700, 0.35); },
  levelup: (o, t) => chime(o, t, [523, 659, 784, 1047], 0.07, 0.16, 0.32),
  medal: (o, t) => chime(o, t, [784, 988, 1175], 0.06, 0.26, 0.28),
  assist: (o, t) => chime(o, t, [660, 880], 0.08, 0.13, 0.32),
  heart: (o, t) => { tone(o, t, 0.12, 70, 42, 0.8); tone(o, t + 0.17, 0.14, 62, 38, 0.6); },
  fall: (o, t) => { noise(o, t, 0.18, 'lowpass', 260, 0.8, 0.9); tone(o, t, 0.14, 90, 40, 0.6); click(o, t + 0.12, 1300, 0.2); },
  minute: (o, t) => { tone(o, t, 0.18, 587, 587, 0.2, 'square'); tone(o, t + 0.22, 0.3, 587, 587, 0.2, 'square'); },
  start: (o, t) => { tone(o, t, 0.5, 220, 440, 0.3, 'sawtooth'); tone(o, t + 0.1, 0.6, 330, 660, 0.3, 'triangle'); },
  win: (o, t) => chime(o, t, [523, 659, 784, 1047, 1319], 0.11, 0.45, 0.32),
  lose: (o, t) => chime(o, t, [440, 392, 330, 262], 0.16, 0.4, 0.3),
  pad: (o, t) => { tone(o, t, 0.35, 180, 720, 0.5, 'triangle'); noise(o, t, 0.3, 'bandpass', 1200, 0.6, 0.3); },
  dry: (o, t) => click(o, t, 2600, 0.4),
  slide: (o, t) => { noise(o, t, 0.7, 'bandpass', 900, 0.6, 0.55); noise(o, t, 0.5, 'lowpass', 400, 0.7, 0.4); },
  ads: (o, t) => click(o, t, 2400, 0.25),
  magout: (o, t) => { click(o, t, 1500, 0.5); tone(o, t + 0.02, 0.1, 300, 120, 0.2); },
  magin: (o, t) => { tone(o, t, 0.1, 240, 100, 0.5); click(o, t + 0.02, 1100, 0.6); },
  bolt: (o, t) => { click(o, t, 900, 0.6); click(o, t + 0.1, 1700, 0.6); },
  hit: (o, t) => { tone(o, t, 0.05, 1500, 1400, 0.4, 'triangle'); noise(o, t, 0.03, 'bandpass', 2600, 1.5, 0.35); },
  headshot: (o, t) => { tone(o, t, 0.22, 2350, 2320, 0.38, 'triangle'); tone(o, t, 0.16, 3525, 3500, 0.2); noise(o, t, 0.03, 'highpass', 4000, 1, 0.4); },
  kill: (o, t) => { tone(o, t, 0.1, 880, 860, 0.5, 'triangle'); tone(o, t + 0.09, 0.25, 1320, 1300, 0.5, 'triangle'); tone(o, t, 0.16, 120, 45, 0.6); },
  hurt: (o, t) => { noise(o, t, 0.15, 'lowpass', 500, 0.7, 0.9); tone(o, t, 0.15, 110, 60, 0.7); },
  death: (o, t) => { tone(o, t, 0.7, 320, 50, 0.45, 'sawtooth'); noise(o, t, 0.4, 'lowpass', 400, 0.7, 0.6); },
  spawn: (o, t) => tone(o, t, 0.3, 300, 900, 0.18, 'sine'),
  step: (o, t) => { noise(o, t, 0.07, 'lowpass', 420 * vary(0.25), 0.8, 0.45); noise(o, t + 0.015, 0.045, 'bandpass', 1500 * vary(0.3), 0.8, 0.1); },
  land: (o, t) => { noise(o, t, 0.12, 'lowpass', 300, 0.8, 0.6); tone(o, t, 0.1, 110, 60, 0.4); },
  tick: (o, t) => click(o, t, 2000, 0.3),
};

// opts: { gain (0..1), pan (-1..1), delay (seconds), dist (metres) }
export function sfx(name, opts = {}) {
  if (!ctx || !SOUNDS[name]) return;
  const out = dest({ wet: WET[name], ...opts }), t = ctx.currentTime + (opts.delay || 0);
  if (files[name]) { const s = ctx.createBufferSource(); s.buffer = files[name][Math.floor(Math.random() * files[name].length)]; s.connect(out); s.start(t); } else SOUNDS[name](out, t);
  return out;
}
// Announcer: the voice built into Windows. Voices that need the internet are never used; without a local voice it stays silent.
export function say(text) {
  if (!window.speechSynthesis || !volume) return;
  const v = speechSynthesis.getVoices().find(x => x.localService && /^en/i.test(x.lang)); if (!v) return;
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1.15; u.pitch = 0.8; u.volume = Math.min(1, volume * 1.2);
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
// Reload sound sequence (mag out, mag in, bolt).
const reloading = new Map(); // player id -> the sounds that are still to come
export function reloadSounds(id, dur, opts = {}) {
  stopReloadSounds(id);
  reloading.set(id, [sfx('magout', { ...opts, delay: 0.2 }), sfx('magin', { ...opts, delay: dur * 0.6 }), sfx('bolt', { ...opts, delay: Math.max(0.3, dur - 0.3) })]);
}
export function stopReloadSounds(id) { for (const o of reloading.get(id) || []) if (o) o.gain.value = 0; reloading.delete(id); } // died or changed gun
export function reloadDone(id) { reloading.delete(id); } // finished normally: let the last click ring out
