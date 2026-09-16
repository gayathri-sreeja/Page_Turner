import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

// Fetches (and, on a brand-new account, silently creates) the user's
// current challenge — same endpoint the full /challenges page uses.
export default function ChallengePreview() {
  const [challenge, setChallenge] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get('/challenges/current');
        if (!cancelled) {
          setChallenge(data);
          setStatus('ready');
        }
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (status !== 'ready' || !challenge) return null;

  return (
    <section className="challenge-preview">
      <p className="hero-kicker">Reading Challenge</p>
      <h3 className="preview-title">{challenge.title}</h3>
      <p className="dna-section-desc">{challenge.description}</p>
      <p className={`challenge-status${challenge.status === 'completed' ? ' challenge-status--done' : ''}`}>
        {challenge.status === 'completed' ? 'Completed' : `${challenge.progress} of ${challenge.targetCount} read`}
      </p>
      <Link to="/challenges" className="preview-link">See your challenge →</Link>
    </section>
  );
}
