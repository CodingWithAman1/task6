// Builds a deterministic trailer timeline + musical score blueprint for one movie.
// Both the browser canvas player and the server-side FFmpeg/WAV exporter read this
// same structure so live preview and downloaded MP4 stay in sync.

const COLOR_GRADES = [
  {
    id: 'teal-orange',
    brightness: 0.92,
    contrast: 1.18,
    saturate: 1.16,
    sepia: 0.06,
    hueRotate: -4,
    tint: 'rgba(18, 52, 68, 0.22)',
    warmGlow: 'rgba(240, 148, 62, 0.16)',
    vignette: 0.58,
    grain: 0.075,
    accent: '#f5a64a',
    text: '#f8f5ee',
    ffmpegEq: 'eq=brightness=-0.04:contrast=1.18:saturation=1.16',
    ffmpegBalance: 'colorbalance=rs=-0.06:gs=0.01:bs=0.08:rh=0.09:gh=0.02:bh=-0.07',
  },
  {
    id: 'noir-mono',
    brightness: 0.94,
    contrast: 1.32,
    saturate: 0.06,
    sepia: 0.04,
    hueRotate: 0,
    tint: 'rgba(12, 14, 18, 0.18)',
    warmGlow: 'rgba(235, 232, 224, 0.08)',
    vignette: 0.72,
    grain: 0.11,
    accent: '#e5e0d5',
    text: '#f6f5f0',
    ffmpegEq: 'eq=brightness=-0.03:contrast=1.32:saturation=0.08',
    ffmpegBalance: 'colorbalance=rs=0.01:gs=0.01:bs=0.01',
  },
  {
    id: 'sepia-dust',
    brightness: 0.95,
    contrast: 1.14,
    saturate: 0.92,
    sepia: 0.34,
    hueRotate: -6,
    tint: 'rgba(84, 46, 18, 0.2)',
    warmGlow: 'rgba(255, 196, 108, 0.16)',
    vignette: 0.55,
    grain: 0.09,
    accent: '#f2c078',
    text: '#fff7e8',
    ffmpegEq: 'eq=brightness=-0.02:contrast=1.14:saturation=0.88',
    ffmpegBalance: 'colorbalance=rs=0.08:gs=0.03:bs=-0.09:rh=0.09:gh=0.02:bh=-0.08',
  },
  {
    id: 'neon-cyan',
    brightness: 0.88,
    contrast: 1.24,
    saturate: 1.28,
    sepia: 0,
    hueRotate: 8,
    tint: 'rgba(14, 46, 68, 0.28)',
    warmGlow: 'rgba(255, 102, 146, 0.14)',
    vignette: 0.62,
    grain: 0.07,
    accent: '#5ce1e6',
    text: '#f0faff',
    ffmpegEq: 'eq=brightness=-0.06:contrast=1.24:saturation=1.25',
    ffmpegBalance: 'colorbalance=rs=-0.08:gs=0.04:bs=0.12:rh=0.06:gh=-0.02:bh=0.09',
  },
  {
    id: 'cold-steel',
    brightness: 0.9,
    contrast: 1.22,
    saturate: 0.68,
    sepia: 0,
    hueRotate: 6,
    tint: 'rgba(24, 38, 52, 0.28)',
    warmGlow: 'rgba(162, 198, 224, 0.1)',
    vignette: 0.66,
    grain: 0.085,
    accent: '#9cc4e4',
    text: '#eef3f8',
    ffmpegEq: 'eq=brightness=-0.05:contrast=1.22:saturation=0.68',
    ffmpegBalance: 'colorbalance=rs=-0.07:gs=0.00:bs=0.09',
  },
  {
    id: 'golden-35mm',
    brightness: 0.98,
    contrast: 1.1,
    saturate: 1.12,
    sepia: 0.14,
    hueRotate: -2,
    tint: 'rgba(62, 34, 16, 0.14)',
    warmGlow: 'rgba(255, 192, 118, 0.18)',
    vignette: 0.46,
    grain: 0.07,
    accent: '#ffd089',
    text: '#fff9f0',
    ffmpegEq: 'eq=brightness=0.0:contrast=1.10:saturation=1.12',
    ffmpegBalance: 'colorbalance=rs=0.06:gs=0.02:bs=-0.05:rh=0.07:gh=0.03:bh=-0.04',
  },
  {
    id: 'emerald-mist',
    brightness: 0.87,
    contrast: 1.2,
    saturate: 0.82,
    sepia: 0.06,
    hueRotate: 14,
    tint: 'rgba(16, 44, 36, 0.28)',
    warmGlow: 'rgba(130, 198, 168, 0.1)',
    vignette: 0.68,
    grain: 0.09,
    accent: '#8cd4b5',
    text: '#f1f7f4',
    ffmpegEq: 'eq=brightness=-0.06:contrast=1.20:saturation=0.82',
    ffmpegBalance: 'colorbalance=rs=-0.05:gs=0.07:bs=0.01',
  },
  {
    id: 'rose-dusk',
    brightness: 0.96,
    contrast: 1.08,
    saturate: 1.14,
    sepia: 0.1,
    hueRotate: -10,
    tint: 'rgba(66, 26, 44, 0.18)',
    warmGlow: 'rgba(255, 168, 148, 0.16)',
    vignette: 0.48,
    grain: 0.065,
    accent: '#f7a79a',
    text: '#fff5f3',
    ffmpegEq: 'eq=brightness=-0.01:contrast=1.08:saturation=1.12',
    ffmpegBalance: 'colorbalance=rs=0.07:gs=-0.01:bs=0.03:rh=0.06:gh=0.01:bh=-0.01',
  },
];

const TITLE_STYLES = [
  { id: 'tracked-serif', fontFamily: 'Georgia, "Times New Roman", serif', weight: 600, tracking: 0.22, uppercase: true },
  { id: 'bold-cond', fontFamily: '"Trebuchet MS", "Arial Narrow", Arial, sans-serif', weight: 800, tracking: 0.12, uppercase: true },
  { id: 'editorial-light', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', weight: 300, tracking: 0.26, uppercase: true },
  { id: 'classic-serif', fontFamily: '"Palatino Linotype", Georgia, serif', weight: 700, tracking: 0.08, uppercase: false },
  { id: 'modern-heavy', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', weight: 800, tracking: 0.06, uppercase: true },
];

const TITLE_ANIMATIONS = ['fade-rise', 'zoom-settle', 'letter-expand', 'slide-mask', 'flash-slam'];
const TRANSITIONS = ['dip-black', 'cross-dissolve', 'flash-cut', 'whip-left', 'whip-right', 'zoom-punch'];
const LETTERBOX_RATIOS = [2.39, 2.2, 2.0, 1.85];

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

const GENRE_GRADE_PREFS = {
  noir: ['noir-mono', 'cold-steel', 'teal-orange'],
  scifi: ['neon-cyan', 'cold-steel', 'teal-orange'],
  action: ['teal-orange', 'cold-steel', 'sepia-dust'],
  thriller: ['cold-steel', 'emerald-mist', 'noir-mono'],
  horror: ['emerald-mist', 'cold-steel', 'noir-mono'],
  drama: ['golden-35mm', 'cold-steel', 'rose-dusk'],
  romance: ['rose-dusk', 'golden-35mm'],
  fantasy: ['emerald-mist', 'teal-orange', 'golden-35mm'],
  western: ['sepia-dust', 'golden-35mm'],
  mystery: ['cold-steel', 'noir-mono', 'emerald-mist'],
  comedy: ['golden-35mm', 'rose-dusk', 'teal-orange'],
  adventure: ['teal-orange', 'golden-35mm', 'sepia-dust'],
};

const GENRE_FX_PREFS = {
  noir: ['rain', 'fog', 'scratches'],
  scifi: ['dust', 'rain', 'embers'],
  action: ['embers', 'dust', 'rain'],
  thriller: ['rain', 'fog', 'dust'],
  horror: ['fog', 'rain', 'scratches', 'snow'],
  drama: ['dust', 'rain', 'fog'],
  romance: ['dust', 'rain', 'snow'],
  fantasy: ['embers', 'fog', 'snow', 'dust'],
  western: ['dust', 'embers'],
  mystery: ['fog', 'rain', 'snow'],
  comedy: ['dust'],
  adventure: ['dust', 'embers', 'snow', 'rain'],
};

const GENRE_MUSIC_PREFS = {
  noir: { scales: ['dorian', 'harmonicMinor'], roots: [45, 48, 50], bpm: [72, 92], styles: ['brushed-jazz', 'heartbeat'] },
  scifi: { scales: ['minor', 'lydian'], roots: [43, 45, 48], bpm: [96, 124], styles: ['synth-pulse', 'ambient-swell'] },
  action: { scales: ['phrygian', 'minor'], roots: [40, 43, 45], bpm: [118, 138], styles: ['taiko-drive', 'synth-pulse'] },
  thriller: { scales: ['phrygian', 'harmonicMinor'], roots: [41, 43, 46], bpm: [88, 114], styles: ['heartbeat', 'synth-pulse'] },
  horror: { scales: ['phrygian', 'harmonicMinor'], roots: [38, 40, 41], bpm: [68, 86], styles: ['ambient-swell', 'heartbeat'] },
  drama: { scales: ['minor', 'dorian', 'major'], roots: [48, 50, 53], bpm: [68, 88], styles: ['piano-arpeggio', 'ambient-swell'] },
  romance: { scales: ['major', 'lydian'], roots: [50, 53, 55], bpm: [74, 94], styles: ['piano-arpeggio', 'ambient-swell'] },
  fantasy: { scales: ['dorian', 'lydian', 'minor'], roots: [45, 48, 50], bpm: [86, 112], styles: ['taiko-drive', 'piano-arpeggio'] },
  western: { scales: ['dorian', 'minor'], roots: [40, 43, 45], bpm: [76, 98], styles: ['heartbeat', 'taiko-drive'] },
  mystery: { scales: ['minor', 'harmonicMinor'], roots: [43, 45, 48], bpm: [76, 96], styles: ['piano-arpeggio', 'heartbeat'] },
  comedy: { scales: ['major', 'lydian'], roots: [52, 55, 57], bpm: [104, 128], styles: ['brushed-jazz', 'piano-arpeggio'] },
  adventure: { scales: ['major', 'dorian', 'minor'], roots: [45, 48, 50], bpm: [104, 126], styles: ['taiko-drive', 'piano-arpeggio'] },
};

function pickScenesForGenre(allScenes, genreMoods, rng, count) {
  if (!allScenes.length) return [];
  const scored = allScenes.map((scene) => {
    const overlap = scene.moods.filter((m) => genreMoods.includes(m)).length;
    // Small random jitter lets trailers surprise you while staying mostly on-mood
    return { scene, score: overlap * 2.2 + rng.float(0, 2.4) };
  });
  scored.sort((a, b) => b.score - a.score);
  const topPool = scored.slice(0, Math.min(scored.length, Math.max(count + 4, 8))).map((x) => x.scene);
  return rng.pickMany(topPool, count);
}

function makeCameraPath(rng, intensity = 1) {
  const modes = ['push-in', 'pull-out', 'pan-left', 'pan-right', 'drift-up', 'drift-down'];
  const mode = rng.pick(modes);
  const amount = rng.float(0.08, 0.17) * intensity;
  const pan = rng.float(0.03, 0.08) * intensity;

  switch (mode) {
    case 'push-in':
      return {
        mode,
        startScale: 1.04,
        endScale: 1.04 + amount,
        startX: rng.float(-0.02, 0.02),
        endX: rng.float(-0.03, 0.03),
        startY: rng.float(-0.015, 0.015),
        endY: rng.float(-0.02, 0.02),
      };
    case 'pull-out':
      return {
        mode,
        startScale: 1.06 + amount,
        endScale: 1.03,
        startX: rng.float(-0.02, 0.02),
        endX: 0,
        startY: rng.float(-0.015, 0.015),
        endY: 0,
      };
    case 'pan-left':
      return {
        mode,
        startScale: 1.12,
        endScale: 1.14 + amount * 0.4,
        startX: pan,
        endX: -pan,
        startY: rng.float(-0.015, 0.015),
        endY: rng.float(-0.015, 0.015),
      };
    case 'pan-right':
      return {
        mode,
        startScale: 1.12,
        endScale: 1.14 + amount * 0.4,
        startX: -pan,
        endX: pan,
        startY: rng.float(-0.015, 0.015),
        endY: rng.float(-0.015, 0.015),
      };
    case 'drift-up':
      return {
        mode,
        startScale: 1.12,
        endScale: 1.16,
        startX: 0,
        endX: rng.float(-0.02, 0.02),
        startY: pan * 0.85,
        endY: -pan * 0.85,
      };
    default:
      return {
        mode: 'drift-down',
        startScale: 1.12,
        endScale: 1.16,
        startX: 0,
        endX: rng.float(-0.02, 0.02),
        startY: -pan * 0.85,
        endY: pan * 0.85,
      };
  }
}

function buildAudioScore(genreId, duration, shotCuts, titleStart, fxType, rng) {
  const pref = GENRE_MUSIC_PREFS[genreId] || GENRE_MUSIC_PREFS.drama;
  const scaleName = rng.pick(pref.scales);
  const scale = SCALES[scaleName] || SCALES.minor;
  const rootMidi = rng.pick(pref.roots);
  const bpm = rng.int(pref.bpm[0], pref.bpm[1]);
  const style = rng.pick(pref.styles);

  // Pick a 4-chord progression from scale degrees
  const chordProgressions = [
    [0, 5, 3, 4],
    [0, 3, 5, 4],
    [0, 4, 5, 3],
    [0, 2, 5, 4],
    [0, 6, 5, 4],
  ];
  const progressionDegrees = rng.pick(chordProgressions);
  const chordDuration = duration / 4;
  const chords = progressionDegrees.map((deg, i) => {
    const note = (offset) => {
      const idx = deg + offset;
      const octave = Math.floor(idx / scale.length);
      return rootMidi + scale[idx % scale.length] + octave * 12;
    };
    return {
      start: Number((i * chordDuration).toFixed(3)),
      end: Number(((i + 1) * chordDuration).toFixed(3)),
      notes: [note(0), note(2), note(4)],
    };
  });

  // Short melodic motif anchored in the scale so every trailer has a distinct tune
  const beatDur = 60 / bpm;
  const motifSteps = Math.max(6, Math.floor((titleStart - 0.5) / (beatDur * 1.5)));
  const melody = [];
  let cursor = 0.45;
  for (let i = 0; i < motifSteps && cursor < titleStart - 0.2; i++) {
    const deg = rng.int(0, scale.length - 1);
    const octaveLift = rng.chance(0.35) ? 24 : 12;
    const midi = rootMidi + scale[deg] + octaveLift;
    const len = beatDur * rng.pick([0.75, 1, 1.5]);
    melody.push({
      time: Number(cursor.toFixed(3)),
      duration: Number(Math.min(len, duration - cursor).toFixed(3)),
      midi,
      velocity: Number(rng.float(0.38, 0.72).toFixed(2)),
    });
    cursor += beatDur * rng.pick([1, 1.5, 2]);
  }

  const sfx = [];
  // Opening deep hit
  sfx.push({ type: 'braam', time: 0.05, intensity: Number(rng.float(0.65, 0.9).toFixed(2)) });

  // Whoosh/thunder hits aligned with visual cuts
  for (let i = 1; i < shotCuts.length; i++) {
    const t = shotCuts[i];
    if (t < titleStart - 0.4) {
      sfx.push({ type: 'whoosh', time: Number(Math.max(0, t - 0.22).toFixed(3)), intensity: 0.7 });
      if ((fxType === 'rain' || fxType === 'fog' || genreId === 'horror' || genreId === 'noir') && rng.chance(0.55)) {
        sfx.push({ type: 'thunder', time: Number(t.toFixed(3)), intensity: Number(rng.float(0.45, 0.85).toFixed(2)) });
      }
    }
  }

  // Rising tension sweep right into the title card slam
  const riserStart = Math.max(1.2, titleStart - 1.85);
  sfx.push({
    type: 'riser',
    time: Number(riserStart.toFixed(3)),
    duration: Number((titleStart - riserStart).toFixed(3)),
    intensity: 0.85,
  });
  sfx.push({ type: 'braam', time: Number(titleStart.toFixed(3)), intensity: 1.0 });

  if (genreId === 'romance' || genreId === 'fantasy' || genreId === 'drama') {
    sfx.push({ type: 'shimmer', time: Number((titleStart + 0.12).toFixed(3)), intensity: 0.6 });
  }

  return {
    rootMidi,
    scaleName,
    scale,
    bpm,
    style,
    rainBed: fxType === 'rain',
    chords,
    melody,
    sfx,
  };
}

export function buildTrailerBlueprint({ movie, localeConfig, scenes, rng }) {
  const genreId = movie.genreId;
  const duration = Number(rng.float(7.8, 9.4).toFixed(2));

  // Pick 4 distinct scenes (3 main shots + 1 atmospheric backdrop for the title card)
  const chosenScenes = pickScenesForGenre(scenes, movie.genreMoods, rng, 4);

  const gradePrefs = GENRE_GRADE_PREFS[genreId] || ['teal-orange', 'golden-35mm'];
  const usePreferredGrade = rng.chance(0.72);
  const gradePool = usePreferredGrade
    ? COLOR_GRADES.filter((g) => gradePrefs.includes(g.id))
    : COLOR_GRADES;
  const grade = rng.pick(gradePool.length ? gradePool : COLOR_GRADES);

  const fxPool = GENRE_FX_PREFS[genreId] || ['dust'];
  const fx = rng.chance(0.78) ? rng.pick(fxPool) : rng.pick(['rain', 'snow', 'embers', 'dust', 'fog', 'scratches']);

  const titleStyle = rng.pick(TITLE_STYLES);
  const titleAnimation = rng.pick(TITLE_ANIMATIONS);
  const letterbox = rng.pick(LETTERBOX_RATIOS);

  // Split duration into 3 footage shots + 1 dramatic title card beat
  const s1End = Number(rng.float(1.9, 2.3).toFixed(2));
  const s2End = Number((s1End + rng.float(1.8, 2.2)).toFixed(2));
  const s3End = Number((s2End + rng.float(1.7, 2.1)).toFixed(2));
  const shotCuts = [0, s1End, s2End, s3End];

  const studioTemplate = rng.pick(localeConfig.trailer.studioTemplates);
  const studioCard = studioTemplate.replace('{studio}', movie.studio.toUpperCase());
  const releaseLine = rng.pick(localeConfig.trailer.releaseLines);
  const endingLine = rng.pick(localeConfig.trailer.endingLines);
  const castLine = movie.actors.slice(0, 2).map((a) => a.toUpperCase()).join('   ·   ');

  const shots = [
    {
      index: 0,
      scene: chosenScenes[0],
      start: 0,
      end: s1End,
      flip: rng.chance(0.45),
      camera: makeCameraPath(rng, 1.0),
      transitionIn: 'dip-black',
      transitionDuration: 0.45,
      flare: rng.chance(0.5),
      overlay: {
        kind: 'studio',
        topText: studioCard,
        mainText: '',
        delay: 0.25,
      },
    },
    {
      index: 1,
      scene: chosenScenes[1],
      start: s1End,
      end: s2End,
      flip: rng.chance(0.45),
      camera: makeCameraPath(rng, 1.15),
      transitionIn: rng.pick(TRANSITIONS),
      transitionDuration: Number(rng.float(0.28, 0.48).toFixed(2)),
      flare: rng.chance(0.45),
      overlay: {
        kind: 'tagline',
        topText: releaseLine,
        mainText: movie.tagline,
        delay: 0.18,
      },
    },
    {
      index: 2,
      scene: chosenScenes[2],
      start: s2End,
      end: s3End,
      flip: rng.chance(0.45),
      camera: makeCameraPath(rng, 1.3),
      transitionIn: rng.pick(TRANSITIONS),
      transitionDuration: Number(rng.float(0.24, 0.42).toFixed(2)),
      flare: rng.chance(0.55),
      shake: genreId === 'action' || genreId === 'horror' || rng.chance(0.25),
      overlay: {
        kind: 'cast',
        topText: localeConfig.trailer.starringLabel,
        mainText: castLine,
        delay: 0.15,
      },
    },
    {
      index: 3,
      scene: chosenScenes[3] || chosenScenes[0],
      start: s3End,
      end: duration,
      flip: rng.chance(0.45),
      camera: makeCameraPath(rng, 0.9),
      transitionIn: rng.pick(['flash-cut', 'dip-black', 'zoom-punch']),
      transitionDuration: 0.35,
      flare: true,
      isTitleShot: true,
      overlay: {
        kind: 'title',
        topText: `${localeConfig.trailer.directedByLabel} ${movie.director.toUpperCase()}`,
        mainText: movie.title,
        bottomText: `${endingLine}   ·   ${movie.certificate}`,
        delay: 0.12,
      },
    },
  ];

  // Freeze frame uses shot 1/2/3 backdrop with the movie title clearly rendered on top
  const posterScene = chosenScenes[rng.int(0, Math.min(2, chosenScenes.length - 1))];
  const lightning =
    (fx === 'rain' || fx === 'fog') && (genreId === 'horror' || genreId === 'noir' || genreId === 'thriller' || rng.chance(0.3));
  const lightningTimes = lightning
    ? [Number((s1End + rng.float(0.2, 0.9)).toFixed(2)), Number((s2End + rng.float(0.15, 0.8)).toFixed(2))]
    : [];

  const audio = buildAudioScore(genreId, duration, shotCuts, s3End, fx, rng);

  return {
    duration,
    seedHex: rng.int(1, 0xffffff).toString(16).padStart(6, '0'),
    letterbox,
    grade,
    fx,
    fxDensity: Number(rng.float(0.65, 1.25).toFixed(2)),
    lightningTimes,
    titleStyle,
    titleAnimation,
    posterScene,
    posterFlip: rng.chance(0.5),
    shots,
    audio,
  };
}
