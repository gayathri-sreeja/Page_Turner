const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { lookupBook } = require('../services/googleBooks');

const router = express.Router();

// POST /catalog/covers — enrich the caller's own shelf books with real
// cover art. Body: { books: [{ id, title, author }] }.
// Results are cached in Postgres per book_id: once a book has been looked
// up (found or not), it's never queried again, so only newly-added shelf
// books ever spend part of Google's rate limit.
router.post('/covers', authenticate, async (req, res) => {
  const requested = Array.isArray(req.body.books) ? req.body.books : [];
  const ids = requested.map((b) => b.id).filter((id) => Number.isInteger(id));
  if (ids.length === 0) return res.json({});

  try {
    // Only ever act on book ids that actually belong to this user.
    const owned = await pool.query(
      `SELECT id FROM books WHERE id = ANY($1) AND user_id = $2`,
      [ids, req.user.userId]
    );
    const ownedIds = new Set(owned.rows.map((r) => r.id));
    const books = requested.filter((b) => ownedIds.has(b.id));

    const cached = await pool.query(
      `SELECT book_id, cover_url, info_link, description, rating, published_date
       FROM book_cover_cache WHERE book_id = ANY($1)`,
      [books.map((b) => b.id)]
    );
    const cacheMap = new Map(cached.rows.map((r) => [r.book_id, r]));

    const results = {};
    const toLookup = [];
    for (const book of books) {
      const hit = cacheMap.get(book.id);
      if (hit) {
        results[book.id] = {
          coverUrl: hit.cover_url,
          infoLink: hit.info_link,
          description: hit.description,
          googleRating: hit.rating,
          publishedDate: hit.published_date,
        };
      } else {
        toLookup.push(book);
      }
    }

    await Promise.all(
      toLookup.map(async (book) => {
        let match = null;
        try {
          match = await lookupBook(book.title, book.author);
        } catch (err) {
          // Transient failure (rate limit, network error) — leave this book
          // uncached so the next shelf load tries again, instead of locking
          // in a false "no cover found" forever.
          console.error(`Cover lookup failed for "${book.title}":`, err.message);
          results[book.id] = { coverUrl: null, infoLink: null, description: null, googleRating: null };
          return;
        }

        await pool.query(
          `INSERT INTO book_cover_cache (book_id, cover_url, info_link, description, rating, published_date)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (book_id) DO UPDATE
             SET cover_url = EXCLUDED.cover_url, info_link = EXCLUDED.info_link,
                 description = EXCLUDED.description, rating = EXCLUDED.rating,
                 published_date = EXCLUDED.published_date`,
          [book.id, match?.coverUrl ?? null, match?.infoLink ?? null, match?.description ?? null,
           match?.rating ?? null, match?.publishedDate ?? null]
        );

        results[book.id] = {
          coverUrl: match?.coverUrl ?? null,
          infoLink: match?.infoLink ?? null,
          description: match?.description ?? null,
          googleRating: match?.rating ?? null,
          publishedDate: match?.publishedDate ?? null,
        };
      })
    );

    res.json(results);
  } catch (err) {
    console.error('POST /catalog/covers error:', err);
    res.status(500).json({ error: 'Failed to load book covers' });
  }
});

module.exports = router;
