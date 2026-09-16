import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client';
import { SuggestionList } from '../components/SuggestionCard';

export default function BlendDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('loading');
      try {
        const result = await api.get(`/blend/${id}`);
        if (!cancelled) {
          setData(result);
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.message || 'Something went wrong.');
          setStatus('error');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  return (
    <div className="blend-detail-page">
      <section className="page-hero">
        <p className="hero-kicker">Blend</p>
        <h1 className="hero-title">You + {data?.otherUsername ?? '…'}</h1>
        <p className="hero-lede">Your reading universes, merged.</p>
      </section>

      {status === 'loading' && <p className="dna-empty">Merging your universes…</p>}
      {status === 'error' && <p className="dna-empty">{errorMsg}</p>}

      {status === 'ready' && data && (
        <>
          <div className="blend-chemistry">
            <span className="compatibility-percent">{data.chemistry}%</span>
            <span className="blend-chemistry-label">Reading Chemistry</span>
          </div>

          {data.llmError ? (
            <section className="dna-section">
              <p className="hero-kicker">Shared Worlds · New Territory · Wild Cards</p>
              <p className="dna-empty-inline">{data.llmError}</p>
            </section>
          ) : (
            <section className="dna-section">
              <p className="hero-kicker">Shared Worlds</p>
              <p className="dna-section-desc">Books you'd probably both love.</p>
              <SuggestionList books={data.categories.sharedWorlds} source="blend" />
            </section>
          )}

          <section className="dna-section">
            <p className="hero-kicker">Your Overlap</p>
            <p className="dna-section-desc">What you already, genuinely share.</p>
            {data.categories.overlap.sharedGenres.length > 0 ? (
              <ul className="dna-themes">
                {data.categories.overlap.sharedGenres.map((g) => (
                  <li key={g}><span className="book-genre">{g}</span></li>
                ))}
              </ul>
            ) : (
              <p className="dna-empty-inline">No shared favorite genres yet — your tastes might be more complementary than overlapping.</p>
            )}
            {data.categories.overlap.sharedBooks.length > 0 && (
              <div className="blend-shared-books">
                <p className="dna-genres-label">Books you've both read</p>
                <ul>
                  {data.categories.overlap.sharedBooks.map((b) => (
                    <li key={b.title}>{b.title}{b.author ? ` — ${b.author}` : ''}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {!data.llmError && (
            <section className="dna-section">
              <p className="hero-kicker">New Territory</p>
              <p className="dna-section-desc">Outside both your usual orbits — for the two of you together.</p>
              <SuggestionList books={data.categories.newTerritory} source="blend" />
            </section>
          )}

          <section className="dna-section">
            <p className="hero-kicker">Your Differences</p>
            <p className="dna-section-desc">What one of you has found that the other hasn't yet.</p>
            <div className="blend-differences">
              <div>
                <p className="dna-genres-label">From your shelf</p>
                {data.categories.differences.fromMe.length > 0 ? (
                  <ul className="blend-diff-list">
                    {data.categories.differences.fromMe.map((b) => (
                      <li key={b.title}>{b.title} <span className="book-genre">{b.genre}</span></li>
                    ))}
                  </ul>
                ) : <p className="dna-empty-inline">Nothing standing out yet.</p>}
              </div>
              <div>
                <p className="dna-genres-label">From {data.otherUsername}'s shelf</p>
                {data.categories.differences.fromThem.length > 0 ? (
                  <ul className="blend-diff-list">
                    {data.categories.differences.fromThem.map((b) => (
                      <li key={b.title}>{b.title} <span className="book-genre">{b.genre}</span></li>
                    ))}
                  </ul>
                ) : <p className="dna-empty-inline">Nothing standing out yet.</p>}
              </div>
            </div>
          </section>

          {!data.llmError && (
            <section className="dna-section">
              <p className="hero-kicker">Wild Cards</p>
              <p className="dna-section-desc">Unexpected, but might just work for both of you.</p>
              <SuggestionList books={data.categories.wildCards} source="blend" />
            </section>
          )}
        </>
      )}
    </div>
  );
}
