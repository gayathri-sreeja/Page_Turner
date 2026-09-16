// Shared Google Books lookup — used by catalog.js to cache cover art for
// the user's own shelf books, and by suggest.js to enrich an LLM-suggested
// book (which has no book_id, so no cache row) with a real cover on the fly.

// Normalizes a Google Books API volume into the shape callers need.
function normalizeVolume(volume) {
  const info = volume.volumeInfo || {};
  const cover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;

  return {
    id: volume.id,
    title: info.title || 'Untitled',
    author: (info.authors || []).join(', ') || null,
    // Google serves cover thumbnails over http:// — upgrade to https to avoid mixed-content blocking.
    coverUrl: cover ? cover.replace(/^http:\/\//, 'https://') : null,
    genre: info.categories?.[0] || null,
    rating: info.averageRating || null,
    description: info.description || null,
    infoLink: info.infoLink || null,
    // e.g. "1965-06-01" or just "1965" — used by the "Through the Decades"
    // reading challenge (Phase 9). Kept as the raw string; parsed by callers.
    publishedDate: info.publishedDate || null,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Runs one Books API query and returns its raw items (retrying once on a
// transient rate limit). Throws on a real failure — the caller must not
// cache that as "no cover found", only a genuine empty result.
async function queryVolumes(q, attempt = 0) {
  const params = new URLSearchParams({ q, maxResults: '5', printType: 'books' });
  if (process.env.GOOGLE_BOOKS_API_KEY) {
    params.set('key', process.env.GOOGLE_BOOKS_API_KEY);
  }

  const response = await fetch(`https://www.googleapis.com/books/v1/volumes?${params}`);
  if (response.status === 429 && attempt < 1) {
    await sleep(600);
    return queryVolumes(q, attempt + 1);
  }
  if (!response.ok) {
    throw new Error(`Google Books API responded ${response.status} for query "${q}"`);
  }

  const data = await response.json();
  return data.items || [];
}

// langRestrict is unreliable on Google's end — it can still return a
// translated edition even when restricted to English. Picking the first
// item actually tagged as English out of a few candidates is more reliable.
function pickEnglish(items) {
  return items.find((v) => v.volumeInfo?.language === 'en') || items[0];
}

// Looks up a book on Google Books by title/author.
// intitle/inauthor with exact phrases is precise but brittle — a title
// that's missing an article or a subtitle gets zero results even though
// the book is on Google Books. A plain keyword search is the fallback.
async function lookupBook(title, author) {
  const strictQuery = author ? `intitle:"${title}" inauthor:"${author}"` : `intitle:"${title}"`;
  let items = await queryVolumes(strictQuery);

  if (items.length === 0) {
    const looseQuery = author ? `${title} ${author}` : title;
    items = await queryVolumes(looseQuery);
  }

  const match = items.length > 0 ? pickEnglish(items) : null;
  return match ? normalizeVolume(match) : null;
}

module.exports = { lookupBook };
