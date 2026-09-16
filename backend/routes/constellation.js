const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { dot, projectTo2D } = require('../services/vectorMath');

const router = express.Router();

// Below this many books, PCA has too little to work with to find a
// meaningful second axis of variation — fall back to a deterministic
// scatter instead of a degenerate or misleading layout.
const MIN_BOOKS_FOR_PCA = 3;

// GET /constellation — real layout: each book's [x, y] position comes from
// PCA over its actual embedding (so books that read alike end up close
// together, not just books that share a genre label), and each book's edge
// is its true nearest neighbor by embedding similarity, not "nearest book
// with the same genre" like the old placeholder layout used.
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.id, b.title, b.author, b.genre, b.rating, be.embedding
       FROM books b
       JOIN book_embeddings be ON be.book_id = b.id
       WHERE b.user_id = $1`,
      [req.user.userId]
    );

    const embeddings = rows.map((r) => JSON.parse(r.embedding));
    const positions = embeddings.length >= MIN_BOOKS_FOR_PCA
      ? projectTo2D(embeddings)
      : fallbackPositions(rows);

    // Normalize so the whole layout fits within roughly [-1, 1] on both
    // axes — the frontend scales this to whatever pixel size the canvas is.
    const maxAbs = Math.max(0.001, ...positions.flat().map(Math.abs));
    const books = rows.map((r, i) => ({
      id: r.id,
      title: r.title,
      author: r.author,
      genre: r.genre,
      rating: r.rating,
      x: positions[i][0] / maxAbs,
      y: positions[i][1] / maxAbs,
    }));

    const edges = nearestNeighborEdges(rows, embeddings);

    res.json({ books, edges });
  } catch (err) {
    console.error('GET /constellation error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Deterministic hash-based scatter for a shelf too small to PCA meaningfully
// — same hashToUnit algorithm as the frontend's utils/hash.js, so a book's
// placement doesn't jump around between loads even in this fallback.
function fallbackPositions(rows) {
  return rows.map((r) => {
    const angle = hashToUnit(`${r.id}a`) * Math.PI * 2;
    const dist = 0.2 + hashToUnit(`${r.id}d`) * 0.6;
    return [Math.cos(angle) * dist, Math.sin(angle) * dist];
  });
}

function hashToUnit(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

// Each book connects to its single truest nearest neighbor by embedding
// cosine similarity — computed in-process since every embedding is already
// in memory for PCA, rather than issuing N separate pgvector queries.
function nearestNeighborEdges(rows, embeddings) {
  const edges = [];
  for (let i = 0; i < rows.length; i++) {
    let bestIndex = -1;
    let bestSim = -Infinity;
    for (let j = 0; j < rows.length; j++) {
      if (i === j) continue;
      const sim = dot(embeddings[i], embeddings[j]); // pre-normalized -> dot === cosine similarity
      if (sim > bestSim) {
        bestSim = sim;
        bestIndex = j;
      }
    }
    if (bestIndex >= 0) edges.push([rows[i].id, rows[bestIndex].id]);
  }
  return edges;
}

module.exports = router;
