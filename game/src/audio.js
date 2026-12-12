// All sound is synthesized with WebAudio — no audio files, no network, original by construction.
// Short ink-and-paper blips for steps, a low paper-tear for Inkshift, a small fanfare for the exit.

let ctx = null;
let master = null;
let musicTimer = null;
export const audioSettings = { sound: true, music: true };

function ensureCtx() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!audioSettings.sound || !ensureCtx()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!audioSettings.sound || !ensureCtx()) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start();
}

/** Play the sound for one engine event ({type} from engine.js). */
export function playEvent(ev) {
  switch (ev.type) {
    case 'step': tone(ev.slid ? 520 : 300, 0.06, 'triangle', 0.05, ev.slid ? 880 : null); break;
    case 'bump': tone(120, 0.08, 'square', 0.06); break;
    case 'coin': tone(1180, 0.09, 'sine', 0.14); tone(1560, 0.12, 'sine', 0.12, null, 0.05); break;
    case 'star': [880, 1174, 1568].forEach((f, i) => tone(f, 0.16, 'sine', 0.16, null, i * 0.07)); break;
    case 'key': tone(740, 0.1, 'triangle', 0.18); tone(1108, 0.18, 'triangle', 0.18, null, 0.08); break;
    case 'door': noiseBurst(0.35, 0.2, 500); tone(196, 0.3, 'triangle', 0.16, 147); break;
    case 'switch': tone(440, 0.08, 'square', 0.1); tone(330, 0.14, 'square', 0.1, null, 0.08); break;
    case 'portal': tone(392, 0.28, 'sine', 0.18, 1318); break;
    case 'gust': noiseBurst(0.3, 0.16, 2600); tone(523, 0.22, 'sine', 0.1, 1046); break;
    case 'torch': noiseBurst(0.25, 0.12, 1800); tone(659, 0.2, 'sine', 0.12); break;
    case 'shrine': [523, 659, 784].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, null, i * 0.1)); break;
    case 'trap': tone(880, 0.2, 'sawtooth', 0.14, 220); noiseBurst(0.15, 0.16, 900); break;
    case 'crack': noiseBurst(0.18, 0.22, 700); break;
    case 'caught': tone(311, 0.35, 'sawtooth', 0.16, 155); break;
    case 'inkshift': noiseBurst(0.5, 0.24, 420); tone(98, 0.5, 'triangle', 0.22, 73); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.2, null, i * 0.11)); break;
    case 'fail': [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.18, null, i * 0.14)); break;
    case 'click': tone(660, 0.05, 'triangle', 0.1); break;
    default: break;
  }
}

const PAD_CHORDS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 196, 246.9]];
let chordAt = 0;

/** A slow original ambient pad, four chords, quiet enough to think over. */
export function startMusic() {
  if (musicTimer || !ensureCtx()) return;
  const playChord = () => {
    if (!audioSettings.music) return;
    for (const freq of PAD_CHORDS[chordAt % PAD_CHORDS.length]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.045, t0 + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.4);
      osc.connect(gain).connect(master);
      osc.start(t0);
      osc.stop(t0 + 4.5);
    }
    chordAt++;
  };
  playChord();
  musicTimer = setInterval(playChord, 4200);
}

export function pokeAudio() { ensureCtx(); }
