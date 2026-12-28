// Web Audio API player for trailer blueprints.
// Plays synchronized chords, rhythmic pulse, melody motif, braams, risers,
// whooshes, thunder rumbles, and ambient rain right in the browser.

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx, seconds = 3) {
  const sampleRate = ctx.sampleRate;
  const len = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 918273;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}

export class TrailerAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.activeSources = [];
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.noiseBuffer = createNoiseBuffer(this.ctx, 4);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  stop() {
    for (const node of this.activeSources) {
      try {
        node.stop();
      } catch {
        // node may already have finished
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
  }

  track(node) {
    this.activeSources.push(node);
    return node;
  }

  play(trailer, offsetSec = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stop();

    const now = ctx.currentTime + 0.02;
    const { audio, duration } = trailer;
    const endAt = now + Math.max(0.1, duration - offsetSec);

    if (audio.rainBed) {
      const rain = this.track(ctx.createBufferSource());
      rain.buffer = this.noiseBuffer;
      rain.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.35);
      g.gain.setValueAtTime(0.075, Math.max(now + 0.4, endAt - 0.5));
      g.gain.linearRampToValueAtTime(0.001, endAt);
      rain.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      rain.start(now);
      rain.stop(endAt + 0.05);
    }

    // Lush chord pads
    for (const chord of audio.chords) {
      if (chord.end <= offsetSec) continue;
      const start = Math.max(0, chord.start - offsetSec);
      const end = chord.end - offsetSec;
      const t0 = now + start;
      const t1 = now + end;
      for (const midi of chord.notes) {
        const osc = this.track(ctx.createOscillator());
        const osc2 = this.track(ctx.createOscillator());
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc2.type = 'sawtooth';
        const hz = midiToHz(midi);
        osc.frequency.value = hz;
        osc2.frequency.value = hz * 1.004;
        filter.type = 'lowpass';
        filter.frequency.value = 620;
        const fade = Math.min(0.45, (t1 - t0) * 0.3);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.055, t0 + fade);
        g.gain.setValueAtTime(0.055, Math.max(t0 + fade, t1 - fade));
        g.gain.linearRampToValueAtTime(0.0001, t1);
        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(g);
        g.connect(this.master);
        osc.start(t0);
        osc2.start(t0);
        osc.stop(t1 + 0.04);
        osc2.stop(t1 + 0.04);
      }
    }

    // Rhythmic pulse (taiko / heartbeat / synth pulse)
    const beatDur = 60 / audio.bpm;
    const step = audio.style === 'taiko-drive' || audio.style === 'synth-pulse' ? beatDur * 0.5 : beatDur;
    const rootHz = midiToHz(audio.rootMidi - 12);
    for (let t = 0.2; t < duration - 0.55; t += step) {
      if (t < offsetSec) continue;
      const t0 = now + (t - offsetSec);
      const heavy = Math.round(t / step) % 2 === 0;
      const osc = this.track(ctx.createOscillator());
      const g = this.track(ctx.createGain());
      osc.type = audio.style === 'synth-pulse' ? 'sawtooth' : 'sine';
      if (audio.style === 'synth-pulse') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(480, t0);
        filter.frequency.exponentialRampToValueAtTime(110, t0 + 0.18);
        osc.frequency.setValueAtTime(rootHz * 2, t0);
        g.gain.setValueAtTime(heavy ? 0.12 : 0.065, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        osc.connect(filter);
        filter.connect(g);
      } else {
        osc.frequency.setValueAtTime(heavy ? 95 : 130, t0);
        osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.16);
        const amp = audio.style === 'ambient-swell' ? 0.08 : heavy ? 0.28 : 0.14;
        g.gain.setValueAtTime(amp, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
        osc.connect(g);
      }
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    }

    // Melodic motif notes
    for (const note of audio.melody) {
      if (note.time + note.duration <= offsetSec) continue;
      const t0 = now + Math.max(0, note.time - offsetSec);
      const dur = note.duration;
      const osc = this.track(ctx.createOscillator());
      const g = this.track(ctx.createGain());
      osc.type = audio.style === 'synth-pulse' ? 'triangle' : 'sine';
      osc.frequency.value = midiToHz(note.midi);
      const amp = note.velocity * 0.14;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.18, dur));
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + Math.max(0.22, dur + 0.05));
    }

    // Trailer SFX events
    for (const ev of audio.sfx) {
      if (ev.time < offsetSec - 0.15) continue;
      const t0 = now + Math.max(0, ev.time - offsetSec);
      if (ev.type === 'braam') {
        this.scheduleBraam(ctx, t0, audio.rootMidi, ev.intensity);
      } else if (ev.type === 'riser') {
        this.scheduleRiser(ctx, t0, ev.duration || 1.6, ev.intensity);
      } else if (ev.type === 'whoosh') {
        this.scheduleWhoosh(ctx, t0, ev.intensity);
      } else if (ev.type === 'thunder') {
        this.scheduleThunder(ctx, t0, ev.intensity);
      } else if (ev.type === 'shimmer') {
        this.scheduleShimmer(ctx, t0, Math.max(0.5, endAt - t0), audio.rootMidi);
      }
    }
  }

  scheduleBraam(ctx, t0, rootMidi, intensity = 0.9) {
    const baseHz = midiToHz(rootMidi - 12);
    const osc = this.track(ctx.createOscillator());
    const sub = this.track(ctx.createOscillator());
    const filter = ctx.createBiquadFilter();
    const g = this.track(ctx.createGain());

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseHz, t0);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(baseHz * 0.5, t0);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t0);
    filter.frequency.exponentialRampToValueAtTime(95, t0 + 1.35);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.32 * intensity, t0 + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t0);
    sub.start(t0);
    osc.stop(t0 + 1.55);
    sub.stop(t0 + 1.55);
  }

  scheduleRiser(ctx, t0, dur, intensity = 0.8) {
    const noise = this.track(ctx.createBufferSource());
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(160, t0);
    filter.frequency.exponentialRampToValueAtTime(2200, t0 + dur);
    filter.Q.value = 2.2;

    const osc = this.track(ctx.createOscillator());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85, t0);
    osc.frequency.exponentialRampToValueAtTime(520, t0 + dur);

    const g = this.track(ctx.createGain());
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.2 * intensity, t0 + dur * 0.94);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur + 0.04);

    noise.connect(filter);
    filter.connect(g);
    osc.connect(g);
    g.connect(this.master);
    noise.start(t0);
    osc.start(t0);
    noise.stop(t0 + dur + 0.06);
    osc.stop(t0 + dur + 0.06);
  }

  scheduleWhoosh(ctx, t0, intensity = 0.65) {
    const noise = this.track(ctx.createBufferSource());
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(260, t0);
    filter.frequency.exponentialRampToValueAtTime(1200, t0 + 0.22);
    filter.frequency.exponentialRampToValueAtTime(220, t0 + 0.45);
    filter.Q.value = 1.4;

    const g = this.track(ctx.createGain());
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.22 * intensity, t0 + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    noise.start(t0);
    noise.stop(t0 + 0.48);
  }

  scheduleThunder(ctx, t0, intensity = 0.7) {
    const noise = this.track(ctx.createBufferSource());
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, t0);
    filter.frequency.exponentialRampToValueAtTime(70, t0 + 1.8);

    const g = this.track(ctx.createGain());
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.45 * intensity, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    noise.start(t0);
    noise.stop(t0 + 1.95);
  }

  scheduleShimmer(ctx, t0, dur, rootMidi) {
    const notes = [rootMidi + 24, rootMidi + 31, rootMidi + 36];
    for (const midi of notes) {
      const osc = this.track(ctx.createOscillator());
      const g = this.track(ctx.createGain());
      osc.type = 'sine';
      osc.frequency.value = midiToHz(midi);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.04, t0 + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }
  }
}

export const sharedAudioEngine = new TrailerAudioEngine();
