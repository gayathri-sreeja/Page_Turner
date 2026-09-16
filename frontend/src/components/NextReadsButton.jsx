import { useState } from 'react';
import { api } from '../api/client';

// Dropped into any suggestion card anywhere in the app (Mood/Next Chapter,
// Compatibility, Blend, Challenges, chat) — saves to POST /next-reads, which
// enriches with a real cover/purchase link server-side if this card didn't
// already have one.
export default function NextReadsButton({ book, source }) {
  const [state, setState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'

  async function handleClick() {
    setState('saving');
    try {
      await api.post('/next-reads', {
        title: book.title,
        author: book.author,
        reason: book.reason,
        coverUrl: book.coverUrl,
        infoLink: book.infoLink,
        genre: book.genre,
        source,
      });
      setState('saved');
    } catch (err) {
      setState(err.message?.toLowerCase().includes('already') ? 'saved' : 'error');
    }
  }

  if (state === 'saved') {
    return <span className="next-reads-saved">Saved to Next Reads</span>;
  }

  return (
    <button className="next-reads-btn" onClick={handleClick} disabled={state === 'saving'}>
      {state === 'saving' ? 'Saving…' : state === 'error' ? 'Try again' : '+ Add to Next Reads'}
    </button>
  );
}
