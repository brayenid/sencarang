# Roadmap & Rencana Pengembangan Sencarang

Dokumen ini mencatat rencana pengembangan lanjutan setelah infrastruktur inti (Vercel Web & API, Neon PostgreSQL + `pgvector` + `pg_trgm`, Upstash Redis, Better Auth + Google SSO, Hybrid RAG, dan Kurasi Massal) berjalan di produksi (`sencarang.web.id`).

---

## 1. Pengayaan Data Korpus (Prioritas Utama)
- **Fokus kalimat percakapan & kalimat majemuk:** Bank Soal sudah diperluas (`661` soal aktif di produksi) dengan prioritas tertinggi pada kata fungsi/tanya inti (`kapan`, `kenapa`, `di mana`, `ke`, `dari`, dll.), disusul kalimat percakapan sehari-hari dan kalimat panjang.
- **Pelabelan dialek kampung:** Mulai mencatat dialek kampung (misal Tunjung Tengah, Bubut, Linggang, Rentenukng) pada kontribusi baru agar penerjemah memahami variasi dialek.
- **Panen contoh kalimat dari catatan kamus (opsional):** Mengekstrak pasangan contoh kalimat (`Contoh: "..." = "..."`) yang sudah ada di kolom `contributor_note` menjadi entri `sentence` terverifikasi.

## 2. Backfill Embedding (`pgvector`)
- **Latar belakang:** Sebanyak `6.123` entri leksikal yang disetujui massal belum memiliki vektor `embedding` (saat ini sudah terbantu oleh `pg_trgm` dan *Token Lookup* per kata).
- **Rencana eksekusi aman (hemat kuota & storage Neon):**
  1. Jalankan *backfill* bertahap (batch kecil) dimulai dari entri bertipe `sentence` dan `phrase` terlebih dahulu, baru kemudian `word` jika diperlukan.
  2. Tambahkan tombol/skrip *backfill* khusus Super Admin untuk mengisi entri `verified` yang `embedding IS NULL`.
  3. Tambahkan indeks `HNSW` pada kolom `embedding` (`USING hnsw (embedding vector_cosine_ops)`) saat jumlah entri ber-embedding melampaui 5.000 baris agar pencarian makna tetap instan (< 20 ms).

## 3. Keamanan & Pembukaan Publik
- **Aktivasi Cloudflare Turnstile:** Memasang `VITE_TURNSTILE_SITE_KEY` (Vercel Web) dan `TURNSTILE_SECRET_KEY` (Vercel API) agar proteksi anti-bot non-intrusive aktif di Login, Register, Saran & Masukan, dan Kontribusi.
- **Pembukaan Penerjemah Publik (`/translate`):** Setelah jumlah kalimat terverifikasi dan akurasi uji di `/dashboard/translate` dinilai cukup kuat oleh kurator, buka akses `/translate` untuk publik.

## 4. Fine-Tuning Model (Jangka Panjang)
- **Strategi saat ini:** Pertahankan **Hybrid RAG + Kamus + Ruang Sekolah AI** karena lebih murah, tidak mudah mengarang kata, dan langsung terbarui seketika saat kurator menyetujui entri baru.
- **Syarat mulai masuk Fine-Tuning:**
  1. Korpus kalimat utuh (`sentence`) terverifikasi telah mencapai minimal **2.000 – 5.000 pasang kalimat bersih & beragam**.
  2. Pola susunan kalimat panjang / imbuhan mulai terasa kurang optimal jika hanya mengandalkan prompt RAG.
  3. Trafik publik sudah tinggi sehingga dibutuhkan model yang lebih kecil, cepat, dan hemat token.
- **Kesiapan ekspor:** Gunakan fitur **Export Korpus (JSONL)** yang sudah tersedia di dashboard untuk menyiapkan dataset *fine-tuning* (Gemini, Gemma, Qwen, atau Llama).
