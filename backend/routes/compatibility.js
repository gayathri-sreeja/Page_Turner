const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { embed } = require('../services/embedder');
const { getCompletion } = require('../services/ai');
const { getRatedBookVectors, computeProfileFromVectors, dot } = require('../services/userProfile');
const { lookupBook } = require('../services/googleBooks');

const router = express.Router();

// Below this many rated books, min/max similarity within the user's own
// shelf is too unstable to calibrate a percentage against (with 1-2 books
// the range can be near-zero, or a single point).
const MIN_RATED_FOR_CALIBRATION = 3;
// Empirically reasonable bounds for MiniLM cosine similarity between two
// book-description embeddings — used as a fallback scale only when there
// isn't enough of the user's own data to calibrate against instead.
const FALLBACK_MIN_SIM = 0.2;
const FALLBACK_MAX_SIM = 0.6;

const SCORE_ADJUST = { disliked: -25, favourite: 10, topShelfGenre: 5 };

// POST /compatibility — score how well an arbitrary book (not necessarily
// on the user's shelf) fits their taste.
// Body: { title, author? }
router.post('/', authenticate, async (req, res) => {
  const { title, author } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });

  try {
    const ratedVectors = await getRatedBookVectors(req.user.userId);
    const profile = computeProfileFromVectors(ratedVectors);
    if (!profile) {
      return res.status(422).json({
        error: 'Rate a few books on your shelf first — Compatibility needs to know your taste before it can compare anything to it.',
      });
    }

    let match;
    try {
      match = await lookupBook(title, author);
    } catch (err) {
      console.error('Compatibility lookup failed:', err.message);
      return res.status(502).json({ error: 'Could not reach the book catalog — try again in a moment.' });
    }
    if (!match) {
      return res.status(404).json({
        error: `Couldn't find "${title}" — try a more specific title, or add the author.`,
      });
    }

    // Step 1: embed the candidate exactly like a shelf book (title + genre +
    // its public description standing in for a review, since we have none).
    const candidateText = [match.title, match.genre, match.description].filter(Boolean).join('. ') || match.title;
    const candidateEmbedding = await embed(candidateText);
    const candidateSim = dot(candidateEmbedding, profile);

    // Step 2: calibrate that similarity into a percentage — relative to how
    // similar this reader's OWN rated books are to their OWN profile, so
    // "70%" means "about as close to your usual taste as your favorites
    // usually are," not an arbitrary global cutoff.
    const ownSims = ratedVectors.map((v) => dot(v.embedding, profile));
    let minSim = Math.min(...ownSims);
    let maxSim = Math.max(...ownSims);
    if (ratedVectors.length < MIN_RATED_FOR_CALIBRATION || maxSim - minSim < 0.05) {
      minSim = FALLBACK_MIN_SIM;
      maxSim = FALLBACK_MAX_SIM;
    }
    let score = Math.round(((candidateSim - minSim) / (maxSim - minSim)) * 100);
    score = Math.max(0, Math.min(100, score));

    // Step 3: a small, explicit nudge from stated preferences and genre
    // history — the embedding similarity alone doesn't know what the user
    // has explicitly said they dislike.
    const { rows: prefRows } = await pool.query(
      'SELECT favourite_genres, disliked_genres FROM user_preferences WHERE user_id = $1',
      [req.user.userId]
    );
    const prefs = prefRows[0] || { favourite_genres: [], disliked_genres: [] };

    const genreCounts = new Map();
    for (const v of ratedVectors) {
      if (v.genre) genreCounts.set(v.genre, (genreCounts.get(v.genre) || 0) + 1);
    }
    const topGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => g);

    if (match.genre && prefs.disliked_genres?.includes(match.genre)) score += SCORE_ADJUST.disliked;
    else if (match.genre && prefs.favourite_genres?.includes(match.genre)) score += SCORE_ADJUST.favourite;
    else if (match.genre && topGenres.includes(match.genre)) score += SCORE_ADJUST.topShelfGenre;
    score = Math.max(0, Math.min(100, score));

    const label = score >= 70 ? 'Comfort' : score >= 40 ? 'Explore' : 'Wild Card';

    // Step 4: ground the explanation in the user's own nearest-by-embedding
    // books, so it can say "similar to X, which you rated 5/5" concretely.
    const { rows: nearestOwn } = await pool.query(
      `SELECT b.title, b.author, b.genre, b.rating, b.review
       FROM book_embeddings be
       JOIN books b ON b.id = be.book_id
       WHERE b.user_id = $1 AND b.rating IS NOT NULL
       ORDER BY be.embedding <=> $2::vector
       LIMIT 3`,
      [req.user.userId, JSON.stringify(candidateEmbedding)]
    );

    const explanation = await explainCompatibility({ candidate: match, score, label, prefs, nearestOwn });

    res.json({
      title: match.title,
      author: match.author,
      genre: match.genre,
      coverUrl: match.coverUrl,
      infoLink: match.infoLink,
      score,
      label,
      explanation,
    });
  } catch (err) {
    console.error('POST /compatibility error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// The score and label are already decided (above) — this only explains why,
// grounded in the reader's own shelf, so it can never contradict the number.
async function explainCompatibility({ candidate, score, label, prefs, nearestOwn }) {
  const favGenres = prefs.favourite_genres?.length ? prefs.favourite_genres.join(', ') : 'not specified';
  const dislikedGenres = prefs.disliked_genres?.length ? prefs.disliked_genres.join(', ') : 'none';

  const nearestContext = nearestOwn.length
    ? nearestOwn
        .map(
          (b, i) =>
            `${i + 1}. "${b.title}"${b.author ? ` by ${b.author}` : ''} — ${b.genre || 'Unspecified'}, ${b.rating}/5 stars` +
            (b.review ? `\n   "${b.review}"` : '')
        )
        .join('\n')
    : 'none on record';

  const system = `You are explaining a book-compatibility score that has ALREADY been computed by the system — your only job is to explain why it makes sense, not to decide or second-guess it.

CANDIDATE BOOK
"${candidate.title}"${candidate.author ? ` by ${candidate.author}` : ''} — ${candidate.genre || 'Unspecified genre'}
${candidate.description ? `Description: "${candidate.description.slice(0, 400)}"` : 'No description available.'}

COMPUTED RESULT (do not contradict this)
${score}% — "${label}"

READER'S PROFILE
- Favourite genres: ${favGenres}
- Disliked genres: ${dislikedGenres}
- Books from their shelf closest to this candidate:
${nearestContext}

INSTRUCTIONS
Write a short 2-3 sentence explanation of why this book scored ${score}% (${label}) for this specific reader. Reference specific books from their shelf where relevant, and specific themes, genre, or tone from the candidate's description. If the score is mid-range or low, be honest about what doesn't align — don't just list positives.

Respond with valid JSON only. No markdown fences. Exactly this shape:
{ "explanation": "..." }`;

  const raw = await getCompletion({ system, message: 'Explain this compatibility score.' });
  const cleaned = raw.replace(/^```json\s*|\s*```$/g, '').trim();
  const parsed = JSON.parse(cleaned);
  return parsed.explanation;
}

module.exports = router;
