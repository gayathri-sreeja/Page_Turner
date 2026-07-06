import StarRating from './StarRating';

export default function BookCard({ book, onDelete }) {
  const dateLabel = book.date_read
    ? new Date(book.date_read).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : null;

  return (
    <div className="book-card">
      <div className="book-card-header">
        <h3 className="book-title">{book.title}</h3>
        <button className="btn-delete" onClick={() => onDelete(book.id)} title="Remove from shelf">
          ✕
        </button>
      </div>

      {book.author && <p className="book-author">by {book.author}</p>}

      <div className="book-meta">
        {book.genre && <span className="book-genre">{book.genre}</span>}
        {book.rating && <StarRating value={book.rating} readOnly />}
      </div>

      {book.review && <p className="book-review">"{book.review}"</p>}
      {dateLabel   && <p className="book-date">Read {dateLabel}</p>}
    </div>
  );
}
