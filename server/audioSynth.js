// Pure Node.js WAV synthesizer mirroring the browser Web Audio trailer score.
// Produces a 22.05 kHz mono 16-bit PCM WAV buffer for FFmpeg muxing.

const SAMPLE_RATE = 22050;

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Fast deterministic noise so exported audio stays reproducible per seed
function makeNoise(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

function addSample(buf, idx, value) {
  if (idx >= 0 && idx < buf.length) {
    buf[idx] += value;
  }
}

function renderPadChord(buf, start, end, notes, vol = 0.085) {
  const s0 = Math.floor(start * SAMPLE_RATE);
  const s1 = Math.min(buf.length, Math.floor(end * SAMPLE_RATE));
  const len = s1 - s0;
  if (len <= 0) return;
  const fade = Math.min(len * 0.25, SAMPLE_RATE * 0.45);
  const freqs = notes.map(midiToHz);

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = i < fade ? i / fade : i > len - fade ? (len - i) / fade : 1;
    let sum = 0;
    for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
      const f = freqs[fIdx];
      // Warm slightly detuned sine+triangle blend
      sum += Math.sin(2 * Math.PI * f * t) * 0.72 + Math.sin(2 * Math.PI * f * 1.004 * t) * 0.28;
    }
    addSample(buf, s0 + i, (sum / freqs.length) * env * vol);
  }
}

function renderMelodyNote(buf, time, duration, midi, velocity = 0.5) {
  const s0 = Math.floor(time * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  const freq = midiToHz(midi);
  const amp = velocity * 0.14;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.018);
    const decay = Math.exp(-t * 3.1);
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.75 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 * Math.exp(-t * 6) +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.07 * Math.exp(-t * 9);
    addSample(buf, s0 + i, wave * attack * decay * amp);
  }
}

function renderPulse(buf, duration, bpm, rootMidi, style) {
  const beatDur = 60 / bpm;
  const subStep = style === 'taiko-drive' || style === 'synth-pulse' ? beatDur * 0.5 : beatDur;
  const rootHz = midiToHz(rootMidi - 12);

  for (let t = 0.2; t < duration - 0.6; t += subStep) {
    const s0 = Math.floor(t * SAMPLE_RATE);
    const hitLen = Math.floor(0.24 * SAMPLE_RATE);
    const heavy = Math.round(t / subStep) % 2 === 0;
    const amp = style === 'ambient-swell' ? 0.06 : heavy ? 0.22 : 0.11;

    for (let i = 0; i < hitLen && s0 + i < buf.length; i++) {
      const lt = i / SAMPLE_RATE;
      const pitch = style === 'synth-pulse' ? rootHz * 2 : (heavy ? 76 : 112) * Math.exp(-lt * 18) + 38;
      const env = Math.exp(-lt * (style === 'synth-pulse' ? 9 : 14));
      addSample(buf, s0 + i, Math.sin(2 * Math.PI * pitch * lt) * env * amp);
    }
  }
}

function renderBraam(buf, time, intensity = 0.9, rootMidi = 40) {
  const s0 = Math.floor(time * SAMPLE_RATE);
  const len = Math.floor(1.45 * SAMPLE_RATE);
  const baseHz = midiToHz(rootMidi - 12);
  let lp = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.03) * Math.exp(-t * 2.1);
    const rawSaw = ((t * baseHz) % 1) * 2 - 1;
    const sub = Math.sin(2 * Math.PI * (baseHz * 0.5) * t);
    const fifth = Math.sin(2 * Math.PI * (baseHz * 1.5) * t) * 0.3;
    // Simple 1-pole low-pass sweep gives that movie trailer horn warmth
    const alpha = 0.04 + 0.14 * Math.exp(-t * 3.5);
    lp += (rawSaw - lp) * alpha;
    addSample(buf, s0 + i, (lp * 0.55 + sub * 0.65 + fifth) * env * intensity * 0.26);
  }
}

function renderRiser(buf, time, duration, intensity = 0.8, noise) {
  const s0 = Math.floor(time * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  let lp = 0;
  let phase = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const p = i / Math.max(1, len);
    const env = p * p * (1 - Math.max(0, (p - 0.96) * 25));
    const freq = 90 + p * p * 540;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const n = noise();
    const alpha = 0.02 + p * 0.25;
    lp += (n - lp) * alpha;
    addSample(buf, s0 + i, (Math.sin(phase) * 0.45 + lp * 0.65) * env * intensity * 0.18);
  }
}

function renderWhoosh(buf, time, intensity = 0.65, noise) {
  const s0 = Math.floor(time * SAMPLE_RATE);
  const len = Math.floor(0.45 * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const p = i / len;
    const env = Math.sin(p * Math.PI);
    const alpha = 0.03 + env * 0.22;
    lp += (noise() - lp) * alpha;
    addSample(buf, s0 + i, lp * env * intensity * 0.28);
  }
}

function renderThunder(buf, time, intensity = 0.7, noise) {
  const s0 = Math.floor(time * SAMPLE_RATE);
  const len = Math.floor(1.9 * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.04) * Math.exp(-t * 1.9);
    lp += (noise() - lp) * 0.045;
    addSample(buf, s0 + i, lp * env * intensity * 0.95);
  }
}

function renderRainBed(buf, noise) {
  let lp = 0;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = noise();
    lp += (x - lp) * 0.28;
    hp = 0.88 * (hp + lp - prev);
    prev = lp;
    const env = Math.min(1, i / (SAMPLE_RATE * 0.5), (buf.length - i) / (SAMPLE_RATE * 0.6));
    buf[i] += hp * 0.038 * env;
  }
}

export function synthesizeTrailerWav(trailer) {
  const totalSamples = Math.ceil(trailer.duration * SAMPLE_RATE);
  const floatBuf = new Float32Array(totalSamples);
  const seedInt = parseInt(trailer.seedHex || '1234', 16) || 1234;
  const noise = makeNoise(seedInt);
  const { audio } = trailer;

  if (audio.rainBed) {
    renderRainBed(floatBuf, noise);
  }

  for (const chord of audio.chords) {
    renderPadChord(floatBuf, chord.start, chord.end, chord.notes, 0.11);
  }

  renderPulse(floatBuf, trailer.duration, audio.bpm, audio.rootMidi, audio.style);

  for (const note of audio.melody) {
    renderMelodyNote(floatBuf, note.time, note.duration, note.midi, note.velocity);
  }

  for (const ev of audio.sfx) {
    if (ev.type === 'braam') renderBraam(floatBuf, ev.time, ev.intensity, audio.rootMidi);
    else if (ev.type === 'riser') renderRiser(floatBuf, ev.time, ev.duration || 1.6, ev.intensity, noise);
    else if (ev.type === 'whoosh') renderWhoosh(floatBuf, ev.time, ev.intensity, noise);
    else if (ev.type === 'thunder') renderThunder(floatBuf, ev.time, ev.intensity, noise);
    else if (ev.type === 'shimmer') {
      renderPadChord(floatBuf, ev.time, trailer.duration, [audio.rootMidi + 24, audio.rootMidi + 31], 0.06);
    }
  }

  // Smooth master fade-out + soft tanh limiter so nothing ever clips
  const fadeOutSamples = Math.floor(0.55 * SAMPLE_RATE);
  const headerSize = 44;
  const dataSize = totalSamples * 2;
  const wav = Buffer.alloc(headerSize + dataSize);

  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < totalSamples; i++) {
    let sample = floatBuf[i];
    if (i > totalSamples - fadeOutSamples) {
      sample *= (totalSamples - i) / fadeOutSamples;
    }
    const limited = Math.tanh(sample * 1.35);
    wav.writeInt16LE(Math.round(limited * 32767), headerSize + i * 2);
  }

  return wav;
}
