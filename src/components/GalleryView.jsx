import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, MessageSquare, Star, Tv } from 'lucide-react';
import TrailerPlayer from './TrailerPlayer.jsx';

export default function GalleryView({
  movies,
  loading,
  loadingMore,
  onLoadMore,
  onOpenTrailer,
  ui,
  locale,
  seed,
  likesAvg,
  reviewsAvg,
}) {
  const sentinelRef = useRef(null);
  const [expandedCards, setExpandedCards] = useState(() => new Set());

  useEffect(() => {
    setExpandedCards(new Set());
  }, [locale, seed]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading && !loadingMore) {
          onLoadMore();
        }
      },
      { rootMargin: '280px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, loadingMore, onLoadMore, movies.length]);

  const toggleCard = (idx) => {
    setExpandedCards((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <section className="gallery-section">
      <div className="gallery-grid">
        {movies.map((movie) => {
          const isOpen = expandedCards.has(movie.index);
          return (
            <article key={movie.index} className="gallery-card">
              <div className="card-media">
                <TrailerPlayer
                  movie={movie}
                  ui={ui}
                  locale={locale}
                  seed={seed}
                  likesAvg={likesAvg}
                  reviewsAvg={reviewsAvg}
                  compact
                  onRequestExpand={onOpenTrailer}
                />
                <span className="card-index">#{movie.index}</span>
                {movie.isSeries && (
                  <span className="card-series-badge">
                    <Tv size={11} />
                    {ui.seriesBadge}
                  </span>
                )}
              </div>

              <div className="card-body">
                <div className="card-meta-top">
                  <span className="genre-tag">{movie.genre}</span>
                  <span className="card-year">{movie.year}</span>
                </div>
                <h3 className="card-title">{movie.title}</h3>
                <p className="card-actors">{movie.actors.join(', ')}</p>

                <button
                  type="button"
                  className="card-toggle-btn"
                  onClick={() => toggleCard(movie.index)}
                >
                  <span>{isOpen ? ui.hideDetails : ui.showDetails}</span>
                  {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {isOpen && (
                  <div className="card-details">
                    <div className="stat-pills">
                      <span className="stat-pill like-pill">
                        <Heart size={12} />
                        <span>{movie.likes}</span>
                      </span>
                      <span className="stat-pill">
                        <MessageSquare size={12} />
                        <span>{movie.reviews.length}</span>
                      </span>
                    </div>

                    <p className="card-director">
                      <strong>{ui.director}:</strong> {movie.director} · {movie.runtime} {ui.minutes}
                    </p>

                    {movie.isSeries && movie.seasons?.length > 0 && (
                      <div className="seasons-compact">
                        {movie.seasons.map((s) => (
                          <span key={s.number}>
                            S{s.number}: {s.title} ({s.episodes})
                          </span>
                        ))}
                      </div>
                    )}

                    {movie.reviews.length === 0 ? (
                      <p className="empty-reviews">{ui.noReviews}</p>
                    ) : (
                      <div className="card-reviews">
                        {movie.reviews.map((rev) => (
                          <div key={rev.id} className="review-card mini">
                            <header>
                              <span className="review-author">{rev.author}</span>
                              <span className="review-rating">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    size={10}
                                    fill={i < rev.rating ? 'currentColor' : 'none'}
                                  />
                                ))}
                              </span>
                            </header>
                            <p>{rev.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div ref={sentinelRef} className="scroll-sentinel">
        {(loading || loadingMore) ? ui.loading : ui.loadMore}
      </div>
    </section>
  );
}
