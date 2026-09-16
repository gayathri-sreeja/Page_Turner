const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { lookupBook } = require('../services/googleBooks');

const router = express.Router();
router.use(authenticate);

// GET /next-reads — the user's saved books, in their own ranked order
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM next_reads WHERE user_id = $1 ORDER BY position ASC`,
      [req.user.userId]
    );
    res.json(rows.map(formatRow));
  } catch (err) {
    console.error('GET /next-reads error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /next-reads — Body: { title, author?, reason?, source?, coverUrl?, infoLink?, genre? }
// Saves a book recommended anywhere in the app. Most callers only have
// title/author/reason (a suggestion card) — this enriches with a real cover
// and purchase link via the same Google Books lookup used elsewhere, so
// Next Reads always looks complete regardless of where the save happened.
router.post('/', async (req, res) => {
  const { title, author, reason, source, coverUrl, infoLink, genre } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'title is required' });

  try {
    const { rows: dupe } = await pool.query(
      `SELECT id FROM next_reads
       WHERE user_id = $1 AND LOWER(title) = LOWER($2)
         AND LOWER(COALESCE(author, '')) = LOWER(COALESCE($3, ''))`,
      [req.user.userId, title.trim(), author?.trim() || '']
    );
    if (dupe.length > 0) {
      return res.status(409).json({ error: 'Already in your Next Reads.' });
    }

    let finalCover = coverUrl ?? null;
    let finalInfoLink = infoLink ?? null;
    let finalGenre = genre ?? null;
    if (!finalCover || !finalInfoLink) {
      try {
        const match = await lookupBook(title, author);
        if (match) {
          finalCover = finalCover ?? match.coverUrl;
          finalInfoLink = finalInfoLink ?? match.infoLink;
          finalGenre = finalGenre ?? match.genre;
        }
      } catch (err) {
        // Best-effort — save without enrichment rather than fail the save.
        console.error('Next Reads enrichment lookup failed:', err.message);
      }
    }

    const { rows: maxPos } = await pool.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM next_reads WHERE user_id = $1`,
      [req.user.userId]
    );

    const { rows } = await pool.query(
      `INSERT INTO next_reads (user_id, title, author, genre, cover_url, info_link, reason, source, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        req.user.userId, title.trim(), author?.trim() || null, finalGenre,
        finalCover, finalInfoLink, reason || null, source || null, maxPos[0].next_position,
      ]
    );
    res.status(201).json(formatRow(rows[0]));
  } catch (err) {
    console.error('POST /next-reads error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /next-reads/reorder — Body: { orderedIds: [3, 1, 2, ...] }
router.put('/reorder', async (req, res) => {
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'orderedIds must be an array' });
  }

  try {
    await Promise.all(
      orderedIds.map((id, index) =>
        pool.query(
          `UPDATE next_reads SET position = $1 WHERE id = $2 AND user_id = $3`,
          [index, id, req.user.userId]
        )
      )
    );
    res.json({ message: 'Reordered.' });
  } catch (err) {
    console.error('PUT /next-reads/reorder error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /next-reads/:id
router.delete('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const { rows } = await pool.query(
      `DELETE FROM next_reads WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, req.user.userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Not found.' });
    res.json({ message: 'Removed.' });
  } catch (err) {
    console.error('DELETE /next-reads/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

function formatRow(row) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    coverUrl: row.cover_url,
    infoLink: row.info_link,
    reason: row.reason,
    source: row.source,
    position: row.position,
  };
}

module.exports = router;
