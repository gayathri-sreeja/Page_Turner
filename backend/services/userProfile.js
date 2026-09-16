const pool = require('../db');

const EMBEDDING_DIMS = 384; // matches book_embeddings.embedding vector(384) in schema.sql

// Every rated book's embedding (plus its rating and genre, for callers that
// need those too) — pg has no built-in parser for the pgvector type, so it
// comes back as its text form, "[0.01,0.02,...]", which happens to be valid
// JSON. Split out from getUserProfileVector so a caller that needs both the
// profile vector AND the individual book vectors (like Compatibility, which
// calibrates against the spread of the user's own similarities) doesn't run
// the same query twice.
async function getRatedBookVectors(userId) {
  const { rows } = await pool.query(
    `SELECT be.embedding, b.rating, b.genre
     FROM book_embeddings be
     JOIN books b ON b.id = be.book_id
     WHERE b.user_id = $1 AND b.rating IS NOT NULL`,
    [userId]
  );
  return rows.map((r) => ({ embedding: JSON.parse(r.embedding), rating: r.rating, genre: r.genre }));
}

// A single vector summarizing everything the user has rated — a rating-
// weighted mean of their book embeddings, re-normalized to unit length so
// it stays comparable via cosine distance to individual book embeddings.
// Unrated books are excluded: there's no positive/negative signal to weight
// them by. Returns null for a user with no rated books yet.
function computeProfileFromVectors(vectors) {
  if (vectors.length === 0) return null;

  const sum = new Array(EMBEDDING_DIMS).fill(0);
  let totalWeight = 0;

  for (const { embedding, rating } of vectors) {
    for (let i = 0; i < EMBEDDING_DIMS; i++) sum[i] += embedding[i] * rating;
    totalWeight += rating;
  }

  const mean = sum.map((v) => v / totalWeight);
  const magnitude = Math.sqrt(mean.reduce((s, v) => s + v * v, 0));
  return magnitude > 0 ? mean.map((v) => v / magnitude) : mean;
}

async function getUserProfileVector(userId) {
  return computeProfileFromVectors(await getRatedBookVectors(userId));
}

// Both the profile vector and every book_embeddings row are unit-normalized
// (embed() always normalizes; computeProfileFromVectors renormalizes the
// mean), so a plain dot product equals cosine similarity — no need to
// divide by magnitudes.
function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

module.exports = { getUserProfileVector, getRatedBookVectors, computeProfileFromVectors, dot };
