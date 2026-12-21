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

interface AffixGroup {
  group: string;
  category: Category;
  priority: number;
  sentences: string[];
}

/**
 * Bank Soal Variasi Imbuhan Bahasa Indonesia (8 kelompok imbuhan x 10 kalimat = 80 soal):
 * Membantu AI dan kamus mempelajari padanan awalan (me-, ber-, di-, ter-),
 * akhiran (-kan, -i, -ku/-mu/-nya), konfiks (ke-...-an, pe-...-an, me-...-kan),
 * serta kata ulang berimbuhan dalam kalimat sehari-hari.
 */
const AFFIX_GROUPS: AffixGroup[] = [
  {
    group: "Awalan me- (aktif)",
    category: "aktivitas",
    priority: 89,
    sentences: [
      "Ibu sedang memasak sayur dan menggoreng ikan di dapur.",
      "Ayah memotong kayu bakar memakai parang tajam.",
      "Adik mencuci piring setelah selesai makan siang.",
      "Kakak menyapu halaman rumah sampai bersih.",
      "Saya mengambil air bersih dari sumur belakang.",
      "Paman menanam bibit padi di ladang baru.",
      "Kami membawa hasil kebun untuk dijual ke pasar.",
      "Dia membuka jendela agar udara pagi masuk.",
      "Nenek menutup pintu sebelum pergi tidur.",
      "Mereka melihat burung terbang di atas sungai.",
    ],
  },
  {
    group: "Awalan ber- (intransitif)",
    category: "aktivitas",
    priority: 89,
    sentences: [
      "Anak-anak berlari dan bermain di halaman depan.",
      "Kami berjalan kaki menuju kebun sejak pagi.",
      "Dia berbicara pelan kepada orang tuanya.",
      "Warga berkumpul di balai kampung sore ini.",
      "Ayah beristirahat sebentar setelah bekerja seharian.",
      "Mereka berenang bersama di tepi sungai yang tenang.",
      "Kami berangkat lebih pagi agar tidak kepanasan.",
      "Paman bertamu ke rumah kakek membawa buah-buahan.",
      "Ibu berbelanja sayur dan bumbu di warung sebelah.",
      "Adik belajar membaca dan menulis setiap malam.",
    ],
  },
  {
    group: "Awalan di- (pasif)",
    category: "aktivitas",
    priority: 89,
    sentences: [
      "Ikan segar itu sudah dibakar oleh ayah.",
      "Nasi hangat siap dimakan bersama keluarga.",
      "Pakaian kotor sudah dicuci dan dijemur di luar.",
      "Pintu rumah belum dikunci dari dalam.",
      "Kayu besar itu dipotong menjadi beberapa bagian.",
      "Buah durian yang jatuh langsung diambil adik.",
      "Jembatan kayu sedang diperbaiki oleh warga kampung.",
      "Sayur pakis itu dibeli ibu di pasar pagi.",
      "Air minum sudah dimasak sampai mendidih.",
      "Perahu kecil itu ditambatkan di pinggir dermaga.",
    ],
  },
  {
    group: "Awalan ter- (keadaan / tidak sengaja / paling)",
    category: "emosi_sifat",
    priority: 88,
    sentences: [
      "Kunci motor saya tertinggal di atas meja.",
      "Adik terjatuh di jalan licin setelah hujan.",
      "Tangan ayah terluka sedikit saat memotong bambu.",
      "Pintu depan masih terbuka lebar sejak tadi pagi.",
      "Dia terbangun cepat karena suara hujan deras.",
      "Kami sempat tersesat di jalan menuju kebun baru.",
      "Pohon di ujung kampung itu paling tinggi dan terbesar.",
      "Buah mangga yang ini rasanya termanis.",
      "Kakak tertidur pulas karena sangat kelelahan.",
      "Semua lampu di rumah sudah tertutup rapat.",
    ],
  },
  {
    group: "Akhiran -kan & -i (perintah / benefaktif)",
    category: "sapaan",
    priority: 88,
    sentences: [
      "Tolong ambilkan segelas air minum untuk kakek.",
      "Tolong bukakan pintu depan sebentar.",
      "Matikan lampu kamar kalau sudah tidak dipakai.",
      "Nyalakan kompor pelan-pelan saat memasak air.",
      "Bersihkan meja makan setelah kita selesai makan.",
      "Rapikan kembali buku dan tas sekolahmu.",
      "Tunjukkan jalan tercepat menuju pasar kota.",
      "Tolong bawakan keranjang sayur ini ke dapur.",
      "Jangan dekati tepi sungai saat air sedang deras.",
      "Tolong ingatkan saya besok pagi sebelum berangkat.",
    ],
  },
  {
    group: "Akhiran kepemilikan -ku, -mu, -nya",
    category: "keluarga",
    priority: 89,
    sentences: [
      "Rumahku berada tepat di sebelah jembatan kayu.",
      "Di mana rumahmu sekarang?",
      "Rumahnya sangat bersih dan halamannya luas.",
      "Namaku sudah dicatat di buku daftar hadir.",
      "Siapa namamu dan dari mana asalmu?",
      "Anaknya sudah besar dan pintar membantu orang tua.",
      "Tangannya pegal setelah mengangkat karung beras.",
      "Kakinya sakit karena terlalu lama berjalan jauh.",
      "Bukunya tertinggal di dalam tas kakak.",
      "Masakannya selalu enak dan disukai semua tamu.",
    ],
  },
  {
    group: "Konfiks ke-...-an, pe-...-an, me-...-kan",
    category: "aktivitas",
    priority: 87,
    sentences: [
      "Kami kehujanan di tengah jalan pulang dari ladang.",
      "Saya kesiangan bangun karena tidur terlalu larut.",
      "Adik kedinginan setelah lama bermain air hujan.",
      "Ayah kepanasan bekerja di ladang saat siang terik.",
      "Ibu sedang menyiapkan makanan dan minuman untuk tamu.",
      "Warga sedang membersihkan selokan di pinggir jalan.",
      "Kakak mengantarkan nenek berobat ke puskesmas.",
      "Perjalanan ke kota hari ini terasa sangat lancar.",
      "Pekerjaan di kebun akhirnya selesai sebelum sore.",
      "Pakaian yang dijemur sejak pagi sudah kering semua.",
    ],
  },
  {
    group: "Kata ulang & reduplikasi berimbuhan",
    category: "budaya_sosial",
    priority: 87,
    sentences: [
      "Sore ini kami jalan-jalan santai di sekitar kampung.",
      "Tolong bicara pelan-pelan agar saya mudah mengerti.",
      "Dia berjalan cepat-cepat karena langit mulai mendung.",
      "Mari kita kerjakan tugas ini bersama-sama.",
      "Ibu sedang bersiap-siap untuk pergi ke acara syukuran.",
      "Saya hanya melihat-lihat barang di pasar pagi ini.",
      "Berjalanlah hati-hati karena tanah masih sangat licin.",
      "Kami duduk-duduk di teras sambil minum teh hangat.",
      "Anak-anak berlari-lari mengejar layangan di lapangan.",
      "Warga saling bantu-membantu memperbaiki rumah tetangga.",
    ],
  },
];

async function run() {
  const all = AFFIX_GROUPS.flatMap((g) =>
    g.sentences.map((s) => ({
      source_text: s,
      category: g.category,
      priority: g.priority,
    }))
  );
  console.log(
    `[SEED-AFFIXES] Menyiapkan ${all.length} soal variasi imbuhan (${AFFIX_GROUPS.length} kelompok)...`
  );

  const existingRes = await pool.query<{ norm: string }>(
    `SELECT normalized_text AS norm FROM prompt_items`
  );
  const existing = new Set(existingRes.rows.map((r) => r.norm));
  const toInsert = all.filter((p) => !existing.has(normalizeText(p.source_text)));

  if (toInsert.length === 0) {
    console.log("[SEED-AFFIXES] Semua soal imbuhan sudah ada (0 ditambahkan).");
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
    `[SEED-AFFIXES] Berhasil menambahkan ${toInsert.length} soal imbuhan baru. Total soal aktif: ${countRes.rows[0].total}.`
  );

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("[SEED-AFFIXES] Gagal:", err);
  process.exit(1);
});
