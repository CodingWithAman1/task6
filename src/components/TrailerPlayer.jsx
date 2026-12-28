import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Download } from 'lucide-react';
import { loadSceneImage, renderPosterFrame, renderTrailerFrame } from '../trailerRenderer.js';
import { sharedAudioEngine } from '../audioEngine.js';

export default function TrailerPlayer({
  movie,
  ui,
  locale,
  seed,
  likesAvg,
  reviewsAvg,
  autoPlay = false,
  compact = false,
  onRequestExpand,
}) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const imagesRef = useRef({});
  const startWallRef = useRef(0);
  const elapsedRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const { trailer } = movie;
  const width = compact ? 640 : 960;
  const height = compact ? 360 : 540;

  // Preload unique scene stills for this movie's trailer
  useEffect(() => {
    let cancelled = false;
    setPlaying(false);
    setEnded(false);
    setProgress(0);
    elapsedRef.current = 0;

    const srcs = new Set([trailer.posterScene?.src]);
    for (const shot of trailer.shots) {
      if (shot.scene?.src) srcs.add(shot.scene.src);
    }

    Promise.all(
      Array.from(srcs).map(async (src) => [src, await loadSceneImage(src)]),
    ).then((entries) => {
      if (cancelled) return;
      const dict = {};
      for (const [src, img] of entries) dict[src] = img;
      imagesRef.current = dict;
      setReady(true);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        renderPosterFrame(ctx, width, height, movie, dict[trailer.posterScene?.src]);
      }
      if (autoPlay) {
        startPlayback(0);
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      sharedAudioEngine.stop();
    };
  }, [movie.index, movie.title, trailer.seedHex, autoPlay]);

  const drawAt = (t) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    renderTrailerFrame(ctx, width, height, movie, trailer, imagesRef.current, t);
  };

  const stopLoop = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const startPlayback = (offsetSec = 0) => {
    stopLoop();
    setEnded(false);
    setPlaying(true);
    elapsedRef.current = offsetSec;
    startWallRef.current = performance.now() - offsetSec * 1000;
    sharedAudioEngine.setMuted(muted);
    sharedAudioEngine.play(trailer, offsetSec);

    const tick = (now) => {
      const elapsed = (now - startWallRef.current) / 1000;
      elapsedRef.current = Math.min(trailer.duration, elapsed);
      drawAt(elapsedRef.current);
      setProgress(Math.min(1, elapsedRef.current / trailer.duration));

      if (elapsed >= trailer.duration) {
        setPlaying(false);
        setEnded(true);
        stopLoop();
        sharedAudioEngine.stop();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const handleTogglePlay = (e) => {
    e?.stopPropagation();
    if (onRequestExpand) {
      onRequestExpand(movie);
      return;
    }
    if (!ready) return;
    if (playing) {
      stopLoop();
      sharedAudioEngine.stop();
      setPlaying(false);
    } else if (ended || elapsedRef.current >= trailer.duration - 0.05) {
      startPlayback(0);
    } else {
      startPlayback(elapsedRef.current);
    }
  };

  const handleReplay = (e) => {
    e.stopPropagation();
    if (!ready) return;
    startPlayback(0);
  };

  const handleScrub = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * trailer.duration;
    elapsedRef.current = targetSec;
    setProgress(ratio);
    setEnded(false);
    if (playing) {
      startPlayback(targetSec);
    } else {
      drawAt(targetSec);
    }
  };

  const handleToggleMute = (e) => {
    e.stopPropagation();
    const next = !muted;
    setMuted(next);
    sharedAudioEngine.setMuted(next);
  };

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      const qs = new URLSearchParams({
        locale,
        seed,
        likes: String(likesAvg),
        reviews: String(reviewsAvg),
      });
      const res = await fetch(`/api/movies/${movie.index}/trailer.mp4?${qs}`);
      if (!res.ok) throw new Error('Failed to download trailer');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${movie.title}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={`trailer-shell ${compact ? 'is-compact' : ''}`}>
      <div className="trailer-stage" onClick={handleTogglePlay}>
        <canvas ref={canvasRef} width={width} height={height} className="trailer-canvas" />

        {!playing && !ended && (
          <button
            type="button"
            className="trailer-play-overlay"
            aria-label={ui.playTrailer}
            onClick={handleTogglePlay}
          >
            <span className="trailer-play-pill">
              <Play size={compact ? 14 : 16} fill="currentColor" />
              {!compact && <span>{ui.playTrailer}</span>}
            </span>
          </button>
        )}

        {ended && !onRequestExpand && (
          <button
            type="button"
            className="trailer-play-overlay"
            aria-label={ui.replay}
            onClick={handleReplay}
          >
            <span className="trailer-play-pill">
              <RotateCcw size={15} />
              <span>{ui.replay}</span>
            </span>
          </button>
        )}
      </div>

      {!onRequestExpand && (
        <div className="trailer-controls">
          <button type="button" className="icon-btn" onClick={handleTogglePlay} title={playing ? ui.pause : ui.playTrailer}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button type="button" className="icon-btn" onClick={handleReplay} title={ui.replay}>
            <RotateCcw size={14} />
          </button>

          <div className="trailer-timeline" onClick={handleScrub} role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="trailer-timeline-fill" style={{ width: `${progress * 100}%` }} />
          </div>

          <span className="trailer-time">
            {(progress * trailer.duration).toFixed(1)}s / {trailer.duration.toFixed(1)}s
          </span>

          <button type="button" className="icon-btn" onClick={handleToggleMute} title={muted ? ui.unmute : ui.mute}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button type="button" className="mp4-btn" onClick={handleDownload} disabled={downloading} title={ui.downloadMp4}>
            <Download size={13} />
            <span>{downloading ? ui.downloading : ui.downloadMp4}</span>
          </button>
        </div>
      )}
    </div>
  );
}
