-- =============================================================================
-- SKEMA DATABASE INTI — PLATFORM PELESTARIAN & PENERJEMAHAN BAHASA DAERAH
-- Kompatibel dengan PostgreSQL 16+ & ekstensi pgvector (Lokal Docker / Supabase / Neon)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- 1. TABEL BETTER AUTH (Inti Autentikasi Internal)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "role" VARCHAR(24) NOT NULL DEFAULT 'contributor' CHECK ("role" IN ('sudo', 'admin', 'curator', 'contributor')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "role" VARCHAR(24) NOT NULL DEFAULT 'contributor';

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "phone" VARCHAR(32);

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "village" VARCHAR(120);

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS user_role_check;
ALTER TABLE "user"
  ADD CONSTRAINT user_role_check CHECK ("role" IN ('sudo', 'admin', 'curator', 'contributor'));

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. MASTER BAHASA DINAMIS (Single Source of Truth)
-- `code` adalah pengenal stabil; `name` dapat diubah kapan saja tanpa merusak data.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS languages (
  code VARCHAR(32) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  direction VARCHAR(32) NOT NULL DEFAULT 'regional_to_id',
  target_lang_default VARCHAR(32) NOT NULL DEFAULT 'id',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_default_contribute BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. BANK SOAL TERSTRUKTUR (`prompt_items`)
-- Terpisah dari jawaban (`translation_entries`) agar dapat dipakai lintas bahasa.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS prompt_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_text TEXT NOT NULL,
  normalized_text TEXT NOT NULL UNIQUE,
  unit_type VARCHAR(16) NOT NULL CHECK (unit_type IN ('word', 'phrase', 'sentence')),
  category VARCHAR(64) NOT NULL,
  difficulty VARCHAR(16) NOT NULL DEFAULT 'basic' CHECK (difficulty IN ('basic', 'intermediate', 'advanced')),
  priority INTEGER NOT NULL DEFAULT 50,
  max_responses_per_lang INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  source_batch VARCHAR(64) NOT NULL DEFAULT 'initial_seed_v1',
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prompt_items_active_priority
  ON prompt_items (is_active, priority DESC, category);

-- -----------------------------------------------------------------------------
-- 4. ENTRI TERJEMAHAN & KURASI (`translation_entries`)
-- Setiap kiriman masuk dengan status `pending`; hanya `verified` yang masuk RAG.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS translation_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id UUID NULL REFERENCES prompt_items(id) ON DELETE SET NULL,
  user_id TEXT NULL REFERENCES "user"("id") ON DELETE SET NULL,
  source_lang VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  target_lang VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  dialect VARCHAR(64),
  register VARCHAR(32) NOT NULL DEFAULT 'neutral' CHECK (register IN ('formal', 'neutral', 'casual', 'cultural')),
  source_text TEXT NOT NULL,
  normalized_source_text TEXT NOT NULL,
  target_text TEXT NOT NULL,
  contributor_note TEXT,
  contributor_key VARCHAR(128) NOT NULL,
  contributor_name VARCHAR(120),
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  reviewed_by TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  embedding vector(768),
  embedding_model VARCHAR(64),
  embedded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_translation_entries_exact
  ON translation_entries (source_lang, target_lang, status, normalized_source_text);

CREATE INDEX IF NOT EXISTS idx_translation_entries_status
  ON translation_entries (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_translation_entries_prompt_lang
  ON translation_entries (prompt_id, source_lang);

ALTER TABLE translation_entries
  ADD COLUMN IF NOT EXISTS user_id TEXT NULL REFERENCES "user"("id") ON DELETE SET NULL;

ALTER TABLE translation_entries
  ADD COLUMN IF NOT EXISTS unit_type VARCHAR(16) NOT NULL DEFAULT 'word';

CREATE INDEX IF NOT EXISTS idx_translation_entries_user_id
  ON translation_entries (user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. PELACAKAN INTERAKSI SOAL (`prompt_assignments`)
-- Mekanisme anti-jenuh & anti-pengulangan per kontributor dan bahasa.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS prompt_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id UUID NOT NULL REFERENCES prompt_items(id) ON DELETE CASCADE,
  contributor_key VARCHAR(128) NOT NULL,
  lang_code VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  action VARCHAR(16) NOT NULL CHECK (action IN ('answered', 'skipped')),
  skip_reason VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (prompt_id, contributor_key, lang_code)
);

CREATE INDEX IF NOT EXISTS idx_prompt_assignments_lookup
  ON prompt_assignments (contributor_key, lang_code);

-- -----------------------------------------------------------------------------
-- 6. PENGATURAN DINAMIS APLIKASI (`app_settings`)
-- Menyimpan konfigurasi runtime (misal model AI & parameter RAG) agar dapat diubah dari dashboard.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  key VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. SARAN & MASUKAN PUBLIK 1 ARAH (`feedback_submissions`)
-- Menampung saran, laporan kendala, atau masukan umum dari publik/relawan.
-- Dilengkapi `ip_hash` untuk pembatasan anti-spam.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120),
  contact VARCHAR(160),
  category VARCHAR(32) NOT NULL DEFAULT 'saran' CHECK (category IN ('saran', 'bug', 'bahasa', 'lainnya')),
  message TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'archived')),
  ip_hash VARCHAR(64),
  user_id TEXT NULL REFERENCES "user"("id") ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_status_created
  ON feedback_submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_ip_created
  ON feedback_submissions (ip_hash, created_at DESC);

-- Panduan tata bahasa per bahasa daerah (dibaca otomatis oleh AI penerjemah)
ALTER TABLE languages
  ADD COLUMN IF NOT EXISTS grammar_notes TEXT;

-- -----------------------------------------------------------------------------
-- 8. RUANG SEKOLAH AI PER BAHASA (`language_lessons`)
-- Menyimpan materi/bab pelajaran terstruktur (tata bahasa, imbuhan, dialek, sapaan, dll.)
-- yang dibaca otomatis oleh AI saat menerjemahkan bahasa daerah terkait.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS language_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lang_code VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE CASCADE,
  topic VARCHAR(64) NOT NULL DEFAULT 'tata_bahasa',
  title VARCHAR(160) NOT NULL,
  content TEXT NOT NULL,
  examples TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_language_lessons_lang
  ON language_lessons (lang_code, is_active, sort_order ASC, created_at ASC);

-- -----------------------------------------------------------------------------
-- 9. PENILAIAN AKURASI TERJEMAHAN (`translation_ratings`)
-- Menyimpan rating skala 1-5 pasca-terjemahan untuk mengukur akurasi & reliabilitas sistem.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS translation_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_lang VARCHAR(32) NOT NULL,
  target_lang VARCHAR(32) NOT NULL,
  source_text TEXT NOT NULL,
  translated_text TEXT NOT NULL,
  match_type VARCHAR(32) NOT NULL,
  score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
  user_id TEXT NULL REFERENCES "user"("id") ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_translation_ratings_lang_created
  ON translation_ratings (source_lang, target_lang, created_at DESC);
