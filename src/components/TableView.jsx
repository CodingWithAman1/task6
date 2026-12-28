import React, { Fragment } from 'react';
import { ChevronDown, ChevronRight, Heart, MessageSquare, Star, ChevronLeft, Tv } from 'lucide-react';
import TrailerPlayer from './TrailerPlayer.jsx';

export default function TableView({
  movies,
  page,
  onPageChange,
  expandedIndex,
  onToggleExpand,
  loading,
  ui,
  locale,
  seed,
  likesAvg,
  reviewsAvg,
}) {
  return (
    <section className="table-section">
      <div className="table-wrap">
        <table className="movie-table">
          <thead>
            <tr>
              <th className="col-idx">{ui.colIndex}</th>
              <th>{ui.colTitle}</th>
              <th>{ui.colActors}</th>
              <th className="col-year">{ui.colYear}</th>
              <th className="col-genre">{ui.colGenre}</th>
              <th className="col-expand" aria-label={ui.colExpand} />
            </tr>
          </thead>
          <tbody className={loading ? 'is-loading' : ''}>
            {movies.map((movie) => {
              const isOpen = expandedIndex === movie.index;
              return (
                <Fragment key={movie.index}>
                  <tr
                    className={`movie-row ${isOpen ? 'is-open' : ''}`}
                    onClick={() => onToggleExpand(movie.index)}
                  >
                    <td className="col-idx">{movie.index}</td>
                    <td className="cell-title">
                      <span className="movie-title-text">{movie.title}</span>
                      {movie.isSeries && (
                        <span className="series-pill">
                          <Tv size={11} />
                          {ui.seriesBadge} · {movie.seasons.length}
                        </span>
                      )}
                    </td>
                    <td className="cell-actors">{movie.actors.join(', ')}</td>
                    <td className="col-year">{movie.year}</td>
                    <td className="col-genre">
                      <span className="genre-tag">{movie.genre}</span>
                    </td>
                    <td className="col-expand">
                      {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </td>
                  </tr>

                  {isOpen && (
                    <tr className="detail-row">
                      <td colSpan={6}>
                        <div className="detail-panel">
                          <div className="detail-media">
                            <TrailerPlayer
                              movie={movie}
                              ui={ui}
                              locale={locale}
                              seed={seed}
                              likesAvg={likesAvg}
                              reviewsAvg={reviewsAvg}
                            />
                            <div className="meta-strip">
                              <span>
                                <strong>{ui.director}:</strong> {movie.director}
                              </span>
                              <span>
                                <strong>{ui.studio}:</strong> {movie.studio}
                              </span>
                              <span>
                                <strong>{ui.runtime}:</strong> {movie.runtime} {ui.minutes}
                              </span>
                              <span className="cert-badge">{movie.certificate}</span>
                            </div>
                          </div>

                          <div className="detail-info">
                            <div className="detail-head">
                              <div>
                                <h3>{movie.title}</h3>
                                <p className="detail-tagline">“{movie.tagline}”</p>
                              </div>
                              <div className="stat-pills">
                                <span className="stat-pill like-pill">
                                  <Heart size={13} />
                                  <span>{movie.likes}</span>
                                </span>
                                <span className="stat-pill">
                                  <MessageSquare size={13} />
                                  <span>{movie.reviews.length}</span>
                                </span>
                              </div>
                            </div>

                            {movie.isSeries && movie.seasons?.length > 0 && (
                              <div className="seasons-list">
                                {movie.seasons.map((season) => (
                                  <div key={season.number} className="season-chip">
                                    <strong>
                                      {ui.seasonLabel} {season.number}
                                    </strong>
                                    <span>{season.title}</span>
                                    <span className="season-meta">
                                      {season.episodes} {ui.episodesLabel} · {season.year}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="reviews-block">
                              <h4>
                                {ui.reviews} ({movie.reviews.length})
                              </h4>
                              {movie.reviews.length === 0 ? (
                                <p className="empty-reviews">{ui.noReviews}</p>
                              ) : (
                                <div className="reviews-scroll">
                                  {movie.reviews.map((rev) => (
                                    <article key={rev.id} className="review-card">
                                      <header>
                                        <span className="review-author">{rev.author}</span>
                                        <span className="review-rating">
                                          {Array.from({ length: 5 }).map((_, i) => (
                                            <Star
                                              key={i}
                                              size={11}
                                              fill={i < rev.rating ? 'currentColor' : 'none'}
                                            />
                                          ))}
                                        </span>
                                        <time>{rev.date}</time>
                                      </header>
                                      <p>{rev.text}</p>
                                    </article>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="pagination-bar">
        <button
          type="button"
          className="page-btn"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={15} />
          <span>{ui.prev}</span>
        </button>

        <span className="page-indicator">
          {ui.page} <strong>{page}</strong>
        </span>

        <button
          type="button"
          className="page-btn"
          disabled={loading}
          onClick={() => onPageChange(page + 1)}
        >
          <span>{ui.next}</span>
          <ChevronRight size={15} />
        </button>
      </div>
    </section>
  );
}
