import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import StarRating from '../StarRating';

const EMPTY_FORM = { title: '', author: '', genre: '', rating: 0, review: '', date_read: '' };

function toFormState(book) {
  if (!book) return EMPTY_FORM;
  return {
    title: book.title,
    author: book.author || '',
    genre: book.genre || '',
    rating: book.rating || 0,
    review: book.review || '',
    date_read: book.date_read ? String(book.date_read).slice(0, 10) : '',
  };
}

// Shared by "+ Add Book" and the Edit action in the book detail panel —
// book is null for add, the existing record for edit. onSubmit does the
// actual POST/PUT so this component only owns form state and validation.
export default function BookFormModal({ isOpen, book, onSubmit, onClose }) {
  const [form, setForm] = useState(() => toFormState(book));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(book);

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      // Editing a book only needs to resend title/author when they actually
      // changed — the backend treats their presence as "changed" and drops
      // the cached cover lookup, which is wasted if the text is identical.
      const titleChanged = !isEdit || form.title !== book.title;
      const authorChanged = !isEdit || form.author !== (book.author || '');

      await onSubmit({
        ...(titleChanged && { title: form.title }),
        ...(authorChanged && { author: form.author || undefined }),
        genre: form.genre || undefined,
        rating: form.rating || undefined,
        review: form.review || undefined,
        date_read: form.date_read || undefined,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="book-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="book-form-panel"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="book-detail-close" onClick={onClose} aria-label="Close">✕</button>

            <form className="add-book-form" onSubmit={handleSubmit}>
              <h2>{isEdit ? 'Edit Book' : 'Add a Book'}</h2>
              {error && <p className="error">{error}</p>}

              <input name="title" placeholder="Title *" value={form.title} onChange={handleChange} required />
              <input name="author" placeholder="Author" value={form.author} onChange={handleChange} />
              <input name="genre" placeholder="Genre" value={form.genre} onChange={handleChange} />

              <div className="form-row">
                <label>Rating</label>
                <StarRating value={form.rating} onChange={(v) => setForm((f) => ({ ...f, rating: v }))} />
              </div>

              <textarea
                name="review"
                placeholder="Your review…"
                value={form.review}
                onChange={handleChange}
                rows={4}
              />

              <div className="form-row">
                <label>Date read</label>
                <input
                  type="date"
                  name="date_read"
                  value={form.date_read}
                  onChange={handleChange}
                  style={{ width: 'auto' }}
                />
              </div>

              <button className="btn-primary" type="submit" disabled={loading}>
                {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Save Book'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
