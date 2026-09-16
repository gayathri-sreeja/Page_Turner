import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';

export default function BlendPage() {
  const [data, setData] = useState({ pending: [], sent: [], accepted: [] });
  const [status, setStatus] = useState('loading');
  const [username, setUsername] = useState('');
  const [inviteState, setInviteState] = useState('idle'); // 'idle' | 'sending' | 'error'
  const [inviteError, setInviteError] = useState('');

  async function load() {
    setStatus('loading');
    try {
      const result = await api.get('/blend');
      setData(result);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }

  useEffect(() => { load(); }, []);

  async function handleInvite(e) {
    e.preventDefault();
    if (!username.trim()) return;
    setInviteState('sending');
    setInviteError('');
    try {
      await api.post('/blend/invite', { username: username.trim() });
      setUsername('');
      setInviteState('idle');
      load();
    } catch (err) {
      setInviteError(err.message);
      setInviteState('error');
    }
  }

  async function respond(id, action) {
    await api.post(`/blend/${id}/${action}`);
    load();
  }

  const hasAny = data.pending.length || data.sent.length || data.accepted.length;

  return (
    <div className="blend-page">
      <section className="page-hero">
        <p className="hero-kicker">Blend</p>
        <h1 className="hero-title">Merge reading universes with another reader.</h1>
        <p className="hero-lede">
          Find shared worlds, wild cards, and the books that only one of you has found yet.
        </p>
      </section>

      <form className="blend-invite-form" onSubmit={handleInvite}>
        <input
          type="text"
          placeholder="Their PageTurner username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <button className="btn-primary" type="submit" disabled={inviteState === 'sending' || !username.trim()}>
          {inviteState === 'sending' ? 'Sending…' : 'Send Invitation'}
        </button>
      </form>
      {inviteState === 'error' && <p className="compatibility-error">{inviteError}</p>}

      {status === 'ready' && data.pending.length > 0 && (
        <section className="dna-section">
          <p className="hero-kicker">Waiting on you</p>
          <ul className="blend-invite-list">
            {data.pending.map((inv) => (
              <li key={inv.id}>
                <span><strong>{inv.other_username}</strong> wants to create a Reading Blend with you.</span>
                <span className="blend-invite-actions">
                  <button className="btn-primary" onClick={() => respond(inv.id, 'accept')}>Accept</button>
                  <button className="btn-edit" onClick={() => respond(inv.id, 'decline')}>Decline</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {status === 'ready' && data.sent.length > 0 && (
        <section className="dna-section">
          <p className="hero-kicker">Sent, awaiting response</p>
          <ul className="blend-invite-list">
            {data.sent.map((inv) => (
              <li key={inv.id}>
                <span>Invitation sent to <strong>{inv.other_username}</strong>.</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {status === 'ready' && data.accepted.length > 0 && (
        <section className="dna-section">
          <p className="hero-kicker">Your Blends</p>
          <nav className="home-paths">
            {data.accepted.map((b) => (
              <Link key={b.id} to={`/blend/${b.id}`} className="home-path">
                <span className="home-path-label">You + {b.other_username}</span>
                <span className="home-path-desc">Enter your shared universe →</span>
              </Link>
            ))}
          </nav>
        </section>
      )}

      {status === 'ready' && !hasAny && (
        <p className="dna-empty">No Blends yet — invite another reader above.</p>
      )}
      {status === 'error' && (
        <p className="dna-empty">Something interrupted that thought — try refreshing.</p>
      )}
    </div>
  );
}
