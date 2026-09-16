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

-- Case-insensitive uniqueness on username — added in Phase 8 (Blend) so an
-- invitation can look a reader up by the exact handle they'd type, the same
-- way email is already normalized to lowercase before every lookup.
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users (LOWER(username));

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

-- ─── Book Cover Cache ────────────────────────────────────────────────────────
-- Shelf books have no cover image of their own, so the Flow/Orbit views look
-- one up on Google Books by title/author. Caching the result per book_id
-- means a book is only ever looked up once, regardless of how many times the
-- shelf is opened — protecting against Google's unauthenticated rate limit.
-- cover_url IS NULL is a valid, deliberately cached "no match found" result.
CREATE TABLE IF NOT EXISTS book_cover_cache (
  book_id     INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  cover_url   TEXT,
  info_link   TEXT,
  description TEXT,
  rating      REAL,
  checked_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Raw Google Books publishedDate string (e.g. "1965-06-01" or "1965"),
-- added in Phase 9 for the "Through the Decades" reading challenge. Parsed
-- to a decade by callers rather than stored pre-computed, since the raw
-- string is also just generally useful metadata to have cached.
ALTER TABLE book_cover_cache ADD COLUMN IF NOT EXISTS published_date TEXT;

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

-- ─── Blends ─────────────────────────────────────────────────────────────────
-- One row per pair of users. user_a_id is always the smaller of the two ids
-- (enforced at the application layer) so a pair can never end up with both
-- an A→B and a B→A row — the UNIQUE constraint then guarantees at most one
-- blend relationship (in any status) per pair.
CREATE TABLE IF NOT EXISTS blends (
  id           SERIAL PRIMARY KEY,
  user_a_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);

-- ─── Reading Challenges ───────────────────────────────────────────────────────
-- One active challenge at a time per user (enforced at the application layer,
-- not by a constraint, since "active" isn't unique-constrainable without a
-- partial index — simplest to just have the app only ever create one when
-- none exists). suggestions caches the LLM-recommended books for this
-- challenge so they don't regenerate (and reword) on every page view.
CREATE TABLE IF NOT EXISTS challenges (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT        NOT NULL CHECK (type IN ('genre_explorer', 'through_the_decades')),
  title        TEXT        NOT NULL,
  description  TEXT        NOT NULL,
  target_value TEXT        NOT NULL,
  target_count INTEGER     NOT NULL DEFAULT 1,
  status       TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  suggestions  JSONB       NOT NULL DEFAULT '[]',
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- ─── Next Reads ─────────────────────────────────────────────────────────────
-- Books saved from anywhere PageTurner recommends one — Mood/Next Chapter,
-- Compatibility, Blend, Challenges, or the chat. position drives the
-- user's own drag-to-reorder ranking (0-based, dense per user).
CREATE TABLE IF NOT EXISTS next_reads (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT        NOT NULL,
  author     TEXT,
  genre      TEXT,
  cover_url  TEXT,
  info_link  TEXT,
  reason     TEXT,
  source     TEXT,
  position   INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
