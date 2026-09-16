require('dotenv').config(); // must be first — loads .env before any other require
const express = require('express');
const cors = require('cors');

const authRoutes          = require('./routes/auth');
const bookRoutes          = require('./routes/books');
const suggestRoutes       = require('./routes/suggest');
const catalogRoutes       = require('./routes/catalog');
const readingDnaRoutes    = require('./routes/readingDna');
const compatibilityRoutes = require('./routes/compatibility');
const constellationRoutes = require('./routes/constellation');
const blendRoutes          = require('./routes/blend');
const challengesRoutes     = require('./routes/challenges');
const nextReadsRoutes      = require('./routes/nextReads');

const app = express();

// In dev, Vite's proxy forwards requests so CORS isn't needed.
// In production (Vercel → Render), ALLOWED_ORIGIN must be set to the Vercel URL.
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
}));

app.use(express.json()); // parse JSON request bodies

app.use('/auth',          authRoutes);
app.use('/books',         bookRoutes);
app.use('/suggest',       suggestRoutes);
app.use('/catalog',       catalogRoutes);
app.use('/reading-dna',   readingDnaRoutes);
app.use('/compatibility', compatibilityRoutes);
app.use('/constellation', constellationRoutes);
app.use('/blend',         blendRoutes);
app.use('/challenges',    challengesRoutes);
app.use('/next-reads',    nextReadsRoutes);

// Render and uptime monitors hit this to confirm the server is alive
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Express recognises a 4-parameter function as an error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`PageTurner API running on port ${PORT}`));
