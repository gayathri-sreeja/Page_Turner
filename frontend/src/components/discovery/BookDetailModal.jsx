import { motion, AnimatePresence } from 'framer-motion';
import StarRating from '../StarRating';
import BookCoverFallback from './BookCoverFallback';

export default function BookDetailModal({ book, onEdit, onDelete, onClose }) {
  return (
    <AnimatePresence>
      {book && (
        <motion.div
          className="book-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="book-detail-panel"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="book-detail-close" onClick={onClose} aria-label="Close">✕</button>

            <div className="book-detail-cover">
              {book.coverUrl
                ? <img src={book.coverUrl} alt="" />
                : <BookCoverFallback title={book.title} genre={book.genre} />}
            </div>

            <div className="book-detail-body">
              <h2 className="book-detail-title">{book.title}</h2>
              {book.author && <p className="book-detail-author">{book.author}</p>}

              <div className="book-detail-meta">
                {book.genre && <span className="book-genre">{book.genre}</span>}
                {book.rating && (
                  <span className="book-detail-rating">
                    <StarRating value={Math.round(book.rating)} readOnly />
                    <span>{book.rating.toFixed(1)}</span>
                  </span>
                )}
              </div>

              {book.review && (
                <p className="book-detail-review">“{book.review}”</p>
              )}

              {book.description && (
                <p className="book-detail-description">
                  {book.description.length > 420 ? `${book.description.slice(0, 420)}…` : book.description}
                </p>
              )}

              <div className="book-detail-actions">
                {onEdit && (
                  <button className="btn-edit" onClick={onEdit}>✏️ Edit</button>
                )}
                {onDelete && (
                  <button
                    className="btn-delete-book"
                    onClick={() => {
                      if (window.confirm(`Remove "${book.title}" from your shelf?`)) onDelete();
                    }}
                  >
                    🗑️ Delete
                  </button>
                )}
                {book.infoLink && (
                  <a
                    className="btn-find"
                    href={book.infoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    🔗 Find This Book
                  </a>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
