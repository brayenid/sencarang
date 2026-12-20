import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";

interface StoryPrompt {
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
  unit_type: "sentence";
  priority: number;
}

/**
 * Batch 3 Bank Soal: Cerita Pendek & Narasi Panjang (2–4 kalimat per soal)
 * Dirancang agar AI mempelajari alur cerita, kata ganti lintas kalimat,
 * transisi waktu, dan gaya bertutur alami bahasa daerah.
 */
const STORY_PROMPTS: StoryPrompt[] = [
  {
    source_text:
      "Pagi ini matahari bersinar cerah di kampung kami. Ayah dan ibu sudah bersiap sejak subuh untuk pergi ke ladang. Mereka membawa bekal nasi, ikan bakar, dan air minum di dalam keranjang.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text:
      "Kemarin sore hujan turun sangat deras disertai angin kencang. Air sungai di belakang kampung langsung naik dan berubah menjadi keruh. Warga diminta berhati-hati saat menyeberang memakai perahu.",
    category: "alam",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text:
      "Setiap hari Minggu pagi, pasar di kota selalu ramai dikunjungi warga dari berbagai kampung. Ibu membeli sayur pakis, ikan segar, cabai, dan buah rambutan. Setelah semua belanjaan cukup, kami singgah sebentar minum teh hangat sebelum pulang.",
    category: "makanan",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text:
      "Waktu saya masih kecil, kakek sering mengajak saya memancing di pinggir sungai. Kami duduk tenang di bawah pohon besar sambil menunggu ikan memakan umpan. Kalau dapat ikan banyak, nenek langsung memasaknya menjadi sayur asam yang sangat enak.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text:
      "Bulan depan keluarga paman akan mengadakan acara syukuran di kampung sebelah. Semua kerabat dan tetangga diundang untuk hadir dan makan bersama. Sejak beberapa hari sebelumnya, warga sudah bergotong royong menyiapkan tenda dan bahan masakan.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text:
      "Tadi pagi motor saya kehabisan bensin di tengah jalan menuju kebun. Untung ada seorang kenalan yang lewat dan mau membantu membelikan bensin di warung terdekat. Saya sangat berterima kasih atas kebaikannya hari ini.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text:
      "Musim durian adalah waktu yang paling ditunggu oleh anak-anak di kampung. Setiap pagi mereka berjalan ke kebun untuk mencari buah durian yang jatuh di malam hari. Aroma buah yang matang membuat suasana rumah terasa sangat ramai dan gembira.",
    category: "makanan",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text:
      "Malam ini udara di kampung terasa jauh lebih dingin daripada biasanya. Kami sekeluarga berkumpul di ruang depan sambil menyeduh kopi panas dan makan singkong rebus. Ayah bercerita tentang pengalamannya saat masih muda dulu.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Sudah tiga hari adik tidak masuk sekolah karena badannya demam dan batuk. Ibu segera membawanya berobat ke puskesmas terdekat agar diperiksa dokter. Sekarang keadaannya mulai membaik dan dia sudah mau makan bubur hangat.",
    category: "tubuh",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Di ujung kampung kami masih berdiri sebuah rumah kayu tua yang sangat kokoh. Tiang-tiangnya terbuat dari kayu ulin yang tahan hujan dan panas selama puluhan tahun. Banyak tamu dari luar daerah datang untuk melihat dan mendengarkan sejarahnya.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Pagi-pagi sekali kami berangkat menyusuri sungai menggunakan perahu bermesin. Di kanan dan kiri sungai, pepohonan masih hijau dan suara burung terdengar jelas. Perjalanan terasa menyenangkan walaupun memakan waktu lebih dari satu jam.",
    category: "alam",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Ketika musim panen padi tiba, seluruh anggota keluarga turun ke ladang bersama-sama. Mereka bekerja dari pagi hingga sore dengan penuh semangat sambil sesekali bercanda. Hasil panen tahun ini cukup melimpah untuk disimpan di lumbung.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Hari ini seorang teman lama datang berkunjung ke rumah saya setelah bertahun-tahun merantau di kota. Kami langsung bersalaman dan berbincang panjang tentang kabar keluarga masing-masing. Rasanya sangat senang bisa bertemu lagi dalam keadaan sehat.",
    category: "sapaan",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Sebelum berangkat bekerja ke hutan, ayah selalu memeriksa parang, sepatu, dan bekal air minumnya. Dia juga mengingatkan kami di rumah agar tidak lupa mengunci pintu saat sore hari. Sekitar pukul lima sore, ayah biasanya sudah kembali ke rumah.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Di belakang rumah kami terdapat kebun kecil tempat ibu menanam cabai, serai, dan daun singkong. Setiap sore saya membantu ibu menyiram tanaman agar tidak layu saat cuaca panas. Dengan begitu, ibu tidak perlu selalu membeli sayur ke warung.",
    category: "alam",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Kemarin warga kampung berkumpul di balai untuk membicarakan perbaikan jembatan kayu yang mulai lapuk. Semua sepakat untuk bekerja bakti pada hari Sabtu pagi secara bersama-sama. Bapak-bapak membawa peralatan kayu, sedangkan ibu-ibu menyiapkan makanan dan minuman.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Saya sempat bingung mencari kunci rumah yang hilang sejak tadi siang. Semua laci meja dan isi tas sudah saya periksa satu per satu, tetapi tetap tidak ketemu. Ternyata kunci itu masih menempel di pintu belakang sejak pagi.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Nenek selalu berpesan kepada cucu-cucunya agar tidak melupakan bahasa daerah sendiri. Menurut nenek, bahasa adalah warisan berharga yang menjaga identitas dan persaudaraan kita. Karena itu, saya mulai rajin mencatat kata dan kalimat setiap hari.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text:
      "Siang ini cuaca sangat terik sehingga jalanan tanah di depan rumah menjadi berdebu. Kami memilih beristirahat di teras yang teduh sambil menikmati buah mangga yang baru dipetik. Menjelang sore, angin mulai bertiup sejuk dari arah bukit.",
    category: "alam",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text:
      "Minggu lalu kami mengunjungi rumah paman di Barong Tongkok untuk menghadiri pernikahan sepupu. Acaranya berlangsung sangat meriah dengan tarian tradisional dan musik gong. Banyak sanak saudara dari kampung jauh yang ikut datang merayakan.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Tadi malam lampu di seluruh kampung padam selama hampir dua jam karena hujan petir. Kami menyalakan lilin di ruang tengah dan duduk bercerita bersama sampai listrik menyala kembali. Meskipun gelap, suasana rumah tetap terasa hangat dan akrab.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text:
      "Kalau ada tamu datang dari jauh, keluarga kami selalu menyambutnya dengan senyum dan menyuguhkan kopi hangat. Setelah tamu beristirahat sebentar, ibu segera menyiapkan nasi dan lauk seadanya di meja makan. Menghormati tamu adalah kebiasaan baik yang terus kami jaga.",
    category: "sapaan",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text:
      "Saya bangun kesiangan hari ini karena semalam tidur terlalu larut mengerjakan tugas. Saya langsung mandi cepat-cepat dan hanya sempat minum segelas air sebelum berangkat. Untungnya jalanan pagi ini lancar sehingga saya tidak terlambat sampai di tempat tujuan.",
    category: "waktu_angka",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text:
      "Setiap kali musim kemarau panjang datang, air sumur di beberapa rumah mulai berkurang. Warga saling membantu mengambil air bersih dari mata air di dekat hutan. Kami berharap hujan segera turun agar ladang dan kebun kembali subur.",
    category: "alam",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text:
      "Kakak saya bekerja di luar kota, tetapi dia selalu menyempatkan diri menelepon orang tua setiap akhir pekan. Dia sering menanyakan kabar kesehatan ayah, ibu, dan adik-adik di kampung. Setiap libur panjang tiba, kakak pasti pulang membawa oleh-oleh untuk semua.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 68,
  },
];

async function run() {
  console.log(`[SEED-STORIES] Menyiapkan ${STORY_PROMPTS.length} soal cerita panjang...`);

  const existingRes = await pool.query<{ norm: string }>(
    `SELECT normalized_text AS norm FROM prompt_items`
  );
  const existingSet = new Set(existingRes.rows.map((r) => r.norm));

  const toInsert = STORY_PROMPTS.filter(
    (p) => !existingSet.has(normalizeText(p.source_text))
  );

  if (toInsert.length === 0) {
    console.log("[SEED-STORIES] Semua soal cerita sudah ada di database (0 ditambahkan).");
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
    `[SEED-STORIES] Berhasil menambahkan ${toInsert.length} soal cerita baru. Total soal aktif: ${countRes.rows[0].total}.`
  );

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("[SEED-STORIES] Gagal:", err);
  process.exit(1);
});
