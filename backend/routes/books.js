const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { embed } = require('../services/embedder');

const router = express.Router();

// Every route in this file requires a valid JWT
router.use(authenticate);

// Builds the text that gets embedded for a book.
// We combine all the semantic fields so the vector captures both
// what the book is (title/genre) and how the user felt about it (rating/review).
function buildEmbedText(book) {
  const parts = [book.title];
  if (book.genre)  parts.push(book.genre);
  if (book.rating) parts.push(`rated ${book.rating} out of 5`);
  if (book.review) parts.push(book.review);
  return parts.join('. ');
}

// GET /books — all books for the logged-in user, newest first
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, title, author, genre, rating, review, date_read, created_at
       FROM books
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('GET /books error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /books — add a book to the shelf and embed it for RAG
// Body: { title, author?, genre?, rating?, review?, date_read? }
router.post('/', async (req, res) => {
  const { title, author, genre, rating, review, date_read } = req.body;

  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (rating !== undefined && (rating < 1 || rating > 5)) {
    return res.status(400).json({ error: 'rating must be between 1 and 5' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO books (user_id, title, author, genre, rating, review, date_read)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.user.userId, title, author ?? null, genre ?? null,
       rating ?? null, review ?? null, date_read ?? null]
    );
    const book = result.rows[0];

    // Generate and store the embedding so this book is searchable via RAG.
    // We do this after INSERT so we have the book's id to reference.
    const embedding = await embed(buildEmbedText(book));
    await pool.query(
      `INSERT INTO book_embeddings (book_id, embedding) VALUES ($1, $2::vector)`,
      [book.id, JSON.stringify(embedding)]
    );

    res.status(201).json(book);
  } catch (err) {
    console.error('POST /books error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /books/:id — update any subset of fields, re-embed if semantic fields changed
// Body: { title?, author?, genre?, rating?, review?, date_read? }
router.put('/:id', async (req, res) => {
  const bookId = parseInt(req.params.id, 10);
  const { title, author, genre, rating, review, date_read } = req.body;

  if (rating !== undefined && (rating < 1 || rating > 5)) {
    return res.status(400).json({ error: 'rating must be between 1 and 5' });
  }

  try {
    // COALESCE keeps the existing value when a field is omitted from the request.
    // AND user_id = $8 ensures users can only edit their own books.
    const result = await pool.query(
      `UPDATE books
       SET
         title     = COALESCE($1, title),
         author    = COALESCE($2, author),
         genre     = COALESCE($3, genre),
         rating    = COALESCE($4, rating),
         review    = COALESCE($5, review),
         date_read = COALESCE($6, date_read)
       WHERE id = $7 AND user_id = $8
       RETURNING *`,
      [title, author, genre, rating, review, date_read, bookId, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Book not found' });
    }
    const updatedBook = result.rows[0];

    // Re-embed only when fields that affect semantic meaning were updated.
    // ON CONFLICT handles the case where an embedding already exists (upsert).
    const semanticFieldChanged = title !== undefined || genre !== undefined ||
                                  rating !== undefined || review !== undefined;
    if (semanticFieldChanged) {
      const embedding = await embed(buildEmbedText(updatedBook));
      await pool.query(
        `INSERT INTO book_embeddings (book_id, embedding)
         VALUES ($1, $2::vector)
         ON CONFLICT (book_id) DO UPDATE
           SET embedding = EXCLUDED.embedding, created_at = NOW()`,
        [updatedBook.id, JSON.stringify(embedding)]
      );
    }

    // A cached cover is looked up by title/author — if either changed, the
    // old cache entry may no longer match this book, so drop it and let the
    // next /catalog/covers call look it up fresh.
    if (title !== undefined || author !== undefined) {
      await pool.query(`DELETE FROM book_cover_cache WHERE book_id = $1`, [updatedBook.id]);
    }

    res.json(updatedBook);
  } catch (err) {
    console.error('PUT /books/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /books/:id
// book_embeddings row is removed automatically via ON DELETE CASCADE
router.delete('/:id', async (req, res) => {
  const bookId = parseInt(req.params.id, 10);

  try {
    const result = await pool.query(
      `DELETE FROM books WHERE id = $1 AND user_id = $2 RETURNING id`,
      [bookId, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Book not found' });
    }
    res.json({ message: 'Book deleted', id: bookId });
  } catch (err) {
    console.error('DELETE /books/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
