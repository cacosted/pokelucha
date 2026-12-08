// Efectos de sonido sintetizados con WebAudio (sin archivos externos).
let ctx = null, master = null, noiseBuf = null;
export const audio = { on: true };

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, freq = 1200, q = 1, type = 'lowpass', delay = 0) {
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}

const SFX = {
  punch: () => { noise(0.12, 0.35, 900); tone(140, 0.12, 'sine', 0.35, 0.5); },
  whiff: () => noise(0.1, 0.12, 2400, 0.7, 'bandpass'),
  kick: () => { noise(0.18, 0.4, 700); tone(110, 0.2, 'sine', 0.4, 0.4); },
  grab: () => tone(520, 0.08, 'triangle', 0.15, 1.4),
  throw: () => { noise(0.3, 0.25, 1800, 0.8, 'bandpass'); tone(300, 0.25, 'triangle', 0.12, 2); },
  jump: () => tone(380, 0.14, 'triangle', 0.12, 1.8),
  land: () => noise(0.06, 0.12, 500),
  dizzy: () => { tone(900, 0.12, 'square', 0.08, 0.6); tone(700, 0.12, 'square', 0.08, 0.6, 0.12); tone(520, 0.2, 'square', 0.08, 0.5, 0.24); },
  splash: () => { noise(0.6, 0.45, 800, 0.6); tone(200, 0.4, 'sine', 0.2, 0.3); },
  lava: () => { noise(0.7, 0.4, 400, 0.6); tone(90, 0.5, 'sawtooth', 0.12, 0.5); },
  beep: () => tone(660, 0.15, 'square', 0.12),
  go: () => { tone(990, 0.35, 'square', 0.14); tone(1320, 0.35, 'square', 0.08, 1, 0.05); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.1, 1, i * 0.12)),
  super: () => { tone(880, 0.1, 'square', 0.1); tone(1320, 0.18, 'square', 0.1, 1, 0.08); },
  orb: () => { tone(700, 0.1, 'sine', 0.2, 1.5); tone(1050, 0.2, 'sine', 0.15, 1.2, 0.08); },
  caught: () => [880, 660, 880, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.14, 1, i * 0.1)),
  fuego: () => { noise(0.45, 0.35, 600, 0.5); tone(160, 0.4, 'sawtooth', 0.1, 2); },
  agua: () => noise(0.5, 0.35, 2600, 0.6, 'bandpass'),
  planta: () => { tone(240, 0.2, 'triangle', 0.18, 2.5); noise(0.15, 0.15, 3000, 1, 'highpass'); },
  electrico: () => { for (let i = 0; i < 6; i++) tone(200 + Math.random() * 1500, 0.05, 'square', 0.08, 1, i * 0.04); },
  fantasma: () => tone(420, 0.6, 'sine', 0.15, 0.5),
  roca: () => { noise(0.5, 0.5, 220, 0.7); tone(60, 0.5, 'sine', 0.4, 0.5); },
  eat: () => { tone(520, 0.08, 'triangle', 0.15, 1.3); tone(780, 0.12, 'triangle', 0.13, 1.2, 0.08); },
  crack: () => { noise(0.25, 0.45, 1400, 0.8, 'bandpass'); noise(0.15, 0.3, 500, 1, 'lowpass', 0.05); },
  cart: () => { noise(0.9, 0.3, 300, 0.5); for (let i = 0; i < 5; i++) tone(180, 0.05, 'square', 0.08, 1, i * 0.12); },
  rail: () => tone(1400, 0.06, 'square', 0.06),
  fall: () => tone(900, 0.7, 'sine', 0.14, 0.25),
  ko: () => { tone(330, 0.25, 'sawtooth', 0.1, 0.6); tone(220, 0.4, 'sawtooth', 0.1, 0.5, 0.2); },
  ready: () => { tone(660, 0.08, 'square', 0.1); tone(990, 0.12, 'square', 0.1, 1, 0.08); },
  cry: () => { const f = 300 + Math.random() * 300; tone(f, 0.12, 'square', 0.1, 1.5); tone(f * 1.3, 0.16, 'square', 0.09, 0.8, 0.13); },
  seed: () => { tone(900, 0.05, 'square', 0.08, 0.6); noise(0.06, 0.12, 2600, 1, 'bandpass'); },
  reflect: () => { tone(500, 0.06, 'triangle', 0.18, 2); tone(1200, 0.1, 'triangle', 0.12, 1.3, 0.05); },
  lever: () => { noise(0.1, 0.25, 900); tone(220, 0.15, 'square', 0.1, 0.6); tone(660, 0.2, 'square', 0.1, 1.5, 0.15); },
  wave: () => { noise(1.4, 0.35, 500, 0.4); },
  dunk: () => { tone(260, 0.2, 'sine', 0.2, 0.4); noise(0.2, 0.2, 700); },
  confetti: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.15, 'triangle', 0.1, 1, i * 0.07)),
};

export function sfx(name) {
  if (!audio.on || !ctx || !SFX[name]) return;
  try { SFX[name](); } catch (e) { /* sin sonido */ }
}
