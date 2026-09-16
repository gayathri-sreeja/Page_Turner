import { useState } from 'react';
import { api } from '../api/client';
import BookCoverFallback from '../components/discovery/BookCoverFallback';
import NextReadsButton from '../components/NextReadsButton';

export default function CompatibilityPage() {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'error'
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setStatus('loading');
    try {
      const data = await api.post('/compatibility', {
        title: title.trim(),
        author: author.trim() || undefined,
      });
      setResult(data);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(err.message || 'Something went wrong.');
      setStatus('error');
    }
  }

  return (
    <div className="compatibility-page">
      <section className="page-hero">
        <p className="hero-kicker">Book Compatibility</p>
        <h1 className="hero-title">Will this book fit your universe?</h1>
        <p className="hero-lede">Search for any book, and see how it lines up with your taste.</p>
      </section>

      <form className="compatibility-search" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Book title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Author (optional)"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
        />
        <button className="btn-primary" type="submit" disabled={status === 'loading' || !title.trim()}>
          {status === 'loading' ? 'Checking…' : 'Check Compatibility'}
        </button>
      </form>

      {status === 'error' && <p className="compatibility-error">{errorMsg}</p>}

      {status === 'ready' && result && (
        <div className="compatibility-result">
          <div className="compatibility-cover">
            {result.coverUrl
              ? <img src={result.coverUrl} alt="" />
              : <BookCoverFallback title={result.title} genre={result.genre} />}
          </div>
          <div className="compatibility-body">
            <div className="compatibility-score">
              <span className="compatibility-percent">{result.score}%</span>
              <span className={`compatibility-label compatibility-label--${result.label.toLowerCase().replace(' ', '-')}`}>
                {result.label}
              </span>
            </div>
            <h3 className="compatibility-title">{result.title}</h3>
            {result.author && <p className="compatibility-author">{result.author}</p>}

            <p className="compatibility-why-label">Why?</p>
            <p className="compatibility-explanation">{result.explanation}</p>

            <div className="next-chapter-actions">
              {result.infoLink && (
                <a className="preview-link" href={result.infoLink} target="_blank" rel="noopener noreferrer">
                  Find this book →
                </a>
              )}
              <NextReadsButton
                book={{ title: result.title, author: result.author, genre: result.genre, coverUrl: result.coverUrl, infoLink: result.infoLink, reason: result.explanation }}
                source="compatibility"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
