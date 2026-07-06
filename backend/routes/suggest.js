const express = require('express');
const pool = require('../db');
const authenticate = require('../middleware/authenticate');
const { embed } = require('../services/embedder');
const { getCompletion } = require('../services/ai');

const router = express.Router();

// POST /suggest
// Body: { message: "suggest a book like The Hobbit" }
router.post('/', authenticate, async (req, res) => {
  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ error: 'message is required' });
  }

  try {
    // Step 1: embed the user's question into the same vector space as the stored reviews
    const queryVector = await embed(message);

    // Step 2: cosine similarity search — find the 3 books whose embeddings are
    // semantically closest to the query. Only searches THIS user's books.
    const { rows: similarBooks } = await pool.query(
      `SELECT b.title, b.author, b.genre, b.rating, b.review,
              (be.embedding <=> $1::vector) AS distance
       FROM book_embeddings be
       JOIN books b ON b.id = be.book_id
       WHERE b.user_id = $2
       ORDER BY be.embedding <=> $1::vector
       LIMIT 3`,
      [JSON.stringify(queryVector), req.user.userId]
    );

    // Step 3: fetch preferences (may not exist yet — defaults to empty)
    const { rows: prefRows } = await pool.query(
      'SELECT favourite_genres, disliked_genres, reading_goal FROM user_preferences WHERE user_id = $1',
      [req.user.userId]
    );
    const prefs = prefRows[0] || { favourite_genres: [], disliked_genres: [], reading_goal: null };

    // Step 3b: fetch ALL book titles so the AI knows what to exclude.
    // The RAG context only has the top 3 — without this, the AI can suggest
    // books the user has already read.
    const { rows: allBooks } = await pool.query(
      'SELECT title, author FROM books WHERE user_id = $1',
      [req.user.userId]
    );

    // Step 4: build prompt and call AI
    const system = buildSystemPrompt(similarBooks, prefs, allBooks);
    const rawResponse = await getCompletion({ system, message });

    // Step 5: parse the JSON Gemini returns.
    // Gemini sometimes wraps JSON in ```json ... ``` fences — strip them first.
    const cleaned = rawResponse.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = JSON.parse(cleaned);

    res.json(parsed);
  } catch (err) {
    console.error('POST /suggest error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Builds the system prompt injected into every AI call.
// The template has three sections:
//   1. Reader profile (preferences) — tells the AI what this user likes/dislikes
//   2. Retrieved books (RAG context) — the most relevant shelf entries for the query
//   3. Output format — enforces JSON so the frontend can parse it reliably
function buildSystemPrompt(books, prefs, allBooks) {
  const favGenres = prefs.favourite_genres?.length
    ? prefs.favourite_genres.join(', ')
    : 'not specified';
  const dislikedGenres = prefs.disliked_genres?.length
    ? prefs.disliked_genres.join(', ')
    : 'none';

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

BOOKS FROM THEIR SHELF (most relevant to their question)
${bookContext}

COMPLETE SHELF (DO NOT suggest any of these — the user has already read them)
${shelfList}

INSTRUCTIONS
Answer the user's question and suggest 2-3 books they would enjoy.
For each suggestion, explain specifically why it matches their demonstrated taste — reference their reviews and ratings.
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
