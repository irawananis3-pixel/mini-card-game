// Tiny synthesized sound effects with WebAudio — no audio files at all.
// Every effect is a few oscillators or a short noise burst.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo, delay) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain || 0.12, t0);
  amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain, delay) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain || 0.1;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

// Named effects used by the game screens.
export function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'deal':
      noiseBurst(0.09, 0.07);
      tone(520, 0.07, 'triangle', 0.05, 760);
      break;
    case 'flip':
      noiseBurst(0.06, 0.09);
      tone(880, 0.08, 'triangle', 0.06, 1320);
      break;
    case 'play':
      tone(392, 0.1, 'triangle', 0.1, 523);
      break;
    case 'hit':
      tone(160, 0.22, 'sawtooth', 0.14, 60);
      noiseBurst(0.16, 0.12);
      break;
    case 'hurt':
      tone(220, 0.25, 'square', 0.08, 110);
      break;
    case 'shield':
      tone(660, 0.18, 'sine', 0.12, 990);
      tone(990, 0.22, 'sine', 0.08, null, 0.07);
      break;
    case 'special':
      [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.1, null, i * 0.07));
      break;
    case 'heal':
      [392, 523, 659].forEach((f, i) => tone(f, 0.2, 'sine', 0.09, null, i * 0.09));
      break;
    case 'win':
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, null, i * 0.12));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, null, i * 0.16));
      break;
    case 'click':
      tone(700, 0.05, 'triangle', 0.06, 900);
      break;
    default:
      break;
  }
}
