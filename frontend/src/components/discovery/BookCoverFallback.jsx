import { hueForGenre } from '../../utils/hash';

// Shown when a book has no matched cover art (a shelf book Google Books
// couldn't confidently identify). Colored by genre so it still reads as
// "part of the collection" rather than a broken image.
export default function BookCoverFallback({ title, genre }) {
  const hue = hueForGenre(genre);
  return (
    <div
      className="cover-fallback"
      style={{ background: `linear-gradient(160deg, hsl(${hue}, 42%, 90%), hsl(${hue}, 50%, 74%))` }}
    >
      <span>{title}</span>
    </div>
  );
}
