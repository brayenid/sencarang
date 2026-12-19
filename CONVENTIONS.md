# Coding & Project Conventions (`CONVENTIONS.md`)

## 1. Prinsip Keterbacaan Kode & Komentar Dokumentasi
- **JSDoc/TSDoc Wajib:** Setiap fungsi publik, service, middleware, tipe/interface penting, dan utilitas bersama wajib memiliki komentar JSDoc/TSDoc yang menjelaskan tujuan, parameter, dan nilai kembaliannya.
- **Komentar "Mengapa" (Why), Bukan Hanya "Apa" (What):** Pada logika krusial (seperti urutan *exact match -> pgvector -> LLM*, aturan idempotent seed, atau proteksi CORS/cookie Better Auth), tulis komentar singkat yang menjelaskan alasan keputusan teknis tersebut.
- **Penamaan Jelas:** Gunakan Bahasa Inggris untuk nama variabel, fungsi, tabel, dan tipe data; komentar dokumentasi boleh menggunakan Bahasa Indonesia yang ringkas dan jelas.

## 2. Standar Frontend & Shadcn UI (`apps/web`)
- **Gunakan Shadcn UI Secara Maksimal:** Seluruh elemen antarmuka (Button, Card, Input, Textarea, Select, Badge, Tabs, Alert, Dialog, Table, Label) wajib menggunakan komponen dari `src/components/ui/`.
- **Konfigurasi Resmi:** Ikuti konfigurasi `components.json` dan utilitas `cn()` di `src/lib/utils.ts`.
- **Jangan Hardcode Bahasa:** Daftar bahasa di dropdown/tab harus selalu diambil dari API `/api/languages` agar perubahan nama atau aktivasi bahasa baru otomatis tercermin di UI.

## 3. Struktur Folder Backend (`apps/api/src`)
- `config/` — Validasi environment (`env.ts`), koneksi DB (`db.ts`), dan konfigurasi Better Auth (`auth.ts`).
- `db/` — Skrip migrasi SQL (`schema.sql`, `migrate.ts`) dan skrip seed idempotent (`seed.ts`).
- `middleware/` — Middleware autentikasi (`auth.middleware.ts`) dan error handler terpusat (`error.middleware.ts`).
- `routes/` — Definisi rute Express yang tipis (hanya memetakan path ke controller).
- `controllers/` — Validasi request (Zod) dan pemetaan response HTTP.
- `services/` — Logika bisnis inti (languages, prompts, contributions, curation, rag, gemini).

## 4. Aturan Anti-Duplikasi & Anti-Redundansi
- **Tipe Bersama:** Tipe kontrak API dan fungsi `normalizeText` hanya boleh didefinisikan di `packages/shared`, lalu diimpor oleh `apps/api` dan `apps/web`.
- **Seed Idempotent:** Skrip `db:seed` wajib menggunakan `ON CONFLICT DO NOTHING` atau `ON CONFLICT (...) DO UPDATE` sehingga aman dijalankan berkali-kali.
- **Anti-Redundan Bank Soal:** Penambahan soal baru wajib melewati pengecekan `normalized_text` dan (jika embedding aktif) pengecekan kemiripan kosinus terhadap `PROMPT_DEDUP_SIMILARITY_THRESHOLD`.
    
## 5. Keamanan & Environment
- File `.env` asli **dilarang** masuk ke Git (sudah tercantum di `.gitignore`).
- Setiap variabel environment baru wajib ditambahkan ke `.env.example` beserta komentar Bahasa Indonesia, dan didaftarkan pada skema validasi Zod di `apps/api/src/config/env.ts`.
