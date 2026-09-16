const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { embed } = require('../services/embedder');
const { getCompletion } = require('../services/ai');
const { getUserProfileVector } = require('../services/userProfile');
const { lookupBook } = require('../services/googleBooks');

const router = express.Router();

// Each mood maps to an intent sentence (fed to Gemini exactly like a typed
// question), a retrieval strategy that decides which of the user's own
// books get pulled in as RAG grounding context, and how many books to ask
// for:
//   'nearest'         — books closest to what the mood is asking for right now
//   'profile-nearest' — books closest to the user's overall taste (Can't
//                        Decide, and the proactive "Next Chapter" pick)
//   'profile-outlier' — the user's own well-rated outliers, furthest from
//                        their average taste (Surprise Me)
// "nextchapter" isn't a mood a reader picks from the chip row — it's what
// the homepage fetches automatically on load, so it always asks for one.
const MOODS = {
  escape:      { intent: 'I want to escape into a completely different world right now — something immersive that pulls me away from everyday life.', retrieval: 'nearest', count: 2 },
  think:       { intent: 'I want something intellectually stimulating that makes me think — complex ideas, philosophy, or a puzzle to work through.', retrieval: 'nearest', count: 2 },
  feel:        { intent: 'I want something emotionally moving — a book that makes me feel something deeply.', retrieval: 'nearest', count: 2 },
  comfort:     { intent: 'I want something comforting and familiar right now — warm, gentle, and easy to sink into.', retrieval: 'nearest', count: 2 },
  hooked:      { intent: 'I want a fast-paced page-turner I will not want to put down.', retrieval: 'nearest', count: 2 },
  discover:    { intent: 'I want to discover something genuinely new to me — a genre, author, or style I have not tried before.', retrieval: 'nearest', count: 2 },
  undecided:   { intent: "I can't decide what to read next — pick something for me based on everything you know about my taste, and tell me why it fits.", retrieval: 'profile-nearest', count: 2 },
  surprise:    { intent: 'Surprise me — recommend something a little outside what I would normally pick, but that fits who I am as a reader.', retrieval: 'profile-outlier', count: 2 },
  nextchapter: {
    intent: 'Recommend the single book that best fits everything you know about my taste right now. Explain specifically how it connects to books I have rated highly, and touch on genre, themes, and pacing so I understand exactly why this is the one.',
    retrieval: 'profile-nearest',
    count: 1,
  },
};

const RETRIEVAL_POOL_SIZE = 8;
const RETRIEVAL_TOP_N = 3;

// POST /suggest
// Body: either { message: "suggest a book like The Hobbit" } (free-text chat)
// or { mood: "comfort" } (the homepage mood picker). Exactly one is expected.
router.post('/', authenticate, async (req, res) => {
  const { message, mood } = req.body;

  if (!message && !mood) {
    return res.status(400).json({ error: 'message or mood is required' });
  }
  if (mood && !MOODS[mood]) {
    return res.status(400).json({ error: `Unknown mood: "${mood}"` });
  }

  try {
    const intentText = mood ? MOODS[mood].intent : message;
    const strategy = mood ? MOODS[mood].retrieval : 'nearest';
    const count = mood ? MOODS[mood].count : null;

    // Step 1 & 2: retrieve grounding context — which books, and how they're
    // chosen, depends on the strategy (see retrieveContext below).
    const similarBooks = await retrieveContext(req.user.userId, intentText, strategy);

    // Step 3: fetch preferences (may not exist yet — defaults to empty)
    const { rows: prefRows } = await pool.query(
      'SELECT favourite_genres, disliked_genres, reading_goal FROM user_preferences WHERE user_id = $1',
      [req.user.userId]
    );
    const prefs = prefRows[0] || { favourite_genres: [], disliked_genres: [], reading_goal: null };

    // Step 3b: fetch ALL book titles so the AI knows what to exclude.
    // The RAG context only has the top few — without this, the AI can
    // suggest books the user has already read.
    const { rows: allBooks } = await pool.query(
      'SELECT title, author FROM books WHERE user_id = $1',
      [req.user.userId]
    );

    // Step 4: build prompt and call AI
    const system = buildSystemPrompt(similarBooks, prefs, allBooks, strategy, count);
    const rawResponse = await getCompletion({ system, message: intentText });

    // Step 5: parse the JSON Gemini returns.
    // Gemini sometimes wraps JSON in ```json ... ``` fences — strip them first.
    const cleaned = rawResponse.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = JSON.parse(cleaned);

    // The homepage's proactive "Next Chapter" pick gets real cover art
    // looked up on the fly — best-effort, since a Gemini suggestion isn't a
    // row in `books`, so there's no book_id to cache this lookup against
    // (unlike shelf covers in catalog.js). Not done for mood suggestions —
    // those return 2 books and can be re-requested often, so an uncached
    // external lookup on every one of them isn't worth the latency/rate-limit cost.
    if (mood === 'nextchapter' && parsed.suggestions?.[0]) {
      try {
        const match = await lookupBook(parsed.suggestions[0].title, parsed.suggestions[0].author);
        if (match) {
          parsed.suggestions[0].coverUrl = match.coverUrl;
          parsed.suggestions[0].infoLink = match.infoLink;
        }
      } catch (err) {
        console.error('Next Chapter cover lookup failed:', err.message);
      }
    }

    res.json(parsed);
  } catch (err) {
    console.error('POST /suggest error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Chooses which of the user's own books to use as RAG grounding context,
// per the strategy above.
async function retrieveContext(userId, intentText, strategy) {
  if (strategy === 'nearest') {
    return nearestByText(userId, intentText, RETRIEVAL_TOP_N);
  }

  const profile = await getUserProfileVector(userId);
  if (!profile) {
    // No rated books yet to build a profile from — fall back to a plain
    // nearest search on the mood text, same as any other mood, so a new
    // user still gets something instead of an error.
    return nearestByText(userId, intentText, RETRIEVAL_TOP_N);
  }

  if (strategy === 'profile-nearest') {
    const { rows } = await pool.query(
      `SELECT b.title, b.author, b.genre, b.rating, b.review,
              (be.embedding <=> $1::vector) AS distance
       FROM book_embeddings be
       JOIN books b ON b.id = be.book_id
       WHERE b.user_id = $2 AND b.rating IS NOT NULL
       ORDER BY be.embedding <=> $1::vector ASC
       LIMIT $3`,
      [JSON.stringify(profile), userId, RETRIEVAL_TOP_N]
    );
    return rows;
  }

  // 'profile-outlier': pull a wider pool of the books furthest from the
  // user's average taste, then keep it grounded in what they actually loved
  // by ranking that pool by rating rather than by distance alone.
  const { rows } = await pool.query(
    `SELECT b.title, b.author, b.genre, b.rating, b.review,
            (be.embedding <=> $1::vector) AS distance
     FROM book_embeddings be
     JOIN books b ON b.id = be.book_id
     WHERE b.user_id = $2 AND b.rating IS NOT NULL
     ORDER BY be.embedding <=> $1::vector DESC
     LIMIT $3`,
    [JSON.stringify(profile), userId, RETRIEVAL_POOL_SIZE]
  );
  return rows.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, RETRIEVAL_TOP_N);
}

async function nearestByText(userId, text, limit) {
  const queryVector = await embed(text);
  const { rows } = await pool.query(
    `SELECT b.title, b.author, b.genre, b.rating, b.review,
            (be.embedding <=> $1::vector) AS distance
     FROM book_embeddings be
     JOIN books b ON b.id = be.book_id
     WHERE b.user_id = $2
     ORDER BY be.embedding <=> $1::vector
     LIMIT $3`,
    [JSON.stringify(queryVector), userId, limit]
  );
  return rows;
}

// How the RAG context section is framed depends on how it was chosen —
// keeps the prompt honest about what these books represent.
const CONTEXT_LABELS = {
  nearest: 'most relevant to their question',
  'profile-nearest': "most representative of their overall taste — they couldn't decide, so lean on what best represents who they are as a reader",
  'profile-outlier': 'their own favorites that are furthest from their usual pattern — use these as a hint for the same spirit of surprise: something a little different, but still clearly for them',
};

// Builds the system prompt injected into every AI call.
// The template has three sections:
//   1. Reader profile (preferences) — tells the AI what this user likes/dislikes
//   2. Retrieved books (RAG context) — the most relevant shelf entries for the query
//   3. Output format — enforces JSON so the frontend can parse it reliably
function buildSystemPrompt(books, prefs, allBooks, strategy = 'nearest', count = null) {
  const favGenres = prefs.favourite_genres?.length
    ? prefs.favourite_genres.join(', ')
    : 'not specified';
  const dislikedGenres = prefs.disliked_genres?.length
    ? prefs.disliked_genres.join(', ')
    : 'none';

  const contextLabel = CONTEXT_LABELS[strategy] || CONTEXT_LABELS.nearest;
  const countInstruction = count
    ? `Suggest exactly ${count} book${count > 1 ? 's' : ''} they would enjoy.`
    : 'Suggest 2-3 books they would enjoy.';
  const depthInstruction = count === 1
    ? ' Since this is their single "Next Chapter" pick, make the explanation rich and specific: mention shared themes, genre fit, pacing, and how it connects to particular books they rated highly.'
    : '';

  const bookContext = books.length
    ? books
        .map(
          (b, i) =>
            `${i + 1}. "${b.title}"${b.author ? ` by ${b.author}` : ''}` +
            (b.genre ? ` — ${b.genre}` : '') +
            (b.rating ? `, ${b.rating}/5 stars` : '') +
            (b.review ? `\n   "${b.review}"` : '')
        )
        .join('\n')
    : 'The user has not added any books yet.';

  const shelfList = allBooks.length
    ? allBooks.map(b => `"${b.title}"${b.author ? ` by ${b.author}` : ''}`).join(', ')
    : 'none';

  return `You are a personal book recommendation assistant who knows this reader's tastes intimately.

READER PROFILE
- Favourite genres: ${favGenres}
- Disliked genres: ${dislikedGenres}${prefs.reading_goal ? `\n- Reading goal: ${prefs.reading_goal} books this year` : ''}

BOOKS FROM THEIR SHELF (${contextLabel})
${bookContext}

COMPLETE SHELF (DO NOT suggest any of these — the user has already read them)
${shelfList}

INSTRUCTIONS
Answer the user's question. ${countInstruction}
For each suggestion, explain specifically why it matches their demonstrated taste — reference their reviews and ratings.${depthInstruction}
Never suggest any book from the COMPLETE SHELF list above.

Respond with valid JSON only. No extra text. No markdown fences. Exactly this shape:
{
  "message": "A warm 1-2 sentence intro that addresses their question directly",
  "suggestions": [
    { "title": "Book Title", "author": "Author Name", "reason": "Why this matches their taste" }
  ]
}`;
}

module.exports = router;
