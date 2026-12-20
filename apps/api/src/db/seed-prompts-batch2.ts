import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";

interface BatchPrompt {
  source_text: string;
  category:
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
  unit_type: "word" | "phrase" | "sentence";
  priority: number;
}

/**
 * Batch 2 Bank Soal (~150 kalimat baru):
 * 1. Pasar & Jual-Beli
 * 2. Arah, Jalan & Perjalanan
 * 3. Ladang, Kebun, Hutan & Sungai
 * 4. Permintaan, Ajakan & Penolakan Halus
 * 5. Perbandingan, Kepemilikan & Kondisi
 */
const BATCH2_PROMPTS: BatchPrompt[] = [
  // 1. PASAR & JUAL-BELI
  { source_text: "Berapa harga ikan ini satu kilo?", category: "makanan", unit_type: "sentence", priority: 86 },
  { source_text: "Bisa kurang sedikit harganya?", category: "aktivitas", unit_type: "sentence", priority: 86 },
  { source_text: "Saya mau beli dua ikat sayur pakis.", category: "makanan", unit_type: "sentence", priority: 85 },
  { source_text: "Apakah beras ini masih baru?", category: "makanan", unit_type: "sentence", priority: 85 },
  { source_text: "Tolong timbangkan gula satu kilogram.", category: "makanan", unit_type: "sentence", priority: 84 },
  { source_text: "Uang saya kurang, boleh saya bayar besok?", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Ini uang kembaliannya, silakan dihitung dulu.", category: "waktu_angka", unit_type: "sentence", priority: 84 },
  { source_text: "Di warung sebelah harganya lebih murah.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Sayur di pasar pagi ini masih sangat segar.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Apakah kamu menjual buah durian hari ini?", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Saya hanya mau melihat-lihat dulu.", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Tolong bungkuskan ikan goreng ini untuk dibawa pulang.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Semua belanjaan sudah dimasukkan ke dalam kantong.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Hari ini pasar sangat ramai karena hari minggu.", category: "waktu_angka", unit_type: "sentence", priority: 82 },
  { source_text: "Jangan lupa membawa uang tunai sebelum pergi ke pasar.", category: "aktivitas", unit_type: "sentence", priority: 82 },
  { source_text: "Berapa total semua belanjaan saya hari ini?", category: "waktu_angka", unit_type: "sentence", priority: 85 },
  { source_text: "Cabai dan bawang hari ini sedang mahal.", category: "makanan", unit_type: "sentence", priority: 82 },
  { source_text: "Apakah ada minyak goreng ukuran kecil?", category: "makanan", unit_type: "sentence", priority: 82 },
  { source_text: "Saya mau membeli kopi dan gula untuk di rumah.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Terima kasih sudah berbelanja di tempat kami.", category: "sapaan", unit_type: "sentence", priority: 83 },

  // 2. ARAH, JALAN & PERJALANAN
  { source_text: "Di mana jalan menuju ke pelabuhan?", category: "aktivitas", unit_type: "sentence", priority: 86 },
  { source_text: "Rumahnya ada di sebelah kanan setelah jembatan.", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Jalan ke sana masih jauh atau sudah dekat?", category: "aktivitas", unit_type: "sentence", priority: 86 },
  { source_text: "Lurus saja terus, nanti belok kiri di pertigaan.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Kita naik perahu atau naik motor ke kampung sebelah?", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Jembatan kayu itu sedang diperbaiki warga.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Bensin motor saya hampir habis di tengah jalan.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Perjalanan dari sini ke kota memakan waktu dua jam.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Hati-hati, banyak lubang di jalan depan sana.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Kami tersesat sebentar karena jalannya bercabang dua.", category: "aktivitas", unit_type: "sentence", priority: 82 },
  { source_text: "Apakah mobil bisa lewat jalan tanah ini?", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Rumah kepala kampung ada di seberang sungai.", category: "budaya_sosial", unit_type: "sentence", priority: 83 },
  { source_text: "Tunggu saya di depan masjid atau di simpang jalan.", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Kami berangkat pagi sekali supaya sampai sebelum siang.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Apakah kamu tahu arah pulang dari sini?", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Di sebelah kiri jalan ada kebun karet yang luas.", category: "alam", unit_type: "sentence", priority: 82 },
  { source_text: "Kami berhenti sebentar untuk istirahat di pinggir jalan.", category: "aktivitas", unit_type: "sentence", priority: 82 },
  { source_text: "Angkutan ke kota berangkat setiap pagi jam tujuh.", category: "waktu_angka", unit_type: "sentence", priority: 82 },
  { source_text: "Jangan ngebut karena jalan masih basah habis hujan.", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Akhirnya kami sampai di rumah dengan selamat.", category: "sapaan", unit_type: "sentence", priority: 84 },

  // 3. LADANG, KEBUN, HUTAN & SUNGAI
  { source_text: "Kapan mulai menanam padi di ladang tahun ini?", category: "alam", unit_type: "sentence", priority: 85 },
  { source_text: "Tadi pagi kami dapat banyak ikan di sungai.", category: "alam", unit_type: "sentence", priority: 86 },
  { source_text: "Ayah pergi menyadap karet sejak subuh.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Rumput di sekitar kebun sudah mulai tinggi.", category: "alam", unit_type: "sentence", priority: 83 },
  { source_text: "Kami memetik buah rambutan langsung dari pohonnya.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Air sungai hari ini keruh karena hujan di hulu.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Jangan menebang pohon sembarangan di hutan.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Hasil panen padi tahun ini cukup untuk makan setahun.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Kami memasang jaring ikan di pinggir sungai sore tadi.", category: "aktivitas", unit_type: "sentence", priority: 82 },
  { source_text: "Di pondok kebun kami sering memasak nasi dan sayur.", category: "makanan", unit_type: "sentence", priority: 82 },
  { source_text: "Bawa parang dan topi sebelum berangkat ke ladang.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Musim durian biasanya datang di akhir tahun.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Kami menanam singkong, jagung, dan sayur di belakang rumah.", category: "alam", unit_type: "sentence", priority: 82 },
  { source_text: "Suara air sungai terdengar tenang di pagi hari.", category: "alam", unit_type: "sentence", priority: 81 },
  { source_text: "Banyak burung hinggap di pohon buah dekat ladang.", category: "alam", unit_type: "sentence", priority: 82 },
  { source_text: "Kayu bakar sudah dikumpulkan di bawah kolong rumah.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Tanaman ini harus disiram setiap sore agar tidak layu.", category: "alam", unit_type: "sentence", priority: 82 },
  { source_text: "Kami mencari rebung dan pakis di pinggir hutan.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Perahu kecil ini biasa dipakai untuk menyeberang sungai.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Setelah panen selesai, warga mengadakan syukuran bersama.", category: "budaya_sosial", unit_type: "sentence", priority: 83 },

  // 4. PERMINTAAN, AJAKAN & PENOLAKAN HALUS
  { source_text: "Maaf, saya tidak bisa ikut hari ini karena ada urusan di rumah.", category: "sapaan", unit_type: "sentence", priority: 86 },
  { source_text: "Kalau tidak sibuk, tolong bantu saya sebentar.", category: "sapaan", unit_type: "sentence", priority: 86 },
  { source_text: "Mari kita duduk dulu sambil minum kopi.", category: "sapaan", unit_type: "sentence", priority: 85 },
  { source_text: "Bolehkah saya meminjam pulpen kamu sebentar?", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Terima kasih banyak, lain kali saja saya mampir lagi.", category: "sapaan", unit_type: "sentence", priority: 85 },
  { source_text: "Silakan dicicipi kuenya, jangan sungkan.", category: "makanan", unit_type: "sentence", priority: 84 },
  { source_text: "Maaf merepotkan, boleh minta tolong ambilkan tas itu?", category: "sapaan", unit_type: "sentence", priority: 84 },
  { source_text: "Ayo kita pergi bersama-sama supaya lebih ramai.", category: "budaya_sosial", unit_type: "sentence", priority: 84 },
  { source_text: "Saya rasa lebih baik kita berangkat besok pagi saja.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Tolong jangan ribut, adik sedang tidur.", category: "keluarga", unit_type: "sentence", priority: 84 },
  { source_text: "Kalau kamu butuh bantuan, langsung kabari saya ya.", category: "sapaan", unit_type: "sentence", priority: 85 },
  { source_text: "Maaf saya terlambat datang, tadi macet di jalan.", category: "sapaan", unit_type: "sentence", priority: 84 },
  { source_text: "Tidak usah repot-repot, air putih saja sudah cukup.", category: "makanan", unit_type: "sentence", priority: 84 },
  { source_text: "Boleh saya titip pesan untuk kakakmu?", category: "keluarga", unit_type: "sentence", priority: 83 },
  { source_text: "Mari kita selesaikan pekerjaan ini bersama-sama.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Tolong periksa lagi apakah ada yang tertinggal.", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Saya setuju dengan pendapat kamu tadi.", category: "budaya_sosial", unit_type: "sentence", priority: 83 },
  { source_text: "Maaf saya belum bisa memberi jawaban sekarang.", category: "sapaan", unit_type: "sentence", priority: 83 },
  { source_text: "Jangan lupa datang ke acara syukuran di rumah kami besok.", category: "budaya_sosial", unit_type: "sentence", priority: 84 },
  { source_text: "Terima kasih atas perhatian dan kebaikan kalian semua.", category: "sapaan", unit_type: "sentence", priority: 84 },

  // 5. PERBANDINGAN, KEPEMILIKAN & KONDISI
  { source_text: "Baju yang ini lebih bagus daripada yang kemarin.", category: "emosi_sifat", unit_type: "sentence", priority: 85 },
  { source_text: "Milik siapa perahu yang di pinggir sungai itu?", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Rumah dia paling besar di ujung kampung.", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Tas hitam ini punya saya, bukan punya dia.", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Botol air ini sudah kosong, tolong isi lagi.", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Ember di kamar mandi sudah penuh air.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Sepatu lama saya sudah rusak dan tidak bisa dipakai lagi.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Pisau ini sangat tajam, hati-hati saat memakainya.", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Hari ini terasa lebih dingin daripada kemarin.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Anak itu lebih tinggi daripada kakaknya.", category: "keluarga", unit_type: "sentence", priority: 83 },
  { source_text: "Kamar ini sangat bersih setelah disapu.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Pakaian yang dijemur di luar sudah kering semua.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Jalan yang baru ini lebih lebar dan rata.", category: "aktivitas", unit_type: "sentence", priority: 83 },
  { source_text: "Buah yang sudah matang warnanya kuning dan harum.", category: "makanan", unit_type: "sentence", priority: 83 },
  { source_text: "Ponsel baru itu baterainya lebih awet.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Kopi ini kurang manis, tambahkan sedikit gula lagi.", category: "makanan", unit_type: "sentence", priority: 84 },
  { source_text: "Lampu di teras mati, sepertinya bolamnya putus.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Meja kayu ini terlalu berat untuk dipindahkan sendiri.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Dari semua makanan di sini, ikan bakar yang paling enak.", category: "makanan", unit_type: "sentence", priority: 84 },
  { source_text: "Apakah barang-barang ini semua milik keluarga kamu?", category: "keluarga", unit_type: "sentence", priority: 84 },

  // BONUS: KALIMAT PANJANG GABUNGAN 5 TEMA
  {
    source_text: "Tadi pagi saya pergi ke pasar untuk membeli ikan segar dan sayur, tetapi harganya sedang naik.",
    category: "makanan",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Kalau kamu mau pergi ke rumah paman, lurus saja melewati jembatan kayu lalu belok kanan.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Maaf saya tidak bisa ikut memancing ke sungai hari ini karena harus membantu ibu membersihkan kebun.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Perahu baru milik paman jauh lebih cepat daripada perahu lama kami saat melawan arus sungai.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Walaupun jarak dari rumah ke pasar cukup jauh, warga tetap semangat berjualan setiap pagi.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 73,
  },
];

async function run() {
  console.log(`[SEED-BATCH2] Menyiapkan ${BATCH2_PROMPTS.length} soal baru...`);

  const existingRes = await pool.query<{ norm: string }>(
    `SELECT normalized_text AS norm FROM prompt_items`
  );
  const existingSet = new Set(existingRes.rows.map((r) => r.norm));

  const toInsert = BATCH2_PROMPTS.filter(
    (p) => !existingSet.has(normalizeText(p.source_text))
  );

  if (toInsert.length === 0) {
    console.log("[SEED-BATCH2] Semua soal sudah ada di database (0 ditambahkan).");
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
      item.unit_type,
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
    `[SEED-BATCH2] Berhasil menambahkan ${toInsert.length} soal baru. Total soal aktif: ${countRes.rows[0].total}.`
  );

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("[SEED-BATCH2] Gagal:", err);
  process.exit(1);
});
