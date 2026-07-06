-- Run this file once against your Neon database to set up the schema.
-- In Neon's SQL editor: paste and run, or use: psql $DATABASE_URL -f schema.sql

-- pgvector adds the vector type used for semantic search in Phase 3.
-- Neon has it pre-installed; this just activates it for this database.
CREATE EXTENSION IF NOT EXISTS vector;

-- ─── Users ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT    UNIQUE NOT NULL,
  username      TEXT           NOT NULL,
  password_hash TEXT           NOT NULL,
  created_at    TIMESTAMPTZ    DEFAULT NOW()
);

-- ─── Books ──────────────────────────────────────────────────────────────────
-- One row per book per user. All fields except title are optional so users
-- can save a book quickly and fill in details later.
CREATE TABLE IF NOT EXISTS books (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT        NOT NULL,
  author     TEXT,
  genre      TEXT,
  rating     SMALLINT    CHECK (rating >= 1 AND rating <= 5),
  review     TEXT,
  date_read  DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Book Embeddings ─────────────────────────────────────────────────────────
-- Stores the 384-dimension vector produced by all-MiniLM-L6-v2 for each book's
-- review text. Used in Phase 3 for semantic similarity search (RAG pipeline).
-- UNIQUE on book_id enforces one embedding per book (INSERT OR REPLACE pattern).
CREATE TABLE IF NOT EXISTS book_embeddings (
  id         SERIAL PRIMARY KEY,
  book_id    INTEGER     UNIQUE NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  embedding  vector(384) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── User Preferences ────────────────────────────────────────────────────────
-- One row per user (enforced by UNIQUE). Arrays store genre lists so we can
-- inject them directly into AI prompts without a join to a separate genres table.
CREATE TABLE IF NOT EXISTS user_preferences (
  id               SERIAL PRIMARY KEY,
  user_id          INTEGER  UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  favourite_genres TEXT[]   DEFAULT '{}',
  disliked_genres  TEXT[]   DEFAULT '{}',
  reading_goal     INTEGER  DEFAULT 12,  -- target books per year
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
