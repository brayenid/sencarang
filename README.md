# Sencarang — Platform Pelestarian & Penerjemahan Bahasa Daerah

Platform *crowdsourcing* pelestarian dan penerjemahan bahasa daerah berbasis komunitas dengan fokus awal **Dayak Tunjung** (`tunjung`) ke **Bahasa Indonesia** (`id`), dilengkapi sistem kurasi wajib (`pending` -> `verified`), bank soal anti-jenuh, dan mesin penerjemah internal berbasis **RAG (`pgvector` + Gemini)**.

## Prasyarat
- **Node.js** >= 20
- **pnpm** >= 9 (`npm install -g pnpm`)
- **Docker Desktop** (untuk PostgreSQL + `pgvector` lokal) **atau** akun PostgreSQL Cloud (Supabase / Neon)

---

## Langkah Setup Lokal dari Nol

### 1. Install Dependencies
Jalankan di root proyek:
```powershell
pnpm install
```

### 2. Siapkan Database PostgreSQL + `pgvector`
**Opsi A — PostgreSQL Lokal (Docker):**
```powershell
pnpm db:up
```
**Opsi B — PostgreSQL Cloud (Supabase / Neon):**
- Pastikan ekstensi `vector` (`pgvector`) aktif di database cloud Anda.
- Siapkan connection string `DATABASE_URL` dan set `DB_SSL=true` di langkah berikutnya.

### 3. Konfigurasi Environment (`.env`)
Salin file `.env.example` menjadi `.env` pada masing-masing app:

**Windows (PowerShell):**
```powershell
Copy-Item apps\api\.env.example apps\api\.env
Copy-Item apps\web\.env.example apps\web\.env
```

**Linux / macOS:**
```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Lalu buka `apps/api/.env` dan isi nilai wajib seperti `DATABASE_URL`, `BETTER_AUTH_SECRET` (minimal 32 karakter acak), dan `GEMINI_API_KEY` (opsional untuk kontribusi, wajib untuk fitur RAG/embedding).

### 4. Jalankan Migrasi & Initial Seed (Idempotent)
```powershell
# 1. Membuat tabel inti + ekstensi pgvector
pnpm db:migrate

# 2. Mengisi master bahasa (id, tunjung aktif, benuaq nonaktif) + ~200 soal awal
pnpm db:seed
```
> Catatan: `pnpm db:seed` bersifat **idempotent** — aman dijalankan ulang tanpa menggandakan data.

### 5. Jalankan Aplikasi (Backend + Frontend)
```powershell
pnpm dev
```
- **Frontend (Web):** http://localhost:5173
  - Kontribusi Publik: http://localhost:5173/contribute
  - Login Internal: http://localhost:5173/login
  - Penerjemah RAG Internal: http://localhost:5173/translate
- **Backend (API):** http://localhost:4000
  - Health Check: http://localhost:4000/api/health

---

## Dokumentasi Proyek
- [PRD.md](./PRD.md) — Visi, fitur, aturan kurasi, bank soal anti-jenuh, dan roadmap.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arsitektur monorepo, skema DB, alur Better Auth & RAG, dan panduan migrasi DB lokal <-> cloud.
- [CONVENTIONS.md](./CONVENTIONS.md) — Standar kode, JSDoc, Shadcn UI, dan aturan anti-redundansi.
