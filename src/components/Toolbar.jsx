import React from 'react';
import { Globe, Shuffle, Table2, LayoutGrid, Download, Heart, MessageSquare } from 'lucide-react';

export default function Toolbar({
  locales,
  locale,
  onLocaleChange,
  seed,
  onSeedChange,
  onRandomSeed,
  likes,
  onLikesChange,
  reviews,
  onReviewsChange,
  viewMode,
  onViewModeChange,
  onExportZip,
  exporting,
  ui,
}) {
  return (
    <div className="toolbar" role="region" aria-label="Catalog controls">
      <div className="control-group control-locale">
        <label htmlFor="locale-select">
          <Globe size={13} />
          <span>{ui.language}</span>
        </label>
        <select id="locale-select" value={locale} onChange={(e) => onLocaleChange(e.target.value)}>
          {locales.map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="control-group control-seed">
        <label htmlFor="seed-input">{ui.seed}</label>
        <div className="seed-row">
          <input
            id="seed-input"
            type="text"
            value={seed}
            onChange={(e) => onSeedChange(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            className="icon-btn square"
            onClick={onRandomSeed}
            title={ui.randomSeed}
            aria-label={ui.randomSeed}
          >
            <Shuffle size={15} />
          </button>
        </div>
      </div>

      <div className="control-group control-metric">
        <label htmlFor="likes-input">
          <Heart size={13} />
          <span>{ui.likesAvg}</span>
          <strong className="metric-val">{Number(likes).toFixed(1)}</strong>
        </label>
        <div className="metric-inputs">
          <input
            id="likes-range"
            type="range"
            min="0"
            max="10"
            step="0.1"
            value={likes}
            onChange={(e) => onLikesChange(Number(e.target.value))}
          />
          <input
            id="likes-input"
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={likes}
            onChange={(e) => {
              const val = Math.max(0, Math.min(10, Number(e.target.value) || 0));
              onLikesChange(val);
            }}
          />
        </div>
      </div>

      <div className="control-group control-metric">
        <label htmlFor="reviews-input">
          <MessageSquare size={13} />
          <span>{ui.reviewsAvg}</span>
          <strong className="metric-val">{Number(reviews).toFixed(1)}</strong>
        </label>
        <div className="metric-inputs">
          <input
            id="reviews-range"
            type="range"
            min="0"
            max="10"
            step="0.1"
            value={reviews}
            onChange={(e) => onReviewsChange(Number(e.target.value))}
          />
          <input
            id="reviews-input"
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={reviews}
            onChange={(e) => {
              const val = Math.max(0, Math.min(10, Number(e.target.value) || 0));
              onReviewsChange(val);
            }}
          />
        </div>
      </div>

      <div className="toolbar-actions">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'table'}
            className={viewMode === 'table' ? 'active' : ''}
            onClick={() => onViewModeChange('table')}
          >
            <Table2 size={14} />
            <span>{ui.tableView}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'gallery'}
            className={viewMode === 'gallery' ? 'active' : ''}
            onClick={() => onViewModeChange('gallery')}
          >
            <LayoutGrid size={14} />
            <span>{ui.galleryView}</span>
          </button>
        </div>

        {viewMode === 'table' && (
          <button
            type="button"
            className="export-btn"
            onClick={onExportZip}
            disabled={exporting}
            title={ui.exportHint}
          >
            <Download size={14} />
            <span>{exporting ? ui.exporting : ui.exportZip}</span>
          </button>
        )}
      </div>
    </div>
  );
}
