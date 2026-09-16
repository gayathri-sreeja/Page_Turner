import { Link } from 'react-router-dom';

function topGenre(books) {
  const counts = new Map();
  for (const b of books) {
    if (!b.genre) continue;
    counts.set(b.genre, (counts.get(b.genre) || 0) + 1);
  }
  let best = null;
  for (const entry of counts) {
    if (!best || entry[1] > best[1]) best = entry;
  }
  return best?.[0] ?? null;
}

// Real numbers derived from the user's own shelf — no invented personality,
// no fabricated insight. The deeper Reading DNA (pacing, complexity, themes)
// is Phase 5; this is the honest, cheap-to-compute version of it today.
export default function ReadingDnaPreview({ books }) {
  const rated = books.filter((b) => b.rating);
  const avgRating = rated.length
    ? (rated.reduce((sum, b) => sum + b.rating, 0) / rated.length).toFixed(1)
    : null;
  const genre = topGenre(books);

  const statLine = books.length === 0
    ? 'Add books to your shelf to start building your Reading DNA.'
    : [
        `${books.length} ${books.length === 1 ? 'book' : 'books'}`,
        genre && `mostly ${genre}`,
        avgRating && `${avgRating}★ average`,
      ].filter(Boolean).join(' · ');

  return (
    <section className="preview-panel">
      <p className="hero-kicker">Your Reading DNA</p>
      <h3 className="preview-title">What kind of reader are you?</h3>
      <p className="dna-stat-line">{statLine}</p>
      <Link to="/reading-dna" className="preview-link">Explore your Reading DNA →</Link>
    </section>
  );
}
