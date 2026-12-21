import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";

type Category =
  | "sapaan"
  | "keluarga"
  | "alam"
  | "tubuh"
  | "makanan"
  | "aktivitas"
  | "emosi_sifat"
  | "waktu_angka"
  | "rumah_benda"
  | "budaya_sosial";

interface PatternGroup {
  pattern: string;
  category: Category;
  priority: number;
  sentences: string[];
}

/**
 * Bank Soal BERBASIS POLA: 12 pola kalimat inti x 8 variasi.
 * AI belajar struktur dari pengulangan pola dengan kata berbeda.
 * Disarankan dijawab berurutan per pola agar struktur terlihat jelas.
 */
const PATTERNS: PatternGroup[] = [
  {
    pattern: "Negasi: tidak + kata kerja",
    category: "aktivitas",
    priority: 90,
    sentences: [
      "Saya tidak mau makan nasi.",
      "Dia tidak pergi ke kebun hari ini.",
      "Kami tidak tahu jalan menuju kampung itu.",
      "Adik tidak suka minum kopi.",
      "Mereka tidak datang ke acara itu.",
      "Ayah tidak pulang malam ini.",
      "Saya tidak bisa membuka pintu ini.",
      "Ibu tidak membeli ikan di pasar.",
    ],
  },
  {
    pattern: "Belum + kata kerja",
    category: "waktu_angka",
    priority: 90,
    sentences: [
      "Saya belum makan dari pagi.",
      "Dia belum pulang dari ladang.",
      "Kakak belum mandi sore ini.",
      "Kami belum selesai menanam padi.",
      "Adik belum bangun dari tidur.",
      "Ayah belum membeli bensin motor.",
      "Mereka belum sampai di kampung.",
      "Nasi belum matang di panci.",
    ],
  },
  {
    pattern: "Larangan: jangan + kata kerja",
    category: "aktivitas",
    priority: 90,
    sentences: [
      "Jangan buang sampah di sungai.",
      "Jangan pergi sendirian ke hutan.",
      "Jangan lupa mengunci pintu rumah.",
      "Jangan bicara keras di dekat adik.",
      "Jangan makan sambil berjalan.",
      "Jangan tinggalkan parang di halaman.",
      "Jangan main dekat sungai saat hujan.",
      "Jangan ambil barang milik orang lain.",
    ],
  },
  {
    pattern: "Tanya tempat: di mana / ke mana / dari mana",
    category: "sapaan",
    priority: 90,
    sentences: [
      "Di mana kamu menyimpan parang?",
      "Di mana rumah kepala kampung?",
      "Ke mana ayah pergi pagi tadi?",
      "Ke mana arah jalan menuju pasar?",
      "Dari mana kamu mendapat ikan sebanyak ini?",
      "Dari mana asal buah durian ini?",
      "Di mana kakak meletakkan tas saya?",
      "Ke mana perginya anak-anak sore ini?",
    ],
  },
  {
    pattern: "Tanya waktu & jumlah: kapan / berapa",
    category: "waktu_angka",
    priority: 90,
    sentences: [
      "Kapan kamu pulang ke kampung?",
      "Kapan acara syukuran dimulai?",
      "Kapan hujan akan berhenti?",
      "Kapan ayah kembali dari hutan?",
      "Berapa harga satu kilo ikan?",
      "Berapa orang yang ikut ke ladang?",
      "Berapa lama perjalanan ke kota?",
      "Berapa umur anak itu sekarang?",
    ],
  },
  {
    pattern: "Tanya sebab & cara: kenapa / bagaimana / apa",
    category: "sapaan",
    priority: 90,
    sentences: [
      "Kenapa kamu tidak ikut kemarin?",
      "Kenapa air sungai menjadi keruh?",
      "Bagaimana cara membuat sambal ini?",
      "Bagaimana kabar keluargamu di kampung?",
      "Apa yang sedang kamu kerjakan?",
      "Apa nama kampung di seberang sungai itu?",
      "Siapa yang membawa perahu itu tadi?",
      "Mengapa ibu menangis di dapur?",
    ],
  },
  {
    pattern: "Kepemilikan: ini / itu + milik",
    category: "rumah_benda",
    priority: 88,
    sentences: [
      "Ini rumah saya.",
      "Itu perahu milik kakek.",
      "Ini tas kamu atau tas dia?",
      "Parang itu punya ayah.",
      "Ini buku adik saya.",
      "Itu kebun milik keluarga kami.",
      "Motor ini milik kakak.",
      "Piring itu punya nenek.",
    ],
  },
  {
    pattern: "Lokasi: benda + ada di + tempat",
    category: "rumah_benda",
    priority: 88,
    sentences: [
      "Buku itu ada di atas meja.",
      "Ikan ada di dalam ember.",
      "Rumah paman ada di seberang sungai.",
      "Kunci motor ada di dalam tas.",
      "Ibu ada di dapur sekarang.",
      "Perahu ada di pinggir sungai.",
      "Parang ada di belakang pintu.",
      "Anak-anak ada di halaman rumah.",
    ],
  },
  {
    pattern: "Sedang melakukan: sedang + kata kerja",
    category: "aktivitas",
    priority: 88,
    sentences: [
      "Ibu sedang memasak di dapur.",
      "Ayah sedang memperbaiki atap rumah.",
      "Adik sedang belajar membaca buku.",
      "Kami sedang menunggu perahu di dermaga.",
      "Nenek sedang menjemur pakaian di halaman.",
      "Kakak sedang mencuci piring.",
      "Mereka sedang menanam padi di ladang.",
      "Saya sedang mencari kunci rumah.",
    ],
  },
  {
    pattern: "Sudah melakukan: sudah + kata kerja",
    category: "waktu_angka",
    priority: 88,
    sentences: [
      "Saya sudah makan tadi pagi.",
      "Ayah sudah pergi ke kebun.",
      "Kami sudah sampai di rumah paman.",
      "Ibu sudah menyiapkan sarapan.",
      "Adik sudah tidur sejak tadi.",
      "Mereka sudah selesai membersihkan jalan.",
      "Nasi sudah matang dan siap dimakan.",
      "Hujan sudah berhenti sore ini.",
    ],
  },
  {
    pattern: "Akan melakukan: akan / mau + kata kerja",
    category: "waktu_angka",
    priority: 88,
    sentences: [
      "Besok kami akan pergi ke ladang.",
      "Saya mau pergi ke pasar nanti sore.",
      "Ayah akan pulang minggu depan.",
      "Kakak akan datang membawa oleh-oleh.",
      "Kami mau berangkat sebelum hujan turun.",
      "Ibu akan memasak ikan bakar malam ini.",
      "Warga akan bekerja bakti hari Sabtu.",
      "Saya akan menemui paman di kampung sebelah.",
    ],
  },
  {
    pattern: "Sebab-akibat: karena / supaya",
    category: "budaya_sosial",
    priority: 86,
    sentences: [
      "Dia tidak datang karena sedang sakit.",
      "Kami pulang cepat karena hari mulai gelap.",
      "Saya bangun pagi supaya tidak terlambat.",
      "Ayah membawa parang supaya bisa membuka jalan.",
      "Adik menangis karena lapar.",
      "Jalan licin karena semalam hujan deras.",
      "Ibu menyimpan beras supaya cukup sampai panen.",
      "Warga berkumpul supaya acara berjalan lancar.",
    ],
  },
];

async function run() {
  const all = PATTERNS.flatMap((g) =>
    g.sentences.map((s) => ({
      source_text: s,
      category: g.category,
      priority: g.priority,
    }))
  );
  console.log(`[SEED-PATTERNS] Menyiapkan ${all.length} soal berbasis pola (${PATTERNS.length} pola)...`);

  const existingRes = await pool.query<{ norm: string }>(
    `SELECT normalized_text AS norm FROM prompt_items`
  );
  const existing = new Set(existingRes.rows.map((r) => r.norm));
  const toInsert = all.filter((p) => !existing.has(normalizeText(p.source_text)));

  if (toInsert.length === 0) {
    console.log("[SEED-PATTERNS] Semua soal pola sudah ada (0 ditambahkan).");
    await pool.end();
    process.exit(0);
  }

  const values: unknown[] = [];
  const placeholders = toInsert.map((item, i) => {
    const base = i * 5;
    values.push(
      item.source_text,
      normalizeText(item.source_text),
      item.category,
      "sentence",
      item.priority
    );
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, true)`;
  });

  await pool.query(
    `INSERT INTO prompt_items (source_text, normalized_text, category, unit_type, priority, is_active)
     VALUES ${placeholders.join(", ")}
     ON CONFLICT (normalized_text) DO NOTHING`,
    values
  );

  const countRes = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM prompt_items WHERE is_active = true`
  );
  console.log(
    `[SEED-PATTERNS] Berhasil menambahkan ${toInsert.length} soal pola baru. Total soal aktif: ${countRes.rows[0].total}.`
  );

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("[SEED-PATTERNS] Gagal:", err);
  process.exit(1);
});
