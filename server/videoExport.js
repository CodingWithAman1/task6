// Renders a real H.264/AAC MP4 trailer using ffmpeg-static from the exact same
// blueprint used by the browser player (plus our synthesized WAV soundtrack).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import { getSceneFilePath } from './scenes.js';
import { synthesizeTrailerWav } from './audioSynth.js';

function findSystemFont(candidates) {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const DEFAULT_FONT_PATH = findSystemFont([
  'C:/Windows/Fonts/arial.ttf',
  'C:/Windows/Fonts/segoeui.ttf',
  'C:/Windows/Fonts/georgia.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  '/System/Library/Fonts/Supplemental/Arial.ttf',
]);

const DEVANAGARI_FONT_PATH = findSystemFont([
  'C:/Windows/Fonts/Nirmala.ttc',
  'C:/Windows/Fonts/mangal.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf',
  '/usr/share/fonts/truetype/lohit-devanagari/Lohit-Devanagari.ttf',
]);

function pickFontForText(text) {
  if (/[\u0900-\u097F]/.test(String(text || '')) && DEVANAGARI_FONT_PATH) {
    return DEVANAGARI_FONT_PATH;
  }
  return DEFAULT_FONT_PATH;
}

// Escape text and paths for FFmpeg drawtext filter
function escapeFilterText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%')
    .replace(/\r?\n/g, ' ');
}

function escapeFontPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-500)}`));
    });
  });
}

function buildZoompanExpr(camera, frames) {
  const s0 = camera.startScale.toFixed(3);
  const s1 = camera.endScale.toFixed(3);
  const zExpr = `${s0}+(${s1}-${s0})*on/${frames}`;
  const xStart = (0.5 + camera.startX).toFixed(3);
  const xEnd = (0.5 + camera.endX).toFixed(3);
  const yStart = (0.5 + camera.startY).toFixed(3);
  const yEnd = (0.5 + camera.endY).toFixed(3);
  const xExpr = `(iw-iw/zoom)*(${xStart}+(${xEnd}-${xStart})*on/${frames})`;
  const yExpr = `(ih-ih/zoom)*(${yStart}+(${yEnd}-${yStart})*on/${frames})`;
  return { zExpr, xExpr, yExpr };
}

function buildOverlayDrawtext(overlay, dur, shotWidth, shotHeight, isTitleShot, colorHex) {
  const sampleText = `${overlay.topText || ''} ${overlay.mainText || ''} ${overlay.bottomText || ''}`;
  const fontPath = pickFontForText(sampleText);
  if (!fontPath) return '';
  const fontArg = `fontfile='${escapeFontPath(fontPath)}'`;
  const parts = [];
  const fade = `if(lt(t,0.35),t/0.35,if(gt(t,${(dur - 0.35).toFixed(2)}),(${dur.toFixed(2)}-t)/0.35,1))`;

  if (isTitleShot) {
    if (overlay.topText) {
      parts.push(
        `drawtext=${fontArg}:text='${escapeFilterText(overlay.topText)}':fontcolor=${colorHex}@0.85:fontsize=${Math.round(shotHeight * 0.036)}:x=(w-text_w)/2:y=${Math.round(shotHeight * 0.31)}:alpha='${fade}'`,
      );
    }
    const titleSize = Math.round(
      overlay.mainText.length > 26 ? shotHeight * 0.072 : overlay.mainText.length > 18 ? shotHeight * 0.088 : shotHeight * 0.11,
    );
    parts.push(
      `drawtext=${fontArg}:text='${escapeFilterText(overlay.mainText.toUpperCase())}':fontcolor=${colorHex}:fontsize=${titleSize}:x=(w-text_w)/2:y=(h-text_h)/2:shadowcolor=black@0.75:shadowx=2:shadowy=3:alpha='${fade}'`,
    );
    if (overlay.bottomText) {
      parts.push(
        `drawtext=${fontArg}:text='${escapeFilterText(overlay.bottomText)}':fontcolor=${colorHex}@0.75:fontsize=${Math.round(shotHeight * 0.03)}:x=(w-text_w)/2:y=${Math.round(shotHeight * 0.68)}:alpha='${fade}'`,
      );
    }
  } else {
    if (overlay.topText) {
      parts.push(
        `drawtext=${fontArg}:text='${escapeFilterText(overlay.topText)}':fontcolor=${colorHex}@0.92:fontsize=${Math.round(shotHeight * 0.04)}:x=(w-text_w)/2:y=${Math.round(shotHeight * (overlay.mainText ? 0.42 : 0.47))}:shadowcolor=black@0.7:shadowx=1:shadowy=2:alpha='${fade}'`,
      );
    }
    if (overlay.mainText) {
      parts.push(
        `drawtext=${fontArg}:text='${escapeFilterText(overlay.mainText)}':fontcolor=${colorHex}:fontsize=${Math.round(shotHeight * 0.048)}:x=(w-text_w)/2:y=${Math.round(shotHeight * 0.52)}:shadowcolor=black@0.7:shadowx=1:shadowy=2:alpha='${fade}'`,
      );
    }
  }

  return parts.join(',');
}

export function sanitizeFileName(title, fallbackIndex) {
  const cleaned = String(title || `movie-${fallbackIndex}`)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || `movie-${fallbackIndex}`;
}

export async function renderTrailerMp4(movie, { width = 854, height = 480, fps = 24 } = {}) {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary is unavailable');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-trailer-'));
  try {
    const { trailer } = movie;
    const wavPath = path.join(tmpDir, 'score.wav');
    fs.writeFileSync(wavPath, synthesizeTrailerWav(trailer));

    const barHeight = Math.max(0, Math.round((height - width / trailer.letterbox) / 2));
    const colorHex = trailer.grade.text || '#f8f5ee';

    const inputs = [];
    const filterChains = [];
    const concatRefs = [];

    for (let i = 0; i < trailer.shots.length; i++) {
      const shot = trailer.shots[i];
      const dur = Math.max(0.8, shot.end - shot.start);
      const frames = Math.max(12, Math.round(dur * fps));
      const scenePath = getSceneFilePath(shot.scene);
      inputs.push('-loop', '1', '-t', dur.toFixed(2), '-i', scenePath);

      const { zExpr, xExpr, yExpr } = buildZoompanExpr(shot.camera, frames);
      const upW = Math.round(width * 1.4);
      const upH = Math.round(height * 1.4);
      const filters = [
        `scale=${upW}:${upH}:force_original_aspect_ratio=increase`,
        `crop=${upW}:${upH}`,
      ];
      if (shot.flip) filters.push('hflip');
      filters.push(
        `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${width}x${height}:fps=${fps}`,
        trailer.grade.ffmpegEq,
        trailer.grade.ffmpegBalance,
        `vignette=PI/4`,
      );
      if (shot.isTitleShot) {
        filters.push(`eq=brightness=-0.16`);
      }
      if (barHeight > 0) {
        filters.push(`drawbox=x=0:y=0:w=iw:h=${barHeight}:color=black:t=fill`);
        filters.push(`drawbox=x=0:y=ih-${barHeight}:w=iw:h=${barHeight}:color=black:t=fill`);
      }
      const textFilter = buildOverlayDrawtext(shot.overlay, dur, width, height, shot.isTitleShot, colorHex);
      if (textFilter) filters.push(textFilter);
      filters.push(
        `fade=t=in:st=0:d=${i === 0 ? 0.35 : 0.16}`,
        `fade=t=out:st=${Math.max(0, dur - (i === trailer.shots.length - 1 ? 0.45 : 0.16)).toFixed(2)}:d=${i === trailer.shots.length - 1 ? 0.45 : 0.16}`,
        'format=yuv420p',
        'setsar=1',
      );

      filterChains.push(`[${i}:v]${filters.join(',')}[v${i}]`);
      concatRefs.push(`[v${i}]`);
    }

    const audioIdx = trailer.shots.length;
    inputs.push('-i', wavPath);

    filterChains.push(`${concatRefs.join('')}concat=n=${trailer.shots.length}:v=1:a=0[vout]`);

    const outPath = path.join(tmpDir, 'trailer.mp4');
    const args = [
      '-y',
      ...inputs,
      '-filter_complex',
      filterChains.join(';'),
      '-map',
      '[vout]',
      '-map',
      `${audioIdx}:a`,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '26',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      '-movflags',
      '+faststart',
      outPath,
    ];

    await runFfmpeg(args);
    return fs.readFileSync(outPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
