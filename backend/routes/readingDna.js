const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { getCompletion } = require('../services/ai');

const router = express.Router();

// Below this many rated books, a narrative would just be generic filler —
// better to say nothing than fake insight.
const MIN_RATED_FOR_NARRATIVE = 3;

// GET /reading-dna — real stats computed from the user's shelf, plus a
// short LLM narrative that's grounded strictly in that data (reviews,
// ratings, genres, and cached Google Books descriptions) once there's
// enough of it to say something specific rather than generic.
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows: books } = await pool.query(
      `SELECT b.title, b.author, b.genre, b.rating, b.review, b.date_read, bc.description
       FROM books b
       LEFT JOIN book_cover_cache bc ON bc.book_id = b.id
       WHERE b.user_id = $1`,
      [req.user.userId]
    );

    const stats = computeStats(books);

    let narrative = null;
    let themes = [];
    const rated = books.filter((b) => b.rating != null);
    if (rated.length >= MIN_RATED_FOR_NARRATIVE) {
      try {
        const result = await synthesizeNarrative(rated);
        narrative = result.narrative;
        themes = result.themes || [];
      } catch (err) {
        // Non-fatal — the page is still useful with just the real stats.
        console.error('Reading DNA narrative synthesis failed:', err.message);
      }
    }

    res.json({ stats, narrative, themes });
  } catch (err) {
    console.error('GET /reading-dna error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

function computeStats(books) {
  const total = books.length;
  const rated = books.filter((b) => b.rating != null);
  const avgRating = rated.length
    ? rated.reduce((sum, b) => sum + b.rating, 0) / rated.length
    : null;

  const genreCounts = new Map();
  for (const b of books) {
    const genre = b.genre?.trim() || 'Unspecified';
    genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
  }
  const genres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]);

  // Rough reading pace from the spread of date_read values — the schema
  // only has one date per book, so this is a coarse "books per month" over
  // the span they've logged, not a real cadence/concurrency model.
  const dates = books
    .filter((b) => b.date_read)
    .map((b) => new Date(b.date_read))
    .sort((a, b) => a - b);

  let booksPerMonth = null;
  if (dates.length >= 2) {
    const spanMonths = Math.max(
      1,
      (dates[dates.length - 1] - dates[0]) / (1000 * 60 * 60 * 24 * 30)
    );
    booksPerMonth = dates.length / spanMonths;
  }

  return { total, avgRating, genres, booksPerMonth };
}

// Grounds Gemini strictly in the reader's own reviews, ratings, and (where
// already cached from a cover lookup) each book's public description —
// never asked to invent details the data doesn't support.
async function synthesizeNarrative(books) {
  const context = books
    .map((b, i) => {
      const lines = [
        `${i + 1}. "${b.title}"${b.author ? ` by ${b.author}` : ''} — ${b.genre || 'Unspecified'}, ${b.rating}/5 stars`,
      ];
      if (b.review) lines.push(`   Their review: "${b.review}"`);
      if (b.description) lines.push(`   Public description: "${b.description.slice(0, 300)}"`);
      return lines.join('\n');
    })
    .join('\n');

  const system = `You are analyzing one reader's actual book history to describe their reading identity.
Base everything strictly on the data below — do not invent details it doesn't support.

BOOKS THEY'VE RATED
${context}

INSTRUCTIONS
Write a short, specific, insightful 2-4 sentence narrative describing what kind of reader this person is, grounded only in patterns actually visible above (their reviews, the books' genres and descriptions, and what they rated highly vs. not). Avoid generic filler like "you love a good story." Don't just restate raw stats (genre names, counts, ratings) — focus on qualitative patterns: recurring themes, what draws them in, what they seem to value in a book.
Also list 3-5 short theme or interest tags (2-4 words each) that recur across what they've read.

Respond with valid JSON only. No markdown fences. Exactly this shape:
{ "narrative": "...", "themes": ["...", "..."] }`;

  const raw = await getCompletion({ system, message: 'Describe this reader.' });
  const cleaned = raw.replace(/^```json\s*|\s*```$/g, '').trim();
  return JSON.parse(cleaned);
}

module.exports = router;
