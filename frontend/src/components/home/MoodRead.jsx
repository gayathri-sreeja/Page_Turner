import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import BookCoverFallback from '../discovery/BookCoverFallback';
import NextReadsButton from '../NextReadsButton';
import { SuggestionList } from '../SuggestionCard';

// The intent text and retrieval strategy per mood live server-side
// (backend/routes/suggest.js) so the backend owns "query understanding" —
// this just needs the id and the loading copy. "Can't Decide" retrieves
// books most representative of the user's overall taste; "Surprise Me"
// retrieves their own well-rated outliers — both computed from a real
// rating-weighted user profile vector, not just different prompt wording.
const MOODS = [
  { id: 'escape', label: 'Escape', loadingText: 'Looking for somewhere to escape into…' },
  { id: 'think', label: 'Think', loadingText: 'Looking for something to make you think…' },
  { id: 'feel', label: 'Feel', loadingText: 'Looking for something that will move you…' },
  { id: 'comfort', label: 'Comfort', loadingText: 'Looking for something comforting…' },
  { id: 'hooked', label: 'Get Hooked', loadingText: "Looking for something you won't want to put down…" },
  { id: 'discover', label: 'Discover', loadingText: 'Looking for something new to discover…' },
  { id: 'undecided', label: "Can't Decide", loadingText: 'Weighing your whole reading history…' },
  { id: 'surprise', label: 'Surprise Me', loadingText: 'Digging up one of your own hidden outliers…' },
];

// selectedId === null (or 'nextchapter') means the homepage's proactive,
// no-interaction-required pick is showing — a single book, ranked from the
// user's whole taste profile, with a richer explanation and a real cover.
// Choosing a mood chip replaces it with that mood's 2-suggestion result.
export default function MoodRead() {
  const [selectedId, setSelectedId] = useState(null);
  const [state, setState] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [intro, setIntro] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  const loadRecommendation = useCallback(async (moodId) => {
    setSelectedId(moodId);
    setState('loading');
    try {
      const data = await api.post('/suggest', { mood: moodId });
      setIntro(data.message);
      setSuggestions(data.suggestions || []);
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => { loadRecommendation('nextchapter'); }, [loadRecommendation]);

  const activeMood = MOODS.find((m) => m.id === selectedId);
  const isNextChapter = selectedId === null || selectedId === 'nextchapter';
  const nextChapterBook = suggestions[0];

  return (
    <section className="mood-section">
      <p className="hero-kicker">Your Next Chapter</p>
      <h2 className="mood-question">What are you in the mood to read?</h2>

      <div className="mood-options" role="radiogroup" aria-label="Reading mood">
        {MOODS.map((mood) => (
          <button
            key={mood.id}
            type="button"
            role="radio"
            aria-checked={selectedId === mood.id}
            className={`mood-option${selectedId === mood.id ? ' is-selected' : ''}`}
            onClick={() => loadRecommendation(mood.id)}
          >
            {mood.label}
          </button>
        ))}
      </div>

      <div className="mood-result">
        {state === 'loading' && (
          <div className="mood-result-loading">
            <div className="discovery-spinner" />
            <p>{isNextChapter ? 'Finding your next chapter…' : activeMood?.loadingText}</p>
          </div>
        )}

        {state === 'error' && (
          <div className="mood-result-error">
            <p>That thought got interrupted — try again.</p>
            <button className="btn-primary" onClick={() => loadRecommendation(selectedId)}>
              Try again
            </button>
          </div>
        )}

        {state === 'ready' && isNextChapter && nextChapterBook && (
          <div className="next-chapter-card">
            <div className="next-chapter-cover">
              {nextChapterBook.coverUrl
                ? <img src={nextChapterBook.coverUrl} alt="" />
                : <BookCoverFallback title={nextChapterBook.title} genre={null} />}
            </div>
            <div className="next-chapter-body">
              <h3 className="next-chapter-title">{nextChapterBook.title}</h3>
              <p className="next-chapter-author">{nextChapterBook.author}</p>
              <p className="next-chapter-reason">{nextChapterBook.reason}</p>
              <div className="next-chapter-actions">
                {nextChapterBook.infoLink && (
                  <a
                    className="preview-link"
                    href={nextChapterBook.infoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Find this book →
                  </a>
                )}
                <NextReadsButton book={nextChapterBook} source="next_chapter" />
              </div>
            </div>
          </div>
        )}

        {state === 'ready' && !isNextChapter && (
          <div className="mood-result-ready">
            {intro && <p className="mood-result-intro">{intro}</p>}
            <SuggestionList books={suggestions} source={selectedId} />
          </div>
        )}
      </div>
    </section>
  );
}
