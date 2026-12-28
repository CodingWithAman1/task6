// Canvas 2D cinematic trailer renderer.
// Draws graded film stills with Ken Burns motion, transitions, weather/particle FX,
// anamorphic lens flare, subtle 35mm grain, letterbox framing, and kinetic title cards.

const imageCache = new Map();

export function loadSceneImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutQuad(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function hashParticle(i, seedOffset) {
  let x = Math.imul(i + seedOffset * 131, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

function drawTrackedText(ctx, text, x, y, trackingPx = 0) {
  // Complex shaping scripts (like Devanagari) must be drawn whole so matras and conjuncts stay joined.
  if (!trackingPx || trackingPx <= 0.5 || /[\u0900-\u0D7F]/.test(String(text || ''))) {
    ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  let totalWidth = 0;
  const widths = chars.map((ch) => {
    const w = ctx.measureText(ch).width;
    totalWidth += w;
    return w;
  });
  totalWidth += trackingPx * Math.max(0, chars.length - 1);
  let cursor = x - totalWidth / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

function drawCoverImage(ctx, img, w, h, scale, offsetX, offsetY, flip, focal = { x: 0.5, y: 0.5 }) {
  if (!img) {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasRatio = w / Math.max(1, h);

  let baseW;
  let baseH;
  if (imgRatio > canvasRatio) {
    baseH = h;
    baseW = h * imgRatio;
  } else {
    baseW = w;
    baseH = w / imgRatio;
  }

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const dx = (w - drawW) * focal.x + offsetX * w;
  const dy = (h - drawH) * focal.y + offsetY * h;

  ctx.save();
  if (flip) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawWeatherFx(ctx, fx, density, w, h, timeSec, seedInt) {
  const countScale = Math.max(0.5, Math.min(1.5, density || 1));

  if (fx === 'rain') {
    const count = Math.round(90 * countScale);
    ctx.save();
    ctx.strokeStyle = 'rgba(215, 232, 250, 0.34)';
    ctx.lineWidth = Math.max(1, w / 920);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = hashParticle(i, seedInt);
      const ry = hashParticle(i + 500, seedInt);
      const speed = 1.15 + hashParticle(i + 900, seedInt) * 0.9;
      const x = ((rx * 1.25 - timeSec * 0.16 * speed) % 1.25 + 1.25) % 1.25 * w - w * 0.1;
      const y = ((ry + timeSec * 1.45 * speed) % 1.15) * h - h * 0.08;
      const len = (18 + hashParticle(i + 1200, seedInt) * 26) * (h / 480);
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.18, y + len);
    }
    ctx.stroke();
    ctx.restore();
  } else if (fx === 'snow') {
    const count = Math.round(65 * countScale);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const rx = hashParticle(i, seedInt);
      const ry = hashParticle(i + 400, seedInt);
      const speed = 0.08 + hashParticle(i + 800, seedInt) * 0.14;
      const drift = Math.sin(timeSec * 0.9 + i) * 0.025;
      const x = ((rx + drift) % 1 + 1) % 1 * w;
      const y = ((ry + timeSec * speed) % 1.08) * h - h * 0.04;
      const r = (1.1 + hashParticle(i + 1200, seedInt) * 2.5) * (h / 480);
      ctx.fillStyle = `rgba(245, 248, 255, ${0.28 + hashParticle(i + 1600, seedInt) * 0.45})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (fx === 'embers') {
    const count = Math.round(38 * countScale);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < count; i++) {
      const rx = hashParticle(i, seedInt);
      const ry = hashParticle(i + 300, seedInt);
      const speed = 0.12 + hashParticle(i + 700, seedInt) * 0.22;
      const x = ((rx + Math.sin(timeSec * 1.4 + i * 2) * 0.04) % 1 + 1) % 1 * w;
      const y = ((ry - timeSec * speed) % 1 + 1) % 1 * h;
      const r = (1.4 + hashParticle(i + 1100, seedInt) * 2.8) * (h / 480);
      const alpha = 0.35 + 0.45 * Math.sin(timeSec * 3.5 + i);
      ctx.fillStyle = `rgba(255, 168, 72, ${Math.max(0.1, alpha)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (fx === 'dust') {
    const count = Math.round(42 * countScale);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < count; i++) {
      const rx = hashParticle(i, seedInt);
      const ry = hashParticle(i + 350, seedInt);
      const x = ((rx + Math.sin(timeSec * 0.35 + i) * 0.03) % 1 + 1) % 1 * w;
      const y = ((ry + Math.cos(timeSec * 0.25 + i * 1.7) * 0.025) % 1 + 1) % 1 * h;
      const r = (0.9 + hashParticle(i + 1000, seedInt) * 2.2) * (h / 480);
      ctx.fillStyle = `rgba(255, 238, 200, ${0.14 + hashParticle(i + 1300, seedInt) * 0.24})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (fx === 'fog') {
    ctx.save();
    const drift1 = Math.sin(timeSec * 0.35) * w * 0.08;
    const grad = ctx.createRadialGradient(w * 0.35 + drift1, h * 0.72, w * 0.05, w * 0.5 + drift1, h * 0.7, w * 0.72);
    grad.addColorStop(0, 'rgba(220, 230, 232, 0.16)');
    grad.addColorStop(1, 'rgba(220, 230, 232, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (fx === 'scratches') {
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 232, 210, 0.18)';
    ctx.lineWidth = 1;
    const frameIdx = Math.floor(timeSec * 12);
    if (hashParticle(frameIdx, seedInt) > 0.45) {
      const sx = hashParticle(frameIdx + 17, seedInt) * w;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + (hashParticle(frameIdx + 33, seedInt) - 0.5) * 8, h);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawLensFlare(ctx, w, h, progress, color) {
  const x = w * (0.15 + progress * 0.75);
  const y = h * 0.26;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const grad = ctx.createRadialGradient(x, y, 2, x, y, w * 0.32);
  grad.addColorStop(0, 'rgba(255, 245, 220, 0.24)');
  grad.addColorStop(0.3, color || 'rgba(255, 190, 120, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle anamorphic streak
  const streak = ctx.createLinearGradient(0, y, w, y);
  streak.addColorStop(0, 'rgba(255,255,255,0)');
  streak.addColorStop(0.5, 'rgba(255, 225, 175, 0.14)');
  streak.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, y - h * 0.012, w, h * 0.024);
  ctx.restore();
}

function drawGrainAndVignette(ctx, w, h, grade, timeSec, seedInt) {
  // Soft cinematic vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(0,0,0,${grade.vignette})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Lightweight film grain speckle
  const grainAmt = grade.grain || 0.06;
  const dots = Math.round(650 * grainAmt * 8);
  const frameSeed = seedInt + Math.floor(timeSec * 18) * 37;
  ctx.save();
  for (let i = 0; i < dots; i++) {
    const gx = hashParticle(i, frameSeed) * w;
    const gy = hashParticle(i + 999, frameSeed) * h;
    const bright = hashParticle(i + 2222, frameSeed) > 0.5;
    ctx.fillStyle = bright ? `rgba(255,255,255,${grainAmt * 0.55})` : `rgba(0,0,0,${grainAmt * 0.55})`;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }
  ctx.restore();
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawTitleTypography(ctx, w, h, shot, localT, shotDur, trailer, isStaticPoster = false) {
  const { overlay, isTitleShot } = shot;
  const { grade, titleStyle, titleAnimation } = trailer;
  const delay = isStaticPoster ? 0 : overlay.delay || 0.15;
  const t = isStaticPoster ? 1 : localT - delay;
  if (t < 0 && !isStaticPoster) return;

  const enterDur = 0.55;
  const exitDur = 0.35;
  const enter = isStaticPoster ? 1 : easeOutCubic(t / enterDur);
  const exit = isStaticPoster ? 1 : Math.min(1, Math.max(0, (shotDur - localT) / exitDur));
  const alpha = enter * exit;
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let translateY = 0;
  let textScale = 1;
  let trackingBonus = 0;
  if (!isStaticPoster) {
    if (titleAnimation === 'fade-rise') translateY = (1 - enter) * h * 0.05;
    else if (titleAnimation === 'zoom-settle') textScale = 1.18 - enter * 0.18;
    else if (titleAnimation === 'letter-expand') trackingBonus = (1 - enter) * 14;
    else if (titleAnimation === 'flash-slam') textScale = enter < 0.35 ? 1.4 - enter * 1.15 : 1;
  }

  ctx.translate(w / 2, h / 2 + translateY);
  ctx.scale(textScale, textScale);
  ctx.globalAlpha = alpha;

  if (isTitleShot || isStaticPoster) {
    const baseText = titleStyle.uppercase ? overlay.mainText.toUpperCase() : overlay.mainText;
    const maxW = w * 0.78;
    let fontSize = Math.round(h * (isStaticPoster ? 0.125 : 0.12));
    if (baseText.length > 22) fontSize = Math.round(h * 0.09);
    if (baseText.length > 32) fontSize = Math.round(h * 0.072);

    ctx.font = `${titleStyle.weight} ${fontSize}px ${titleStyle.fontFamily}`;
    const lines = wrapLines(ctx, baseText, maxW);
    const tracking = fontSize * titleStyle.tracking * 0.38 + trackingBonus;

    // Subtle dark halo for legibility on bright stills
    ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
    ctx.shadowBlur = Math.round(h * 0.045);
    ctx.shadowOffsetY = 2;

    if (overlay.topText && !isStaticPoster) {
      ctx.font = `500 ${Math.max(10, Math.round(h * 0.03))}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = grade.accent;
      drawTrackedText(ctx, overlay.topText, 0, -fontSize * lines.length * 0.68 - h * 0.06, w * 0.004);
    }

    ctx.font = `${titleStyle.weight} ${fontSize}px ${titleStyle.fontFamily}`;
    ctx.fillStyle = grade.text;
    const lineHeight = fontSize * 1.12;
    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, i) => {
      drawTrackedText(ctx, line, 0, startY + i * lineHeight, lines.length > 1 ? tracking * 0.5 : tracking);
    });

    // Hairline cinematic rule under title
    const ruleW = Math.min(w * 0.24, w * 0.1 + enter * w * 0.14);
    const ruleY = startY + (lines.length - 1) * lineHeight + fontSize * 0.72;
    ctx.shadowBlur = 0;
    ctx.fillStyle = grade.accent;
    ctx.fillRect(-ruleW / 2, ruleY, ruleW, Math.max(1, h * 0.004));

    if (overlay.bottomText && !isStaticPoster) {
      ctx.shadowBlur = 10;
      ctx.font = `500 ${Math.max(9, Math.round(h * 0.027))}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(245, 242, 234, 0.82)';
      drawTrackedText(ctx, overlay.bottomText, 0, ruleY + h * 0.055, w * 0.003);
    }
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.round(h * 0.035);
    const hasMain = Boolean(overlay.mainText);
    const topSize = Math.max(11, Math.round(h * (hasMain ? 0.033 : 0.044)));
    ctx.font = `600 ${topSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = hasMain ? grade.accent : grade.text;
    drawTrackedText(ctx, overlay.topText, 0, hasMain ? -h * 0.052 : 0, w * 0.0042 + trackingBonus * 0.4);

    if (hasMain) {
      const mainSize = Math.max(13, Math.round(h * 0.052));
      ctx.font = `500 ${mainSize}px ${titleStyle.fontFamily}`;
      ctx.fillStyle = grade.text;
      const lines = wrapLines(ctx, overlay.mainText, w * 0.78);
      const startY = h * 0.035;
      lines.slice(0, 2).forEach((line, idx) => {
        drawTrackedText(ctx, line, 0, startY + idx * mainSize * 1.18, overlay.kind === 'cast' ? w * 0.003 : 0);
      });
    }
  }

  ctx.restore();
}

function drawLetterboxBars(ctx, w, h, ratio) {
  const targetH = w / Math.max(1.78, ratio || 2.2);
  const bar = Math.max(0, Math.round((h - targetH) / 2));
  if (bar > 0) {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  }
}

export function renderTrailerFrame(ctx, w, h, movie, trailer, imagesBySrc, timeSec) {
  const { grade, shots, fx, fxDensity, lightningTimes, letterbox } = trailer;
  const seedInt = parseInt(trailer.seedHex || '1234', 16) || 1234;
  const clampedT = Math.max(0, Math.min(trailer.duration, timeSec));

  let shot = shots[shots.length - 1];
  for (let i = 0; i < shots.length; i++) {
    if (clampedT >= shots[i].start && clampedT < shots[i].end) {
      shot = shots[i];
      break;
    }
  }

  const localT = clampedT - shot.start;
  const shotDur = Math.max(0.1, shot.end - shot.start);
  const progress = easeInOutQuad(localT / shotDur);

  const cam = shot.camera;
  const scale = cam.startScale + (cam.endScale - cam.startScale) * progress;
  let ox = cam.startX + (cam.endX - cam.startX) * progress;
  let oy = cam.startY + (cam.endY - cam.startY) * progress;

  // Subtle handheld shake on high-energy shots
  if (shot.shake) {
    ox += Math.sin(clampedT * 27) * 0.0035;
    oy += Math.cos(clampedT * 31) * 0.0028;
  }

  // Whip pan transition offset at start of shot
  const transDur = shot.transitionDuration || 0.3;
  const inTrans = localT < transDur;
  const transP = inTrans ? easeOutCubic(localT / transDur) : 1;
  if (inTrans && (shot.transitionIn === 'whip-left' || shot.transitionIn === 'whip-right')) {
    const dir = shot.transitionIn === 'whip-left' ? 1 : -1;
    ox += dir * (1 - transP) * 0.28;
  }

  const zoomPunch = inTrans && shot.transitionIn === 'zoom-punch' ? (1 - transP) * 0.16 : 0;

  ctx.save();
  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, w, h);

  // Color-graded video frame
  ctx.save();
  ctx.filter = `brightness(${grade.brightness}) contrast(${grade.contrast}) saturate(${grade.saturate}) sepia(${grade.sepia}) hue-rotate(${grade.hueRotate}deg)`;
  const img = imagesBySrc[shot.scene.src];
  drawCoverImage(ctx, img, w, h, scale + zoomPunch, ox, oy, shot.flip, shot.scene.focal);
  ctx.restore();

  // Grade tint & subtle warm/cool atmospheric wash
  ctx.fillStyle = grade.tint;
  ctx.fillRect(0, 0, w, h);

  if (shot.isTitleShot) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, 0, w, h);
  }

  // Cross-dissolve previous shot briefly on transition
  if (inTrans && shot.transitionIn === 'cross-dissolve' && shot.index > 0) {
    const prevShot = shots[shot.index - 1];
    const prevImg = imagesBySrc[prevShot.scene.src];
    if (prevImg) {
      ctx.save();
      ctx.globalAlpha = 1 - transP;
      ctx.filter = `brightness(${grade.brightness}) contrast(${grade.contrast}) saturate(${grade.saturate})`;
      drawCoverImage(ctx, prevImg, w, h, prevShot.camera.endScale, prevShot.camera.endX, prevShot.camera.endY, prevShot.flip, prevShot.scene.focal);
      ctx.restore();
    }
  }

  if (shot.flare) {
    drawLensFlare(ctx, w, h, progress, grade.warmGlow);
  }

  drawWeatherFx(ctx, fx, fxDensity, w, h, clampedT, seedInt);

  // Synced lightning flashes
  if (lightningTimes && lightningTimes.length) {
    for (const lt of lightningTimes) {
      const dist = Math.abs(clampedT - lt);
      if (dist < 0.14) {
        ctx.fillStyle = `rgba(225, 240, 255, ${(1 - dist / 0.14) * 0.42})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  drawGrainAndVignette(ctx, w, h, grade, clampedT, seedInt);

  // Transition flashes / dip to black
  if (inTrans && shot.transitionIn === 'dip-black') {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - transP})`;
    ctx.fillRect(0, 0, w, h);
  } else if (inTrans && shot.transitionIn === 'flash-cut') {
    ctx.fillStyle = `rgba(255, 250, 240, ${(1 - transP) * 0.85})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Final fade out to black
  if (clampedT > trailer.duration - 0.5) {
    const fadeOut = (clampedT - (trailer.duration - 0.5)) / 0.5;
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, fadeOut)})`;
    ctx.fillRect(0, 0, w, h);
  }

  drawTitleTypography(ctx, w, h, shot, localT, shotDur, trailer, false);
  drawLetterboxBars(ctx, w, h, letterbox);
  ctx.restore();
}

export function renderPosterFrame(ctx, w, h, movie, img) {
  const { trailer } = movie;
  const { grade, posterScene, posterFlip, letterbox } = trailer;
  const seedInt = parseInt(trailer.seedHex || '1234', 16) || 1234;

  ctx.save();
  ctx.fillStyle = '#0c0c0b';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.filter = `brightness(${(grade.brightness * 0.86).toFixed(2)}) contrast(${grade.contrast}) saturate(${grade.saturate}) sepia(${grade.sepia}) hue-rotate(${grade.hueRotate}deg)`;
  drawCoverImage(ctx, img, w, h, 1.06, 0, 0, posterFlip, posterScene.focal);
  ctx.restore();

  ctx.fillStyle = grade.tint;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark center gradient so rendered movie title pops effortlessly
  const centerShade = ctx.createRadialGradient(w / 2, h / 2, w * 0.04, w / 2, h / 2, w * 0.55);
  centerShade.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  centerShade.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = centerShade;
  ctx.fillRect(0, 0, w, h);

  drawGrainAndVignette(ctx, w, h, grade, 1.2, seedInt);

  const titleShot = trailer.shots[trailer.shots.length - 1];
  drawTitleTypography(ctx, w, h, titleShot, 1, 2, trailer, true);
  drawLetterboxBars(ctx, w, h, letterbox);
  ctx.restore();
}
