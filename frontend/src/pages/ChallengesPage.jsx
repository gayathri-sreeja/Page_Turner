import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { SuggestionList } from '../components/SuggestionCard';

export default function ChallengesPage() {
  const [challenge, setChallenge] = useState(null);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    setStatus('loading');
    try {
      const data = await api.get('/challenges/current');
      setChallenge(data);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }

  useEffect(() => { load(); }, []);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const data = await api.post('/challenges/refresh');
      setChallenge(data);
    } catch {
      // leave the current challenge showing — a failed refresh isn't worth
      // losing what's already there
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="challenges-page">
      <section className="page-hero">
        <p className="hero-kicker">Reading Challenge</p>
        <h1 className="hero-title">{challenge?.title ?? 'Step outside your orbit.'}</h1>
        <p className="hero-lede">
          {challenge?.description ?? 'A challenge built from your own shelf — not a generic checklist.'}
        </p>
      </section>

      {status === 'loading' && <p className="dna-empty">Building your challenge…</p>}
      {status === 'error' && <p className="dna-empty">Something interrupted that thought — try refreshing.</p>}

      {status === 'ready' && challenge && (
        <>
          <div className="blend-chemistry">
            <span className="compatibility-percent">{challenge.progress}/{challenge.targetCount}</span>
            <span className="blend-chemistry-label">
              {challenge.status === 'completed' ? 'Completed' : 'Books read for this challenge'}
            </span>
          </div>

          <section className="dna-section">
            <p className="hero-kicker">A few places to start</p>
            {challenge.suggestions.length > 0 ? (
              <SuggestionList books={challenge.suggestions} source="challenge" />
            ) : (
              <p className="dna-empty-inline">Could not generate fresh suggestions right now — try again in a moment.</p>
            )}
          </section>

          <div className="hero-actions">
            <button className="btn-edit" onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? 'Finding something else…' : 'Try a different challenge'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
