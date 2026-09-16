const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { getCompletion } = require('../services/ai');
const { getRatedBookVectors, computeProfileFromVectors, dot } = require('../services/userProfile');

const router = express.Router();
router.use(authenticate);

// Same fallback bounds Compatibility calibrates a single-book score
// against — reused here for Reading Chemistry so the app has one
// consistent, already-tested scale for "how similar is this cosine
// similarity, on a 0-100 scale that means something."
const FALLBACK_MIN_SIM = 0.2;
const FALLBACK_MAX_SIM = 0.6;

// POST /blend/invite — Body: { username }
router.post('/invite', async (req, res) => {
  const { username } = req.body;
  if (!username?.trim()) return res.status(400).json({ error: 'username is required' });

  try {
    const { rows: targetRows } = await pool.query(
      'SELECT id, username FROM users WHERE LOWER(username) = LOWER($1)',
      [username.trim()]
    );
    const target = targetRows[0];
    if (!target) {
      return res.status(404).json({ error: `No PageTurner reader found with the username "${username}".` });
    }
    if (target.id === req.user.userId) {
      return res.status(400).json({ error: "You can't blend with yourself." });
    }

    const [userAId, userBId] = [req.user.userId, target.id].sort((a, b) => a - b);

    const { rows: existingRows } = await pool.query(
      'SELECT id, status FROM blends WHERE user_a_id = $1 AND user_b_id = $2',
      [userAId, userBId]
    );
    const existing = existingRows[0];

    if (existing) {
      if (existing.status === 'accepted') {
        return res.status(409).json({ error: 'You already have an active Blend with this reader.' });
      }
      if (existing.status === 'pending') {
        return res.status(409).json({ error: 'There is already a pending Blend invitation between you two.' });
      }
      // Previously declined — a fresh invitation is a reasonable thing to allow.
      await pool.query(
        `UPDATE blends SET status = 'pending', requested_by = $1, created_at = NOW(), responded_at = NULL WHERE id = $2`,
        [req.user.userId, existing.id]
      );
      return res.status(201).json({ message: 'Invitation sent.' });
    }

    await pool.query(
      `INSERT INTO blends (user_a_id, user_b_id, requested_by, status) VALUES ($1, $2, $3, 'pending')`,
      [userAId, userBId, req.user.userId]
    );
    res.status(201).json({ message: 'Invitation sent.' });
  } catch (err) {
    console.error('POST /blend/invite error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /blend — this user's invitations and active blends
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT bl.id, bl.status, bl.requested_by, bl.created_at,
              CASE WHEN bl.user_a_id = $1 THEN bl.user_b_id ELSE bl.user_a_id END AS other_user_id,
              u.username AS other_username
       FROM blends bl
       JOIN users u ON u.id = (CASE WHEN bl.user_a_id = $1 THEN bl.user_b_id ELSE bl.user_a_id END)
       WHERE bl.user_a_id = $1 OR bl.user_b_id = $1
       ORDER BY bl.created_at DESC`,
      [req.user.userId]
    );

    res.json({
      pending: rows.filter((r) => r.status === 'pending' && r.requested_by !== req.user.userId),
      sent: rows.filter((r) => r.status === 'pending' && r.requested_by === req.user.userId),
      accepted: rows.filter((r) => r.status === 'accepted'),
    });
  } catch (err) {
    console.error('GET /blend error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /blend/:id/accept — only the invited reader (not the sender) can accept
router.post('/:id/accept', async (req, res) => {
  await respondToInvite(req, res, 'accepted');
});

// POST /blend/:id/decline
router.post('/:id/decline', async (req, res) => {
  await respondToInvite(req, res, 'declined');
});

async function respondToInvite(req, res, newStatus) {
  const blendId = parseInt(req.params.id, 10);
  try {
    const { rows } = await pool.query(
      `UPDATE blends SET status = $1, responded_at = NOW()
       WHERE id = $2 AND (user_a_id = $3 OR user_b_id = $3) AND requested_by != $3 AND status = 'pending'
       RETURNING id`,
      [newStatus, blendId, req.user.userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Invitation not found.' });
    res.json({ message: `Blend ${newStatus}.` });
  } catch (err) {
    console.error(`POST /blend/:id/${newStatus} error:`, err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// GET /blend/:id — the merged-universe exploration view for an accepted blend
router.get('/:id', async (req, res) => {
  const blendId = parseInt(req.params.id, 10);
  try {
    const { rows: blendRows } = await pool.query(
      `SELECT bl.user_a_id, bl.user_b_id, ua.username AS a_username, ub.username AS b_username
       FROM blends bl
       JOIN users ua ON ua.id = bl.user_a_id
       JOIN users ub ON ub.id = bl.user_b_id
       WHERE bl.id = $1 AND (bl.user_a_id = $2 OR bl.user_b_id = $2) AND bl.status = 'accepted'`,
      [blendId, req.user.userId]
    );
    const blend = blendRows[0];
    if (!blend) return res.status(404).json({ error: 'Blend not found.' });

    const isUserA = blend.user_a_id === req.user.userId;
    const otherUserId = isUserA ? blend.user_b_id : blend.user_a_id;
    const otherUsername = isUserA ? blend.b_username : blend.a_username;

    const [meVectors, otherVectors, meBooks, otherBooks] = await Promise.all([
      getRatedBookVectors(req.user.userId),
      getRatedBookVectors(otherUserId),
      getUserBooks(req.user.userId),
      getUserBooks(otherUserId),
    ]);

    const meProfile = computeProfileFromVectors(meVectors);
    const otherProfile = computeProfileFromVectors(otherVectors);
    if (!meProfile || !otherProfile) {
      return res.status(422).json({
        error: 'Both readers need at least one rated book before your universes can merge.',
      });
    }

    const rawSim = dot(meProfile, otherProfile);
    const chemistry = Math.max(
      0,
      Math.min(100, Math.round(((rawSim - FALLBACK_MIN_SIM) / (FALLBACK_MAX_SIM - FALLBACK_MIN_SIM)) * 100))
    );

    const overlap = computeOverlap(meBooks, otherBooks);
    const differences = computeDifferences(meBooks, otherBooks);

    // Overlap and Differences are real data queries — they should never be
    // taken down by an LLM hiccup (rate limit, quota, transient failure).
    // Only the three generated categories degrade if Gemini fails.
    let llmCategories = { sharedWorlds: [], newTerritory: [], wildCards: [] };
    let llmError = null;
    try {
      llmCategories = await generateLLMCategories(meBooks, otherBooks);
    } catch (err) {
      console.error('Blend LLM categories failed:', err.message);
      llmError = 'Could not generate fresh suggestions right now — try again in a moment.';
    }

    res.json({
      otherUsername,
      chemistry,
      categories: { ...llmCategories, overlap, differences },
      llmError,
    });
  } catch (err) {
    console.error('GET /blend/:id error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

async function getUserBooks(userId) {
  const { rows } = await pool.query(
    'SELECT title, author, genre, rating FROM books WHERE user_id = $1',
    [userId]
  );
  return rows;
}

function topGenres(books, n = 3) {
  const counts = new Map();
  for (const b of books) {
    if (!b.genre || !b.rating || b.rating < 4) continue;
    counts.set(b.genre, (counts.get(b.genre) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}

// Real, catalog-free: genres both readers independently rate highly, plus
// any literal titles that happen to be on both shelves.
function computeOverlap(meBooks, otherBooks) {
  const meGenres = topGenres(meBooks, 5);
  const otherGenres = topGenres(otherBooks, 5);
  const sharedGenres = meGenres.filter((g) => otherGenres.includes(g));

  const otherTitles = new Set(otherBooks.map((b) => b.title.toLowerCase()));
  const sharedBooks = meBooks
    .filter((b) => otherTitles.has(b.title.toLowerCase()))
    .map((b) => ({ title: b.title, author: b.author }));

  return { sharedGenres, sharedBooks };
}

// Real, catalog-free: each reader's well-rated books in genres the OTHER
// reader doesn't have on their shelf at all.
function computeDifferences(meBooks, otherBooks) {
  const otherGenreSet = new Set(otherBooks.map((b) => b.genre).filter(Boolean));
  const meGenreSet = new Set(meBooks.map((b) => b.genre).filter(Boolean));

  const fromMe = meBooks
    .filter((b) => b.genre && b.rating >= 4 && !otherGenreSet.has(b.genre))
    .slice(0, 3)
    .map((b) => ({ title: b.title, genre: b.genre }));

  const fromThem = otherBooks
    .filter((b) => b.genre && b.rating >= 4 && !meGenreSet.has(b.genre))
    .slice(0, 3)
    .map((b) => ({ title: b.title, genre: b.genre }));

  return { fromMe, fromThem };
}

function formatBooksForPrompt(books) {
  const top = books
    .filter((b) => b.rating)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 15);
  if (top.length === 0) return 'No rated books yet.';
  return top
    .map((b) => `"${b.title}"${b.author ? ` by ${b.author}` : ''}${b.genre ? ` — ${b.genre}` : ''}, ${b.rating}/5`)
    .join('\n');
}

// One Gemini call produces all three generated categories together, so it
// can reason about them as a set (and avoid, say, suggesting the same book
// twice across categories) instead of three independent calls.
async function generateLLMCategories(meBooks, otherBooks) {
  const system = `You are helping two readers merge their reading universes into a "Blend."

READER 1's shelf (title — genre, rating):
${formatBooksForPrompt(meBooks)}

READER 2's shelf (title — genre, rating):
${formatBooksForPrompt(otherBooks)}

INSTRUCTIONS
Suggest books for three categories:
1. "sharedWorlds" — exactly 2 books BOTH readers would genuinely love. Ground this in specific books from each shelf.
2. "newTerritory" — exactly 2 books outside what EITHER reader normally reads, but that the combination of their tastes suggests could work for their shared universe.
3. "wildCards" — exactly 2 unexpected books, different in genre or style from both shelves, that could still genuinely land for both readers.

Never suggest a book already on either shelf. Keep each "reason" to 1-2 sentences, referencing specific books from either shelf where relevant.

Respond with valid JSON only. No markdown fences. Exactly this shape:
{
  "sharedWorlds": [ { "title": "...", "author": "...", "reason": "..." } ],
  "newTerritory": [ { "title": "...", "author": "...", "reason": "..." } ],
  "wildCards": [ { "title": "...", "author": "...", "reason": "..." } ]
}`;

  const raw = await getCompletion({ system, message: 'Build this Blend.' });
  const cleaned = raw.replace(/^```json\s*|\s*```$/g, '').trim();
  return JSON.parse(cleaned);
}

module.exports = router;
