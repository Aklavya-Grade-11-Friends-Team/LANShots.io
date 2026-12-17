// All sounds are generated with WebAudio (no files, works offline). When you supply .ogg/.mp3 assets, swap the bodies in SOUNDS.
let ctx = null, master = null, noiseBuf = null, volume = 0.6;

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
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function dest(opts) { // per-sound output: gain + stereo pan
  const g = ctx.createGain(); g.gain.value = opts.gain ?? 1;
  if (opts.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(opts.pan, -1, 1); g.connect(p); p.connect(master); }
  else g.connect(master);
  return g;
}
function noise(out, t, dur, type, freq, q, gain) { // filtered noise burst with exponential decay
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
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

const SOUNDS = {
  shot: (o, t) => { noise(o, t, 0.12, 'bandpass', 2500, 0.8, 1.0); noise(o, t, 0.2, 'lowpass', 700, 0.7, 0.9); tone(o, t, 0.12, 150, 45, 0.9); },
  dry: (o, t) => click(o, t, 2600, 0.4),
  slide: (o, t) => { noise(o, t, 0.7, 'bandpass', 900, 0.6, 0.55); noise(o, t, 0.5, 'lowpass', 400, 0.7, 0.4); },
  ads: (o, t) => click(o, t, 2400, 0.25),
  magout: (o, t) => { click(o, t, 1500, 0.5); tone(o, t + 0.02, 0.1, 300, 120, 0.2); },
  magin: (o, t) => { tone(o, t, 0.1, 240, 100, 0.5); click(o, t + 0.02, 1100, 0.6); },
  bolt: (o, t) => { click(o, t, 900, 0.6); click(o, t + 0.1, 1700, 0.6); },
  hit: (o, t) => tone(o, t, 0.06, 1500, 1400, 0.45, 'triangle'),
  headshot: (o, t) => { tone(o, t, 0.07, 2300, 2200, 0.5, 'triangle'); tone(o, t + 0.05, 0.1, 3000, 2900, 0.4, 'triangle'); },
  kill: (o, t) => { tone(o, t, 0.1, 880, 860, 0.5, 'triangle'); tone(o, t + 0.09, 0.2, 1320, 1300, 0.5, 'triangle'); },
  hurt: (o, t) => { noise(o, t, 0.15, 'lowpass', 500, 0.7, 0.9); tone(o, t, 0.15, 110, 60, 0.7); },
  death: (o, t) => { tone(o, t, 0.7, 320, 50, 0.45, 'sawtooth'); noise(o, t, 0.4, 'lowpass', 400, 0.7, 0.6); },
  spawn: (o, t) => tone(o, t, 0.3, 300, 900, 0.18, 'sine'),
  step: (o, t) => noise(o, t, 0.07, 'lowpass', 350 + Math.random() * 150, 0.8, 0.35),
  land: (o, t) => { noise(o, t, 0.12, 'lowpass', 300, 0.8, 0.6); tone(o, t, 0.1, 110, 60, 0.4); },
  tick: (o, t) => click(o, t, 2000, 0.3),
};

// opts: { gain (0..1), pan (-1..1), delay (seconds) }
export function sfx(name, opts = {}) {
  if (!ctx || !SOUNDS[name]) return;
  SOUNDS[name](dest(opts), ctx.currentTime + (opts.delay || 0));
}
// Reload sound sequence (mag out, mag in, bolt).
export function reloadSounds(dur, opts = {}) {
  sfx('magout', { ...opts, delay: 0.2 }); sfx('magin', { ...opts, delay: dur * 0.6 }); sfx('bolt', { ...opts, delay: Math.max(0.3, dur - 0.3) });
}
