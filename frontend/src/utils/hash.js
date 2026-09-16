// Deterministic string -> [0, 1) hash, used so each book's position in
// Orbit's constellation layout is stable across re-renders instead of
// jumping around on every random re-roll.
export function hashToUnit(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

// Consistent color per genre, shared by Orbit's star clusters and the
// no-cover-found placeholder, so a book's genre reads the same way
// wherever it appears.
const genreHues = new Map();
export function hueForGenre(genre) {
  const key = genre || 'General';
  if (!genreHues.has(key)) {
    genreHues.set(key, Math.round(hashToUnit(key) * 360));
  }
  return genreHues.get(key);
}
