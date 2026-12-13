// Procedural WebAudio: ferry bell, hand-bell, crank gate, crate,
// flood splash, footsteps in shallow water. No audio files, no
// network — every sound is synthesized from oscillators and noise.

let ctx = null, master = null;
export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
}
function tone(freq, dur, type = "sine", vol = 0.3, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, vol = 0.2, freq = 800, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t0);
}
export const sfx = {
  step:    () => noise(0.09, 0.10, 500),
  bump:    () => tone(90, 0.12, "triangle", 0.25, 60),
  crate:   () => { tone(523, 0.16, "triangle", 0.3); tone(784, 0.22, "triangle", 0.3, null, 0.09); },
  key:     () => { tone(1180, 0.12, "sine", 0.28); tone(1568, 0.2, "sine", 0.28, null, 0.08); },
  crank:   () => { noise(0.5, 0.25, 300); tone(140, 0.5, "sawtooth", 0.10, 90); },
  unlock:  () => { tone(880, 0.1, "square", 0.12); noise(0.3, 0.2, 1200, 0.08); },
  flood:   () => { noise(0.7, 0.32, 420); tone(220, 0.6, "sine", 0.22, 110); },
  bell:    () => { tone(1046, 0.9, "sine", 0.32); tone(1568, 0.7, "sine", 0.16); tone(2093, 0.45, "sine", 0.08); },
  ferry:   () => { [659, 880, 1046].forEach((f, i) => { tone(f, 1.1, "sine", 0.3, null, i * 0.28); tone(f * 1.5, 0.8, "sine", 0.12, null, i * 0.28); }); },
  chalk:   () => noise(0.16, 0.16, 2400),
  win:     () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, "triangle", 0.3, null, i * 0.13)),
  lose:    () => { tone(392, 0.8, "sine", 0.3, 196); noise(1.2, 0.25, 350); },
};
