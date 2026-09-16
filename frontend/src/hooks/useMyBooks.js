import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { fetchCovers } from '../api/catalog';

// Fetches the signed-in user's shelf and lazily enriches it with cover art
// from Google Books. Shared by any page that displays the user's own books
// (My Shelf, the Constellation) so both stay in sync with the same fetch/
// enrich logic instead of duplicating it.
export default function useMyBooks() {
  const [books, setBooks] = useState([]);
  const [status, setStatus] = useState('loading');

  // Cover art loads in a second pass so books appear immediately with
  // genre-tinted placeholders, then swap in real covers as they resolve.
  const enrichCovers = useCallback(async (target) => {
    if (target.length === 0) return;
    try {
      const covers = await fetchCovers(target.map((b) => ({ id: b.id, title: b.title, author: b.author })));
      setBooks((current) => current.map((b) => (covers[b.id] ? { ...b, ...covers[b.id] } : b)));
    } catch (err) {
      console.error('Cover lookup failed:', err);
    }
  }, []);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const raw = await api.get('/books');
      setBooks(raw);
      setStatus('ready');
      enrichCovers(raw);
    } catch {
      setStatus('error');
    }
  }, [enrichCovers]);

  useEffect(() => { load(); }, [load]);

  return { books, setBooks, status, reload: load, enrichCovers };
}
