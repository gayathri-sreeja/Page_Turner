import { useState, useEffect } from 'react';
import { api } from '../api/client';
import BookCard from '../components/BookCard';
import StarRating from '../components/StarRating';

const EMPTY_FORM = { title: '', author: '', genre: '', rating: 0, review: '', date_read: '' };

export default function ShelfPage() {
  const [books, setBooks]       = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm]         = useState(EMPTY_FORM);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  useEffect(() => {
    api.get('/books').then(setBooks).catch(console.error);
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = {
        title:     form.title,
        author:    form.author    || undefined,
        genre:     form.genre     || undefined,
        rating:    form.rating    || undefined,
        review:    form.review    || undefined,
        date_read: form.date_read || undefined,
      };
      const newBook = await api.post('/books', payload);
      setBooks([newBook, ...books]);
      setForm(EMPTY_FORM);
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api.del(`/books/${id}`);
      setBooks(books.filter((b) => b.id !== id));
    } catch (err) {
      console.error('Delete failed:', err);
    }
  }

  return (
    <main className="shelf-page">
      <div className="page-header">
        <h1>My Shelf</h1>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ Add Book'}
        </button>
      </div>

      {showForm && (
        <form className="add-book-form" onSubmit={handleSubmit}>
          <h2>Add a Book</h2>
          {error && <p className="error">{error}</p>}

          <input name="title"  placeholder="Title *"  value={form.title}  onChange={handleChange} required />
          <input name="author" placeholder="Author"   value={form.author} onChange={handleChange} />
          <input name="genre"  placeholder="Genre"    value={form.genre}  onChange={handleChange} />

          <div className="form-row">
            <label>Rating</label>
            <StarRating value={form.rating} onChange={(v) => setForm({ ...form, rating: v })} />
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
            {loading ? 'Saving…' : 'Save Book'}
          </button>
        </form>
      )}

      {books.length === 0 ? (
        <p className="empty-state">Your shelf is empty. Add your first book!</p>
      ) : (
        <div className="books-grid">
          {books.map((book) => (
            <BookCard key={book.id} book={book} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </main>
  );
}
