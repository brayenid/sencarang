# Architecture & Technical Design (`ARCHITECTURE.md`)

## 1. Arsitektur Monorepo (`pnpm workspace`)
```text
dayak-translate/
├── apps/
│   ├── api/                 # Express.js + TypeScript + Better Auth + pg + pgvector + Gemini
│   └── web/                 # React + Vite + TypeScript + Tailwind CSS + Shadcn UI
├── packages/
│   └── shared/              # Shared TypeScript types, Zod schemas, text normalization
├── docker-compose.yml       # PostgreSQL 16 + pgvector untuk pengembangan lokal
├── PRD.md
├── ARCHITECTURE.md
├── CONVENTIONS.md
└── README.md
```

---

## 2. Skema Database Inti (PostgreSQL + `pgvector`)

Ekstensi yang wajib aktif:
- `pgcrypto` (untuk `gen_random_uuid()`)
- `vector` (`pgvector` untuk pencarian kemiripan semantik)
- `pg_trgm` (trigram fuzzy matching untuk saran ejaan *"Maksud Anda..."* tanpa menyimpan typo di database)

### Tabel Utama
1. **`languages`** (Master Bahasa Dinamis)
   - `code VARCHAR(32) PRIMARY KEY` — pengenal stabil (`"tunjung"`, `"benuaq"`, `"id"`).
   - `name VARCHAR(120) NOT NULL` — nama tampilan yang bisa diubah kapan saja.
   - `direction VARCHAR(32) NOT NULL DEFAULT 'regional_to_id'`
   - `target_lang_default VARCHAR(32) NOT NULL DEFAULT 'id'`
   - `is_active BOOLEAN NOT NULL DEFAULT false`
   - `is_default_contribute BOOLEAN NOT NULL DEFAULT false`
   - `sort_order INTEGER NOT NULL DEFAULT 100`
   - `description TEXT`
   - `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`

2. **`prompt_items`** (Bank Soal Bahasa Indonesia)
   - `id UUID PRIMARY KEY`
   - `source_text TEXT NOT NULL`
   - `normalized_text TEXT NOT NULL UNIQUE`
   - `unit_type VARCHAR(16) NOT NULL` (`'word' | 'phrase' | 'sentence'`)
   - `category VARCHAR(64) NOT NULL`
   - `difficulty VARCHAR(16) NOT NULL DEFAULT 'basic'` (`'basic' | 'intermediate' | 'advanced'`)
   - `priority INTEGER NOT NULL DEFAULT 50`
   - `max_responses_per_lang INTEGER NOT NULL DEFAULT 5`
   - `is_active BOOLEAN NOT NULL DEFAULT true`
   - `source_batch VARCHAR(64) NOT NULL DEFAULT 'initial_seed_v1'`
   - `embedding vector(768)` (opsional, untuk cek anti-redundan soal baru)
   - `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`

3. **`translation_entries`** (Hasil Kontribusi & Korpus Terkurasi)
   - `id UUID PRIMARY KEY`
   - `prompt_id UUID NULL REFERENCES prompt_items(id) ON DELETE SET NULL` (NULL jika usulan bebas)
   - `source_lang VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT`
   - `target_lang VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT`
   - `dialect VARCHAR(64)` (misal: dialek lokal / kampung)
   - `register VARCHAR(32) DEFAULT 'neutral'` (`'formal' | 'neutral' | 'casual' | 'cultural'`)
   - `source_text TEXT NOT NULL` (teks bahasa daerah / sumber)
   - `normalized_source_text TEXT NOT NULL`
   - `target_text TEXT NOT NULL` (teks Bahasa Indonesia / target)
   - `contributor_note TEXT`
   - `contributor_key VARCHAR(128) NOT NULL`
   - `contributor_name VARCHAR(120)`
   - `status VARCHAR(16) NOT NULL DEFAULT 'pending'` (`'pending' | 'verified' | 'rejected'`)
   - `reviewed_by TEXT` (ID user kurator dari Better Auth)
   - `review_note TEXT`
   - `reviewed_at TIMESTAMPTZ`
   - `embedding vector(768)` (diisi saat `verified` untuk pencarian RAG)
   - `embedding_model VARCHAR(64)`
   - `embedded_at TIMESTAMPTZ`
   - `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`

4. **`prompt_assignments`** (Pelacakan Anti-Jenuh & Anti-Pengulangan)
   - `id UUID PRIMARY KEY`
   - `prompt_id UUID NOT NULL REFERENCES prompt_items(id) ON DELETE CASCADE`
   - `contributor_key VARCHAR(128) NOT NULL`
   - `lang_code VARCHAR(32) NOT NULL REFERENCES languages(code) ON UPDATE CASCADE ON DELETE RESTRICT`
   - `action VARCHAR(16) NOT NULL` (`'answered' | 'skipped'`)
   - `skip_reason VARCHAR(120)`
   - `created_at TIMESTAMPTZ`
   - `UNIQUE (prompt_id, contributor_key, lang_code)`

---

## 3. Kontrak JSON Inti (`packages/shared`)
Semua payload API menggunakan tipe bersama dari `@dayak/shared` dan divalidasi dengan Zod. Contoh payload kontribusi:
```json
{
  "promptId": "uuid-atau-null",
  "sourceLang": "tunjung",
  "targetLang": "id",
  "sourceText": "Kuman",
  "targetText": "Makan",
  "dialect": "Tunjung Tengah",
  "register": "neutral",
  "contributorKey": "anon_abc123",
  "contributorName": "Relawan Kutai Barat",
  "contributorNote": "Umum dipakai sehari-hari"
}
```

---

## 4. Alur Autentikasi (Better Auth)
- **Backend (`apps/api/src/config/auth.ts`):** Menggunakan `better-auth` dengan `pg.Pool` yang sama dengan aplikasi utama. Endpoint dipasang di `/api/auth/*splat` menggunakan `toNodeHandler(auth)` sebelum `express.json()` pada rute auth agar body tidak konflik.
- **CORS & Cookie Lokal:** Express mengaktifkan `cors({ origin: env.TRUSTED_ORIGINS, credentials: true })`. Frontend (`apps/web/src/lib/auth-client.ts`) menggunakan `createAuthClient({ baseURL: import.meta.env.VITE_API_URL })` dengan `credentials: "include"`.
- **Middleware Proteksi (`requireAuth`):** Memvalidasi sesi via `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })` untuk melindungi `/api/translate`, `/api/curation/*`, dan mutasi `/api/languages`.

---

## 5. Alur Penerjemahan RAG (`/api/translate`)
1. **Normalisasi input** (`normalizeText(text)`).
2. **Tahap 1 — Exact Match:** Cari di `translation_entries` dengan `status = 'verified'`, `source_lang`, `target_lang`, dan `normalized_source_text` (atau arah sebaliknya jika terjemahan dua arah). Jika ditemukan, kembalikan langsung dengan `matchType: "exact"`.
3. **Tahap 2 — Vector Similarity Search (`pgvector`):** Buat embedding query memakai Gemini (`GEMINI_EMBEDDING_MODEL`), lalu cari `RAG_TOP_K` entri `verified` terdekat menggunakan cosine distance (`1 - (embedding <=> $1)` >= `RAG_SIMILARITY_THRESHOLD`).
4. **Tahap 3 — LLM Generation:** Kirim query + konteks hasil RAG ke Gemini (`GEMINI_GENERATION_MODEL`) dengan instruksi ketat agar hanya mengacu pada korpus terverifikasi dan menyatakan ketidakpastian jika konteks tidak memadai.

---

## 6. Panduan Migrasi Koneksi Database (Lokal <-> Cloud)
Aplikasi tidak memiliki kode khusus untuk lokal atau cloud; perpindahan cukup lewat `.env`:

- **Lokal (Docker `pgvector/pgvector:pg16`):**
  ```env
  DATABASE_URL="postgresql://postgres:postgres_dev_password@localhost:5432/dayak_translate"
  DB_SSL=false
  ```
- **Cloud (Supabase):**
  - Aktifkan ekstensi `vector` di Supabase Dashboard -> Database -> Extensions.
  - Gunakan Connection String (Session Pooler atau Direct):
  ```env
  DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
  DB_SSL=true
  ```
- **Cloud (Neon):**
  ```env
  DATABASE_URL="postgresql://[user]:[password]@[endpoint].neon.tech/neondb?sslmode=require"
  DB_SSL=true
  ```
Setelah mengganti `DATABASE_URL`, jalankan `pnpm db:migrate` dan `pnpm db:seed`.
