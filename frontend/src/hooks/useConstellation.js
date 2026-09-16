import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { fetchCovers } from '../api/catalog';

// Like useMyBooks, but fetches the constellation's real layout — each
// book's [x, y] from a PCA reduction of its embedding, plus nearest-
// neighbor similarity edges (backend/routes/constellation.js) — instead of
// the shelf's plain list, then enriches with the same cover-art lookup.
export default function useConstellation() {
  const [books, setBooks] = useState([]);
  const [edges, setEdges] = useState([]);
  const [status, setStatus] = useState('loading');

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
      const data = await api.get('/constellation');
      setBooks(data.books);
      setEdges(data.edges);
      setStatus('ready');
      enrichCovers(data.books);
    } catch {
      setStatus('error');
    }
  }, [enrichCovers]);

  useEffect(() => { load(); }, [load]);

  return { books, edges, status, reload: load };
}
