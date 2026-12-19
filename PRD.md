# Product Requirements Document (PRD)
## Platform Pelestarian & Penerjemahan Bahasa Daerah Berbasis Komunitas

### 1. Visi & Misi Utama (Core Mission)
Platform ini dibangun untuk melestarikan, mendokumentasikan, dan menghadirkan penerjemahan bahasa daerah berbasis komunitas (*crowdsourcing*) yang akurat, terkurasi, dan berkelanjutan.

- **Fokus Tahap Awal:** **Dayak Tunjung** (`code: "tunjung"`, `name: "Dayak Tunjung"`) ke **Bahasa Indonesia** (`code: "id"`, `name: "Bahasa Indonesia"`).
- **Skalabilitas Multi-Bahasa:** Arsitektur siap menampung bahasa daerah lain (seperti **Dayak Benuaq** dengan `code: "benuaq"`, `is_active = false` pada tahap awal) tanpa mengubah kode inti.

---

### 2. Master Bahasa Dinamis (Single Source of Truth)
Daftar bahasa disimpan sepenuhnya di tabel `languages` pada database PostgreSQL, bukan *hardcode* di kode aplikasi:
- **Pemisahan `code` dan `name`:**
  - `code` adalah pengenal unik yang stabil untuk relasi data (misal: `"tunjung"`, `"benuaq"`, `"id"`).
  - `name` adalah label tampilan yang dapat diubah kapan saja (misal: mengubah `"Dayak Tunjung"` menjadi `"Tunjung"`) tanpa merusak relasi data lama.
- **Pengelolaan Bahasa:** Admin dapat menambah bahasa baru, mengatur arah terjemahan (`direction`), bahasa target default (`target_lang_default`), urutan tampilan (`sort_order`), status aktif (`is_active`), serta status bahasa default kontribusi (`is_default_contribute`).
- **Keamanan Relasi:** Foreign key menggunakan `ON UPDATE CASCADE` dan `ON DELETE RESTRICT` agar data historis tidak rusak jika terjadi pembaruan kode yang sangat diperlukan.

---

### 3. Pembagian Alur & Hak Akses
1. **Halaman Kontribusi Publik (`/contribute`)**
   - Terbuka untuk umum (relawan/kontributor) tanpa wajib login.
   - Menampilkan bahasa daerah yang berstatus `is_active = true` (default: Dayak Tunjung).
   - Relawan dapat menjawab soal dari Bank Soal, melewati (*skip*) soal, atau mengusulkan kata/frasa/kalimat bebas di luar Bank Soal.
2. **Halaman Penerjemah Internal (`/translate`)**
   - **Terproteksi login (Better Auth)** untuk tim internal/kurator/peneliti.
   - Menggunakan pendekatan **RAG** berjenjang dua arah (Daerah &harr; Bahasa Indonesia):
     1. **Exact Match** pada data `verified` (berdasarkan teks ter-normalisasi).
     2. **Saran Ejaan / Toleransi Typo (`pg_trgm`)**: Jika tidak cocok persis, sistem menghitung kemiripan ejaan secara *on-the-fly* terhadap kamus `verified` (tanpa menyimpan typo di database) untuk menampilkan saran *"Maksud Anda..."*.
     3. **Vector Similarity Search (`pgvector`)** untuk mencari padanan/konteks terdekat dari data `verified`.
     4. **LLM Generation (Gemini)** dengan *grounding* ketat pada hasil pencarian RAG agar tidak berhalusinasi.
   - Akan dibuka ke publik hanya setelah kualitas korpus terverifikasi memadai.
3. **Dashboard Kurasi & Bank Soal (Internal / Terproteksi Login)**
   - Meninjau antrean kontribusi (`pending` -> `verified` | `rejected`).
   - Mengelola master bahasa (`languages`).
   - Mengelola Bank Soal (`prompt_items`) termasuk tambah satuan, *bulk import*, atau generasi gelombang baru dengan cek anti-redundan.

---

### 4. Aturan Kualitas Data & Kurasi Wajib
- Setiap kiriman kontributor **wajib** berstatus awal `pending`.
- Data `pending` atau `rejected` **tidak pernah** masuk ke indeks rujukan RAG penerjemah.
- Kurator internal meninjau kiriman, dapat menambahkan catatan kurasi, lalu menetapkan status:
  - `verified`: Layak, memicu pembuatan/pembaruan `embedding` (`pgvector`), dan siap digunakan oleh mesin RAG.
  - `rejected`: Ditolak dengan alasan tercatat untuk audit kualitas.

---

### 5. Bank Soal, Anti-Jenuh, Anti-Redundan & Initial Seed
- **Pemisahan Bank Soal (`prompt_items`) dan Jawaban (`translation_entries`):** Satu soal Bahasa Indonesia dapat dijawab untuk berbagai bahasa daerah dan dialek.
- **Anti-Jenuh & Anti-Pengulangan (`prompt_assignments`):**
  - Setiap interaksi (`answered` atau `skipped`) dicatat unik per `(prompt_id, contributor_key, lang_code)` sehingga soal yang sama tidak diulang ke kontributor yang sama untuk bahasa yang sama.
  - Kuota per soal per bahasa (`max_responses_per_lang`), prioritas (`priority`), dan rotasi kategori menjaga distribusi data tetap merata.
  - Relawan bebas menekan **Lewati (Skip)** atau mengirim **Usulan Bebas**.
- **Initial Seed Efisien (~200 Butir):**
  - File statis `apps/api/seed-data/prompts.initial.json` berisi ~200 butir kata, frasa, dan kalimat Bahasa Indonesia lintas kategori (sapaan, keluarga, alam, aktivitas harian, emosi, angka/waktu, budaya, dll.).
  - Skrip `pnpm db:seed` bersifat **idempotent** (aman dijalankan berulang kali tanpa duplikasi).
- **Anti-Redundan Soal Baru:**
  - Setiap penambahan soal baru dicek melalui: (1) normalisasi teks (`normalized_text` unik) dan (2) kemiripan vektor `pgvector` terhadap `PROMPT_DEDUP_SIMILARITY_THRESHOLD`.

---

### 6. Roadmap Singkat
- **Fase 1 (Fondasi & MVP — Saat Ini):** Monorepo, skema PostgreSQL + `pgvector`, Better Auth, initial seed 200 soal, `/contribute` publik, `/translate` internal (RAG), dan API kurasi + master bahasa.
- **Fase 2 (Dashboard Kurasi & Bank Soal Penuh):** UI kurasi massal, analitik progres per kategori/dialek, *bulk import* & generator gelombang soal AI anti-redundan.
- **Fase 3 (Ekspansi Bahasa & Publikasi):** Aktivasi Dayak Benuaq (`is_active = true`), rekaman audio pelafalan, dan pembukaan `/translate` untuk publik.
