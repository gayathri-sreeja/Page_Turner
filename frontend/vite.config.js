import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // In development, proxy API calls to the backend so we avoid CORS errors.
    // A request to /books from the browser becomes http://localhost:3000/books.
    proxy: {
      '/auth':    'http://localhost:3000',
      '/books':   'http://localhost:3000',
      '/suggest': 'http://localhost:3000',
    },
  },
});
