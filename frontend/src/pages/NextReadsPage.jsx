import { useEffect, useRef, useState } from 'react';
import { Reorder } from 'framer-motion';
import { api } from '../api/client';
import BookCoverFallback from '../components/discovery/BookCoverFallback';

// "My Next Destinations" — a ranked, personal reading queue, not a store.
// Drag to reorder persists to the backend on a short debounce so a fast
// drag gesture doesn't spam the API with every intermediate position.
export default function NextReadsPage() {
  const [books, setBooks] = useState([]);
  const [status, setStatus] = useState('loading');
  const saveTimeout = useRef(null);

  async function load() {
    setStatus('loading');
    try {
      const data = await api.get('/next-reads');
      setBooks(data);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }

  useEffect(() => { load(); }, []);

  function handleReorder(newOrder) {
    setBooks(newOrder);
    clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => {
      api.put('/next-reads/reorder', { orderedIds: newOrder.map((b) => b.id) }).catch(() => {});
    }, 500);
  }

  async function handleRemove(id) {
    const previous = books;
    setBooks((current) => current.filter((b) => b.id !== id));
    try {
      await api.del(`/next-reads/${id}`);
    } catch {
      setBooks(previous);
    }
  }

  return (
    <div className="next-reads-page">
      <section className="page-hero">
        <p className="hero-kicker">My Next Reads</p>
        <h1 className="hero-title">Your Next Destinations</h1>
        <p className="hero-lede">
          Books you've saved along the way — drag to reorder, and find them
          wherever you like to buy books.
        </p>
      </section>

      {status === 'loading' && <p className="dna-empty">Gathering your next reads…</p>}
      {status === 'error' && <p className="dna-empty">Something interrupted that thought — try refreshing.</p>}
      {status === 'ready' && books.length === 0 && (
        <p className="dna-empty">
          Nothing saved yet — look for "Add to Next Reads" wherever PageTurner recommends a book.
        </p>
      )}

      {status === 'ready' && books.length > 0 && (
        <Reorder.Group as="ul" axis="y" values={books} onReorder={handleReorder} className="next-reads-list">
          {books.map((book, index) => (
            <Reorder.Item key={book.id} value={book} as="li" className="next-reads-item">
              <span className="next-reads-rank">{index + 1}</span>
              <div className="next-reads-cover">
                {book.coverUrl
                  ? <img src={book.coverUrl} alt="" draggable={false} />
                  : <BookCoverFallback title={book.title} genre={book.genre} />}
              </div>
              <div className="next-reads-body">
                <h4>{book.title}</h4>
                {book.author && <p className="next-reads-author">{book.author}</p>}
                {book.reason && <p className="next-reads-reason">{book.reason}</p>}
              </div>
              <div className="next-reads-actions">
                {book.infoLink && (
                  <a
                    href={book.infoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="preview-link"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    Find this book →
                  </a>
                )}
                <button
                  className="next-reads-remove"
                  onClick={() => handleRemove(book.id)}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label={`Remove ${book.title}`}
                >
                  ✕
                </button>
              </div>
            </Reorder.Item>
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}
