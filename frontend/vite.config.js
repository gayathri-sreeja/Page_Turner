import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function bypassHtmlNavigation(req) {
  if (req.headers.accept?.includes('text/html')) return '/index.html';
}

export default defineConfig({
  plugins: [react()],
  server: {
    // In development, proxy API calls to the backend so we avoid CORS errors.
    // A request to /books from the browser becomes http://localhost:3000/books.
    // bypass() lets a full-page navigation (e.g. refreshing /suggest, whose
    // frontend route happens to share a name with the backend's /suggest
    // endpoint) fall through to Vite's own index.html instead of being
    // proxied — only actual API calls (fetch/XHR, not HTML navigations) reach
    // the backend.
    proxy: {
      '/auth':          { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/books':         { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/suggest':       { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/catalog':       { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/reading-dna':   { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/compatibility': { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/constellation': { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/blend':         { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/challenges':    { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
      '/next-reads':    { target: 'http://localhost:3000', bypass: bypassHtmlNavigation },
    },
  },
});
