import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, X } from 'lucide-react';
import Toolbar from './components/Toolbar.jsx';
import TableView from './components/TableView.jsx';
import GalleryView from './components/GalleryView.jsx';
import TrailerPlayer from './components/TrailerPlayer.jsx';
import { sharedAudioEngine } from './audioEngine.js';

const TABLE_PAGE_SIZE = 20;
const GALLERY_BATCH_SIZE = 12;

function generateRandomSeed64() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let val = 0n;
  for (const b of bytes) {
    val = (val << 8n) | BigInt(b);
  }
  return val.toString();
}

export default function App() {
  const [locales, setLocales] = useState([]);
  const [locale, setLocale] = useState('');
  const [seed, setSeed] = useState('4294967296123');
  const [likes, setLikes] = useState(2.4);
  const [reviews, setReviews] = useState(1.6);
  const [viewMode, setViewMode] = useState('table');

  const [debouncedParams, setDebouncedParams] = useState({
    locale: '',
    seed: '4294967296123',
    likes: 2.4,
    reviews: 1.6,
  });

  const [tablePage, setTablePage] = useState(1);
  const [tableMovies, setTableMovies] = useState([]);
  const [expandedIndex, setExpandedIndex] = useState(null);

  const [galleryMovies, setGalleryMovies] = useState([]);
  const [galleryPage, setGalleryPage] = useState(1);
  const [activeTrailerMovie, setActiveTrailerMovie] = useState(null);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const reqCounterRef = useRef(0);
  const prevGenKeyRef = useRef('');

  // Discover available locales straight from the server's external config directory
  useEffect(() => {
    let active = true;
    fetch('/api/locales')
      .then((res) => res.json())
      .then((data) => {
        if (!active || !data.locales?.length) return;
        setLocales(data.locales);
        const first = data.locales[0].code;
        setLocale(first);
        setDebouncedParams((prev) => ({ ...prev, locale: first }));
      })
      .catch(() => setError('Could not load locale settings from server.'));
    return () => {
      active = false;
    };
  }, []);

  const activeLocaleObj = useMemo(
    () => locales.find((l) => l.code === locale) || locales[0] || null,
    [locales, locale],
  );
  const ui = activeLocaleObj?.ui || {};

  useEffect(() => {
    if (ui.appTitle) {
      document.title = ui.appTitle;
    }
  }, [ui.appTitle]);

  // Smooth debounce so typing a seed or dragging a slider feels instant without spamming requests
  useEffect(() => {
    if (!locale) return undefined;
    const timer = setTimeout(() => {
      setDebouncedParams({ locale, seed, likes, reviews });
    }, 150);
    return () => clearTimeout(timer);
  }, [locale, seed, likes, reviews]);

  // Any change to generation parameters resets Table to page 1 and Gallery to top/batch 1
  useEffect(() => {
    if (!debouncedParams.locale) return;
    const genKey = `${debouncedParams.locale}|${debouncedParams.seed}|${debouncedParams.likes}|${debouncedParams.reviews}`;
    const coreKey = `${debouncedParams.locale}|${debouncedParams.seed}`;
    const prevCoreKey = prevGenKeyRef.current.split('|').slice(0, 2).join('|');
    const changed = prevGenKeyRef.current !== '' && prevGenKeyRef.current !== genKey;
    prevGenKeyRef.current = genKey;

    if (changed) {
      setTablePage(1);
      setGalleryPage(1);
      if (coreKey !== prevCoreKey) {
        setExpandedIndex(null);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [debouncedParams]);

  // Fetch Table View page
  useEffect(() => {
    if (!debouncedParams.locale || viewMode !== 'table') return;
    const myReq = ++reqCounterRef.current;
    setLoading(true);
    setError('');

    const qs = new URLSearchParams({
      locale: debouncedParams.locale,
      seed: debouncedParams.seed,
      page: String(tablePage),
      size: String(TABLE_PAGE_SIZE),
      likes: String(debouncedParams.likes),
      reviews: String(debouncedParams.reviews),
    });

    fetch(`/api/movies?${qs}`)
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        if (myReq !== reqCounterRef.current) return;
        setTableMovies(data.items || []);
      })
      .catch(() => {
        if (myReq !== reqCounterRef.current) return;
        setError(ui.errorLoad || 'Error loading data.');
      })
      .finally(() => {
        if (myReq === reqCounterRef.current) setLoading(false);
      });
  }, [debouncedParams, tablePage, viewMode]);

  // Reset Gallery batch 1 whenever params change or switching to gallery
  useEffect(() => {
    if (!debouncedParams.locale || viewMode !== 'gallery') return;
    const myReq = ++reqCounterRef.current;
    setLoading(true);
    setError('');
    setGalleryPage(1);

    const qs = new URLSearchParams({
      locale: debouncedParams.locale,
      seed: debouncedParams.seed,
      page: '1',
      size: String(GALLERY_BATCH_SIZE),
      likes: String(debouncedParams.likes),
      reviews: String(debouncedParams.reviews),
    });

    fetch(`/api/movies?${qs}`)
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        if (myReq !== reqCounterRef.current) return;
        setGalleryMovies(data.items || []);
      })
      .catch(() => {
        if (myReq !== reqCounterRef.current) return;
        setError(ui.errorLoad || 'Error loading data.');
      })
      .finally(() => {
        if (myReq === reqCounterRef.current) setLoading(false);
      });
  }, [debouncedParams, viewMode]);

  const handleLoadMoreGallery = useCallback(() => {
    if (!debouncedParams.locale || loading || loadingMore) return;
    const nextPage = galleryPage + 1;
    setLoadingMore(true);

    const qs = new URLSearchParams({
      locale: debouncedParams.locale,
      seed: debouncedParams.seed,
      page: String(nextPage),
      size: String(GALLERY_BATCH_SIZE),
      likes: String(debouncedParams.likes),
      reviews: String(debouncedParams.reviews),
    });

    fetch(`/api/movies?${qs}`)
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        setGalleryMovies((prev) => {
          const seen = new Set(prev.map((m) => m.index));
          const fresh = (data.items || []).filter((m) => !seen.has(m.index));
          return prev.concat(fresh);
        });
        setGalleryPage(nextPage);
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  }, [debouncedParams, galleryPage, loading, loadingMore]);

  const handleExportZip = async () => {
    if (exporting || !debouncedParams.locale) return;
    setExporting(true);
    try {
      const qs = new URLSearchParams({
        locale: debouncedParams.locale,
        seed: debouncedParams.seed,
        page: String(tablePage),
        size: String(TABLE_PAGE_SIZE),
        likes: String(debouncedParams.likes),
        reviews: String(debouncedParams.reviews),
      });
      const res = await fetch(`/api/export?${qs}`);
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reel-archive-${debouncedParams.locale}-page-${tablePage}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      setError(ui.errorLoad || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleCloseModal = () => {
    sharedAudioEngine.stop();
    setActiveTrailerMovie(null);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && activeTrailerMovie) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTrailerMovie]);

  const handleViewChange = (nextMode) => {
    sharedAudioEngine.stop();
    setViewMode(nextMode);
    setExpandedIndex(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">
            <Film size={18} />
          </span>
          <div>
            <h1>{ui.appTitle || '—'}</h1>
            <p>{ui.appSubtitle || ''}</p>
          </div>
        </div>
      </header>

      <Toolbar
        locales={locales}
        locale={locale}
        onLocaleChange={setLocale}
        seed={seed}
        onSeedChange={setSeed}
        onRandomSeed={() => setSeed(generateRandomSeed64())}
        likes={likes}
        onLikesChange={setLikes}
        reviews={reviews}
        onReviewsChange={setReviews}
        viewMode={viewMode}
        onViewModeChange={handleViewChange}
        onExportZip={handleExportZip}
        exporting={exporting}
        ui={ui}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setDebouncedParams((p) => ({ ...p }))}>
            {ui.retry}
          </button>
        </div>
      )}

      <main className="content-area">
        {viewMode === 'table' ? (
          <TableView
            movies={tableMovies}
            page={tablePage}
            onPageChange={(next) => {
              sharedAudioEngine.stop();
              setExpandedIndex(null);
              setTablePage(Math.max(1, next));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            expandedIndex={expandedIndex}
            onToggleExpand={(idx) => {
              sharedAudioEngine.stop();
              setExpandedIndex((prev) => (prev === idx ? null : idx));
            }}
            loading={loading}
            ui={ui}
            locale={debouncedParams.locale}
            seed={debouncedParams.seed}
            likesAvg={debouncedParams.likes}
            reviewsAvg={debouncedParams.reviews}
          />
        ) : (
          <GalleryView
            movies={galleryMovies}
            loading={loading}
            loadingMore={loadingMore}
            onLoadMore={handleLoadMoreGallery}
            onOpenTrailer={(movie) => setActiveTrailerMovie(movie)}
            ui={ui}
            locale={debouncedParams.locale}
            seed={debouncedParams.seed}
            likesAvg={debouncedParams.likes}
            reviewsAvg={debouncedParams.reviews}
          />
        )}
      </main>

      {activeTrailerMovie && (
        <div className="modal-backdrop" onClick={handleCloseModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>{activeTrailerMovie.title}</h2>
                <p>
                  {activeTrailerMovie.genre} · {activeTrailerMovie.year} · {activeTrailerMovie.director}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={handleCloseModal} aria-label={ui.closeTrailer}>
                <X size={18} />
              </button>
            </div>
            <TrailerPlayer
              movie={activeTrailerMovie}
              ui={ui}
              locale={debouncedParams.locale}
              seed={debouncedParams.seed}
              likesAvg={debouncedParams.likes}
              reviewsAvg={debouncedParams.reviews}
              autoPlay
            />
          </div>
        </div>
      )}
    </div>
  );
}
