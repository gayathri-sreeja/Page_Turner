import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';

// Real stats + a grounded narrative from GET /reading-dna — not computed
// client-side anymore (Phase 2's stub did that; the backend now owns it
// since the narrative needs the same data anyway).
export default function ReadingDnaPage() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.get('/reading-dna');
        if (!cancelled) {
          setData(result);
          setStatus('ready');
        }
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const stats = data?.stats;

  return (
    <div className="dna-page">
      <section className="page-hero">
        <p className="hero-kicker">Your Reading DNA</p>
        <h1 className="hero-title">What kind of reader are you?</h1>
        <p className="hero-lede">
          Built from what's actually on your shelf — not a quiz.
        </p>
      </section>

      {status === 'loading' && <p className="dna-empty">Reading your shelf…</p>}
      {status === 'error' && <p className="dna-empty">Something interrupted that thought — try refreshing.</p>}

      {status === 'ready' && stats.total === 0 && (
        <p className="dna-empty">Add books to your shelf to start building your Reading DNA.</p>
      )}

      {status === 'ready' && stats.total > 0 && (
        <>
          {data.narrative && (
            <section className="dna-section">
              <p className="hero-kicker">Who you are as a reader</p>
              <p className="dna-narrative">{data.narrative}</p>
            </section>
          )}

          <section className="dna-section">
            <p className="hero-kicker">What you look for</p>
            {data.themes?.length > 0 && (
              <ul className="dna-themes">
                {data.themes.map((theme) => (
                  <li key={theme}><span className="book-genre">{theme}</span></li>
                ))}
              </ul>
            )}
            <div className="dna-genres">
              <p className="dna-genres-label">Genres you return to</p>
              <ul>
                {stats.genres.slice(0, 5).map(([genre, count]) => (
                  <li key={genre}>
                    <span className="dna-genre-name">{genre}</span>
                    <span className="dna-genre-count">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="dna-section">
            <p className="hero-kicker">How you read</p>
            <div className="dna-stats">
              <div className="dna-stat">
                <span className="dna-stat-value">{stats.total}</span>
                <span className="dna-stat-label">{stats.total === 1 ? 'book' : 'books'} logged</span>
              </div>
              {stats.avgRating != null && (
                <div className="dna-stat">
                  <span className="dna-stat-value">{stats.avgRating.toFixed(1)}★</span>
                  <span className="dna-stat-label">average rating</span>
                </div>
              )}
              {stats.booksPerMonth != null && (
                stats.booksPerMonth >= 1 ? (
                  <div className="dna-stat">
                    <span className="dna-stat-value">{stats.booksPerMonth.toFixed(1)}</span>
                    <span className="dna-stat-label">books a month, on average</span>
                  </div>
                ) : (
                  <div className="dna-stat">
                    <span className="dna-stat-value">{(1 / stats.booksPerMonth).toFixed(1)}</span>
                    <span className="dna-stat-label">months per book, on average</span>
                  </div>
                )
              )}
            </div>
          </section>

          {!data.narrative && (
            <p className="dna-empty">Rate a few more books, and PageTurner will start describing your reading identity here.</p>
          )}
        </>
      )}

      <div className="hero-actions">
        <Link to="/constellation" className="btn-primary">See it as a constellation</Link>
      </div>
    </div>
  );
}
