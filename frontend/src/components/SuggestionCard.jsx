import NextReadsButton from './NextReadsButton';

// The shared "title / author / reason + save button" card, used everywhere
// a small list of suggestions is shown: Mood → Read, Blend's three
// generated categories, and Reading Challenges. Not used by Next Chapter or
// Compatibility, which have their own richer single-book layouts.
export default function SuggestionCard({ book, source }) {
  return (
    <div className="mood-suggestion">
      <h4>{book.title}</h4>
      {book.author && <p className="mood-suggestion-author">{book.author}</p>}
      <p className="mood-suggestion-reason">{book.reason}</p>
      <NextReadsButton book={book} source={source} />
    </div>
  );
}

export function SuggestionList({ books, source }) {
  return (
    <div className="mood-suggestions">
      {books.map((book, i) => (
        <SuggestionCard key={i} book={book} source={source} />
      ))}
    </div>
  );
}
