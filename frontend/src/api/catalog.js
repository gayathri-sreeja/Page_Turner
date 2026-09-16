import { api } from './client';

// books: [{ id, title, author }] -> { [id]: { coverUrl, infoLink, description, googleRating } }
export function fetchCovers(books) {
  if (books.length === 0) return Promise.resolve({});
  return api.post('/catalog/covers', { books });
}
