const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { getCompletion } = require('../services/ai');

const router = express.Router();
router.use(authenticate);

// A curated pool of common genres to check against a shelf for "genres this
// reader hasn't tried" — not exhaustive, just broad enough to reliably find
// gaps. Kept as literal genre names, not inferred/guessed at.
const COMMON_GENRES = [
  'Historical Fiction', 'Poetry', 'Biography', 'Mystery', 'Horror',
  'Literary Fiction', 'Fantasy', 'Science Fiction', 'Romance',
  'Nonfiction', 'Philosophy', 'Graphic Novel',
];

// GET /challenges/current — the active challenge, generating one if none
// exists. Progress is recomputed live from real shelf data on every call.
router.get('/current', async (req, res) => {
  try {
    let challenge = await getActiveChallenge(req.user.userId);
    if (!challenge) challenge = await createChallenge(req.user.userId);

    const progress = await computeProgress(req.user.userId, challenge);
    if (progress >= challenge.target_count && challenge.status === 'active') {
      await pool.query(
        `UPDATE challenges SET status = 'completed', completed_at = NOW() WHERE id = $1`,
        [challenge.id]
      );
      challenge.status = 'completed';
    }

    res.json(formatChallenge(challenge, progress));
  } catch (err) {
    console.error('GET /challenges/current error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /challenges/refresh — abandon the active challenge, generate a new one
router.post('/refresh', async (req, res) => {
  try {
    await pool.query(
      `UPDATE challenges SET status = 'abandoned' WHERE user_id = $1 AND status = 'active'`,
      [req.user.userId]
    );
    const challenge = await createChallenge(req.user.userId);
    const progress = await computeProgress(req.user.userId, challenge);
    res.json(formatChallenge(challenge, progress));
  } catch (err) {
    console.error('POST /challenges/refresh error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

async function getActiveChallenge(userId) {
  const { rows } = await pool.query(
    `SELECT * FROM challenges WHERE user_id = $1 AND status = 'active' ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

// Real progress, recomputed from the shelf every time rather than tracked
// via event hooks — simpler, and always correct even if a book's genre gets
// edited after the fact.
async function computeProgress(userId, challenge) {
  if (challenge.type === 'genre_explorer') {
    const { rows } = await pool.query(
      `SELECT COUNT(*) FROM books WHERE user_id = $1 AND genre = $2 AND created_at > $3`,
      [userId, challenge.target_value, challenge.created_at]
    );
    return parseInt(rows[0].count, 10);
  }

  // 'through_the_decades' — decade comes from the cached Google Books
  // publishedDate, which only exists once a cover lookup has run for that
  // book (i.e. after a visit to Shelf/Constellation) — a real, if slightly
  // lagged, dependency rather than an instantly-live one.
  const decade = parseInt(challenge.target_value, 10);
  const { rows } = await pool.query(
    `SELECT COUNT(*) FROM books b
     JOIN book_cover_cache bc ON bc.book_id = b.id
     WHERE b.user_id = $1 AND b.created_at > $2
       AND bc.published_date ~ '^\\d{4}'
       AND (SUBSTRING(bc.published_date FROM '^\\d{4}')::int / 10) * 10 = $3`,
    [userId, challenge.created_at, decade]
  );
  return parseInt(rows[0].count, 10);
}

async function createChallenge(userId) {
  const { rows: books } = await pool.query(
    `SELECT b.title, b.author, b.genre, b.rating, bc.published_date
     FROM books b
     LEFT JOIN book_cover_cache bc ON bc.book_id = b.id
     WHERE b.user_id = $1`,
    [userId]
  );

  const target = pickTarget(books);

  const suggestions = await suggestChallengeBooks(books, target.criteria).catch((err) => {
    console.error('Challenge suggestion generation failed:', err.message);
    return [];
  });

  const { rows } = await pool.query(
    `INSERT INTO challenges (user_id, type, title, description, target_value, target_count, suggestions)
     VALUES ($1, $2, $3, $4, $5, 1, $6)
     RETURNING *`,
    [userId, target.type, target.title, target.description, target.targetValue, JSON.stringify(suggestions)]
  );
  return rows[0];
}

// Decides what kind of challenge to offer: an unexplored genre first (most
// reliable signal, no external data dependency), a decade never read from
// second, and — for a reader who has genuinely covered both — their own
// least-explored genre rather than leaving them without a challenge at all.
function pickTarget(books) {
  const exploredGenres = new Set(books.map((b) => b.genre).filter(Boolean));
  const unexploredGenres = COMMON_GENRES.filter((g) => !exploredGenres.has(g));

  const exploredDecades = new Set(
    books
      .map((b) => (b.published_date && /^\d{4}/.test(b.published_date)
        ? Math.floor(parseInt(b.published_date.slice(0, 4), 10) / 10) * 10
        : null))
      .filter((d) => d !== null)
  );
  const currentDecade = Math.floor(new Date().getFullYear() / 10) * 10;
  const candidateDecades = [];
  for (let d = 1900; d < currentDecade; d += 10) {
    if (!exploredDecades.has(d)) candidateDecades.push(d);
  }

  if (unexploredGenres.length > 0) {
    const genre = unexploredGenres[Math.floor(Math.random() * unexploredGenres.length)];
    return {
      type: 'genre_explorer',
      targetValue: genre,
      title: `Genre Explorer: ${genre}`,
      description: `Read one ${genre} book — a genre that hasn't shown up on your shelf yet.`,
      criteria: `a ${genre} book`,
    };
  }

  if (candidateDecades.length > 0) {
    const decade = candidateDecades[Math.floor(Math.random() * candidateDecades.length)];
    return {
      type: 'through_the_decades',
      targetValue: String(decade),
      title: `Through the Decades: the ${decade}s`,
      description: `Read one book originally published in the ${decade}s — a decade you haven't read from yet.`,
      criteria: `a book originally published in the ${decade}s`,
    };
  }

  const genreCounts = new Map();
  for (const b of books) {
    if (b.genre) genreCounts.set(b.genre, (genreCounts.get(b.genre) || 0) + 1);
  }
  const leastExplored = [...genreCounts.entries()].sort((a, b) => a[1] - b[1])[0];
  const genre = leastExplored?.[0] || COMMON_GENRES[0];
  return {
    type: 'genre_explorer',
    targetValue: genre,
    title: `Genre Explorer: ${genre}`,
    description: `Read another ${genre} book — one of the genres you've explored the least.`,
    criteria: `a ${genre} book`,
  };
}

async function suggestChallengeBooks(books, criteria) {
  const top = books.filter((b) => b.rating).sort((a, b) => b.rating - a.rating).slice(0, 12);
  const context = top.length
    ? top.map((b) => `"${b.title}"${b.author ? ` by ${b.author}` : ''}${b.genre ? ` — ${b.genre}` : ''}, ${b.rating}/5`).join('\n')
    : 'No rated books yet.';

  const system = `You are recommending books for a reading challenge that nudges someone gently outside their usual habits.

READER'S SHELF (title — genre, rating):
${context}

CHALLENGE
Suggest exactly 2 books that are ${criteria}, chosen specifically because they'd likely appeal to THIS reader given their shelf above — not just generic picks for the category. Briefly explain the connection to something they already enjoy.
Never suggest a book already on their shelf.

Respond with valid JSON only. No markdown fences. Exactly this shape:
{ "books": [ { "title": "...", "author": "...", "reason": "..." } ] }`;

  const raw = await getCompletion({ system, message: 'Suggest challenge books.' });
  const cleaned = raw.replace(/^```json\s*|\s*```$/g, '').trim();
  const parsed = JSON.parse(cleaned);
  return parsed.books || [];
}

function formatChallenge(challenge, progress) {
  return {
    id: challenge.id,
    type: challenge.type,
    title: challenge.title,
    description: challenge.description,
    targetCount: challenge.target_count,
    progress,
    status: challenge.status,
    suggestions: challenge.suggestions,
  };
}

module.exports = { pickTarget };
