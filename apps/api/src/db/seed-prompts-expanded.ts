import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";

interface ExpandedPrompt {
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
 * Seed perluasan Bank Soal (~300 soal baru):
 * - Prioritas 95–100: Kata fungsi & kata tanya inti yang masih kosong/tipis di kamus
 * - Prioritas 80–90 : Kalimat percakapan sehari-hari (pendek–menengah)
 * - Prioritas 65–75 : Kalimat panjang & majemuk (10–20 kata) untuk melatih pola tata bahasa AI
 */
const EXPANDED_PROMPTS: ExpandedPrompt[] = [
  // =========================================================================
  // TAHAP A: KATA FUNGSI, PREPOSISI, KONJUNGSI & KATA TANYA INTI (Priority 95-100)
  // =========================================================================
  { source_text: "Kapan", category: "waktu_angka", unit_type: "word", priority: 100 },
  { source_text: "Kenapa", category: "sapaan", unit_type: "word", priority: 100 },
  { source_text: "Mengapa", category: "sapaan", unit_type: "word", priority: 99 },
  { source_text: "Di mana", category: "sapaan", unit_type: "phrase", priority: 100 },
  { source_text: "Ke mana", category: "aktivitas", unit_type: "phrase", priority: 100 },
  { source_text: "Dari mana", category: "aktivitas", unit_type: "phrase", priority: 100 },
  { source_text: "Berapa", category: "waktu_angka", unit_type: "word", priority: 99 },
  { source_text: "Bagaimana", category: "sapaan", unit_type: "word", priority: 99 },
  { source_text: "Jangan", category: "aktivitas", unit_type: "word", priority: 99 },
  { source_text: "Bukan", category: "emosi_sifat", unit_type: "word", priority: 98 },
  { source_text: "Belum", category: "waktu_angka", unit_type: "word", priority: 98 },
  { source_text: "Sudah", category: "waktu_angka", unit_type: "word", priority: 98 },
  { source_text: "Sedang", category: "waktu_angka", unit_type: "word", priority: 97 },
  { source_text: "Karena", category: "budaya_sosial", unit_type: "word", priority: 98 },
  { source_text: "Kalau", category: "budaya_sosial", unit_type: "word", priority: 98 },
  { source_text: "Tetapi", category: "budaya_sosial", unit_type: "word", priority: 97 },
  { source_text: "Atau", category: "budaya_sosial", unit_type: "word", priority: 97 },
  { source_text: "Dengan", category: "budaya_sosial", unit_type: "word", priority: 97 },
  { source_text: "Untuk", category: "budaya_sosial", unit_type: "word", priority: 97 },
  { source_text: "Supaya", category: "budaya_sosial", unit_type: "word", priority: 96 },
  { source_text: "Walaupun", category: "budaya_sosial", unit_type: "word", priority: 96 },
  { source_text: "Sebelum", category: "waktu_angka", unit_type: "word", priority: 96 },
  { source_text: "Sesudah", category: "waktu_angka", unit_type: "word", priority: 96 },
  { source_text: "Ketika", category: "waktu_angka", unit_type: "word", priority: 96 },
  { source_text: "Sambil", category: "aktivitas", unit_type: "word", priority: 95 },
  { source_text: "Ke", category: "aktivitas", unit_type: "word", priority: 99 },
  { source_text: "Dari", category: "aktivitas", unit_type: "word", priority: 99 },
  { source_text: "Di sini", category: "rumah_benda", unit_type: "phrase", priority: 98 },
  { source_text: "Di sana", category: "rumah_benda", unit_type: "phrase", priority: 98 },
  { source_text: "Kita semua", category: "keluarga", unit_type: "phrase", priority: 97 },

  // =========================================================================
  // TAHAP B: KALIMAT PERCAKAPAN SEHARI-HARI (Priority 80-90)
  // =========================================================================
  // Sapaan & Perkenalan
  { source_text: "Kamu mau pergi ke mana hari ini?", category: "sapaan", unit_type: "sentence", priority: 90 },
  { source_text: "Kamu baru pulang dari mana?", category: "sapaan", unit_type: "sentence", priority: 90 },
  { source_text: "Sudah lama kita tidak bertemu.", category: "sapaan", unit_type: "sentence", priority: 89 },
  { source_text: "Bagaimana kabar keluarga di kampung?", category: "sapaan", unit_type: "sentence", priority: 89 },
  { source_text: "Kabar saya baik, terima kasih.", category: "sapaan", unit_type: "sentence", priority: 89 },
  { source_text: "Silakan masuk dan duduk dulu.", category: "sapaan", unit_type: "sentence", priority: 88 },
  { source_text: "Mari mampir sebentar ke rumah saya.", category: "sapaan", unit_type: "sentence", priority: 88 },
  { source_text: "Saya mau pulang dulu, sampai jumpa besok.", category: "sapaan", unit_type: "sentence", priority: 88 },
  { source_text: "Hati-hati di jalan, semoga selamat sampai rumah.", category: "sapaan", unit_type: "sentence", priority: 88 },
  { source_text: "Maaf, saya tidak sengaja.", category: "sapaan", unit_type: "sentence", priority: 88 },
  { source_text: "Tidak apa-apa, jangan dipikirkan.", category: "sapaan", unit_type: "sentence", priority: 87 },
  { source_text: "Boleh saya bertanya sesuatu?", category: "sapaan", unit_type: "sentence", priority: 87 },
  { source_text: "Siapa nama orang yang berdiri di sana?", category: "sapaan", unit_type: "sentence", priority: 87 },
  { source_text: "Saya berasal dari kampung ini.", category: "sapaan", unit_type: "sentence", priority: 87 },
  { source_text: "Sudah berapa lama kamu tinggal di sini?", category: "sapaan", unit_type: "sentence", priority: 86 },

  // Keluarga
  { source_text: "Ayah sedang pergi ke kebun.", category: "keluarga", unit_type: "sentence", priority: 89 },
  { source_text: "Ibu sedang memasak di dapur.", category: "keluarga", unit_type: "sentence", priority: 89 },
  { source_text: "Kakak saya bekerja di kota.", category: "keluarga", unit_type: "sentence", priority: 87 },
  { source_text: "Adik masih tidur di kamar.", category: "keluarga", unit_type: "sentence", priority: 87 },
  { source_text: "Kakek dan nenek tinggal bersama kami.", category: "keluarga", unit_type: "sentence", priority: 87 },
  { source_text: "Anak-anak sedang bermain di halaman rumah.", category: "keluarga", unit_type: "sentence", priority: 86 },
  { source_text: "Paman datang berkunjung dari kampung sebelah.", category: "keluarga", unit_type: "sentence", priority: 86 },
  { source_text: "Apakah orang tuamu ada di rumah?", category: "keluarga", unit_type: "sentence", priority: 86 },
  { source_text: "Kami sekeluarga akan berkumpul minggu depan.", category: "keluarga", unit_type: "sentence", priority: 85 },
  { source_text: "Saudara saya ada tiga orang.", category: "keluarga", unit_type: "sentence", priority: 85 },
  { source_text: "Tolong panggilkan kakakmu sebentar.", category: "keluarga", unit_type: "sentence", priority: 85 },
  { source_text: "Cucu kakek sudah besar sekarang.", category: "keluarga", unit_type: "sentence", priority: 84 },
  { source_text: "Suami saya baru saja pulang kerja.", category: "keluarga", unit_type: "sentence", priority: 84 },
  { source_text: "Istri saya sedang menjemur pakaian.", category: "keluarga", unit_type: "sentence", priority: 84 },
  { source_text: "Keluarga kami sangat senang melihat kedatanganmu.", category: "keluarga", unit_type: "sentence", priority: 84 },

  // Makanan & Minuman
  { source_text: "Apakah kamu sudah makan?", category: "makanan", unit_type: "sentence", priority: 90 },
  { source_text: "Saya belum makan dari pagi.", category: "makanan", unit_type: "sentence", priority: 89 },
  { source_text: "Mari kita makan bersama sekarang.", category: "makanan", unit_type: "sentence", priority: 89 },
  { source_text: "Makanan ini rasanya sangat enak.", category: "makanan", unit_type: "sentence", priority: 88 },
  { source_text: "Sayur ini terlalu pedas untuk saya.", category: "makanan", unit_type: "sentence", priority: 87 },
  { source_text: "Tolong ambilkan air minum segelas.", category: "makanan", unit_type: "sentence", priority: 88 },
  { source_text: "Saya haus, mau minum air hangat.", category: "makanan", unit_type: "sentence", priority: 87 },
  { source_text: "Hari ini kita makan ikan bakar dan sambal.", category: "makanan", unit_type: "sentence", priority: 86 },
  { source_text: "Nasi di panci sudah matang.", category: "makanan", unit_type: "sentence", priority: 86 },
  { source_text: "Buah durian ini manis sekali.", category: "makanan", unit_type: "sentence", priority: 86 },
  { source_text: "Jangan lupa mencuci tangan sebelum makan.", category: "makanan", unit_type: "sentence", priority: 86 },
  { source_text: "Apakah kamu mau minum kopi atau teh?", category: "makanan", unit_type: "sentence", priority: 85 },
  { source_text: "Saya sudah kenyang, terima kasih banyak.", category: "makanan", unit_type: "sentence", priority: 85 },
  { source_text: "Garamnya habis, tolong beli di warung.", category: "makanan", unit_type: "sentence", priority: 85 },
  { source_text: "Masakan ibu selalu paling lezat.", category: "makanan", unit_type: "sentence", priority: 84 },

  // Aktivitas Sehari-hari
  { source_text: "Saya mau pergi ke pasar pagi ini.", category: "aktivitas", unit_type: "sentence", priority: 89 },
  { source_text: "Tolong bantu saya mengangkat barang ini.", category: "aktivitas", unit_type: "sentence", priority: 89 },
  { source_text: "Tunggu sebentar, saya sedang bersiap-siap.", category: "aktivitas", unit_type: "sentence", priority: 88 },
  { source_text: "Jangan pergi dulu, hujan masih turun.", category: "aktivitas", unit_type: "sentence", priority: 88 },
  { source_text: "Saya tidak tahu di mana kunci motornya.", category: "aktivitas", unit_type: "sentence", priority: 87 },
  { source_text: "Kamu sedang mengerjakan apa sekarang?", category: "aktivitas", unit_type: "sentence", priority: 87 },
  { source_text: "Saya mau mandi dulu sebelum berangkat.", category: "aktivitas", unit_type: "sentence", priority: 87 },
  { source_text: "Kami mau mencari ikan di sungai.", category: "aktivitas", unit_type: "sentence", priority: 86 },
  { source_text: "Ayo kita berangkat sekarang supaya tidak terlambat.", category: "aktivitas", unit_type: "sentence", priority: 86 },
  { source_text: "Dia sedang membaca buku di teras.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Saya lupa membawa dompet dari rumah.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Tolong bukakan pintu sebentar.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Matikan lampu kalau sudah mau tidur.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Saya mau istirahat sebentar karena capek.", category: "aktivitas", unit_type: "sentence", priority: 85 },
  { source_text: "Bisa tolong antar saya ke sana?", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Dia berjalan sangat cepat di depan kita.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Jangan lupa mengunci pintu sebelum pergi.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Saya sedang belajar berbicara bahasa daerah.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Coba ulangi pelan-pelan, saya kurang jelas mendengar.", category: "aktivitas", unit_type: "sentence", priority: 84 },
  { source_text: "Berapa harga barang ini?", category: "aktivitas", unit_type: "sentence", priority: 86 },

  // Waktu & Angka
  { source_text: "Sekarang sudah jam berapa?", category: "waktu_angka", unit_type: "sentence", priority: 89 },
  { source_text: "Kapan kamu akan pulang ke kampung?", category: "waktu_angka", unit_type: "sentence", priority: 89 },
  { source_text: "Besok pagi saya harus bangun cepat.", category: "waktu_angka", unit_type: "sentence", priority: 87 },
  { source_text: "Kemarin sore hujan turun sangat deras.", category: "waktu_angka", unit_type: "sentence", priority: 87 },
  { source_text: "Malam ini udaranya terasa cukup dingin.", category: "waktu_angka", unit_type: "sentence", priority: 86 },
  { source_text: "Tadi siang saya bertemu dia di jalan.", category: "waktu_angka", unit_type: "sentence", priority: 86 },
  { source_text: "Sebentar lagi matahari akan terbenam.", category: "waktu_angka", unit_type: "sentence", priority: 85 },
  { source_text: "Sudah dua hari dia tidak datang ke sini.", category: "waktu_angka", unit_type: "sentence", priority: 85 },
  { source_text: "Bulan depan ada acara besar di kampung.", category: "waktu_angka", unit_type: "sentence", priority: 85 },
  { source_text: "Tahun lalu hasil panen kami cukup banyak.", category: "waktu_angka", unit_type: "sentence", priority: 84 },
  { source_text: "Saya menunggu kamu sejak tadi pagi.", category: "waktu_angka", unit_type: "sentence", priority: 84 },
  { source_text: "Berapa orang yang ikut pergi besok?", category: "waktu_angka", unit_type: "sentence", priority: 84 },
  { source_text: "Jaraknya sekitar lima kilometer dari sini.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Acara dimulai pukul delapan pagi.", category: "waktu_angka", unit_type: "sentence", priority: 83 },
  { source_text: "Jangan terlambat datang nanti malam.", category: "waktu_angka", unit_type: "sentence", priority: 83 },

  // Alam & Cuaca
  { source_text: "Hari ini cuacanya sangat panas.", category: "alam", unit_type: "sentence", priority: 88 },
  { source_text: "Langit mulai mendung, sepertinya mau hujan.", category: "alam", unit_type: "sentence", priority: 87 },
  { source_text: "Air sungai hari ini sedang naik.", category: "alam", unit_type: "sentence", priority: 87 },
  { source_text: "Jalan menuju kebun sangat licin setelah hujan.", category: "alam", unit_type: "sentence", priority: 86 },
  { source_text: "Angin bertiup kencang dari arah hutan.", category: "alam", unit_type: "sentence", priority: 85 },
  { source_text: "Pohon besar di pinggir jalan itu tumbang.", category: "alam", unit_type: "sentence", priority: 85 },
  { source_text: "Di hutan masih banyak burung berkicau pagi hari.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Air di sumur itu jernih dan dingin.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Malam ini bulan bersinar sangat terang.", category: "alam", unit_type: "sentence", priority: 84 },
  { source_text: "Bunga di depan rumah mulai bermekaran.", category: "alam", unit_type: "sentence", priority: 83 },
  { source_text: "Tanah di ladang ini sangat subur.", category: "alam", unit_type: "sentence", priority: 83 },
  { source_text: "Hati-hati ada ular di semak-semak.", category: "alam", unit_type: "sentence", priority: 83 },

  // Tubuh & Kesehatan
  { source_text: "Kepala saya terasa pusing hari ini.", category: "tubuh", unit_type: "sentence", priority: 87 },
  { source_text: "Perut saya sakit karena terlambat makan.", category: "tubuh", unit_type: "sentence", priority: 87 },
  { source_text: "Kaki saya pegal setelah berjalan jauh.", category: "tubuh", unit_type: "sentence", priority: 86 },
  { source_text: "Tangan saya terluka sedikit saat memotong kayu.", category: "tubuh", unit_type: "sentence", priority: 85 },
  { source_text: "Apakah kamu sudah minum obat?", category: "tubuh", unit_type: "sentence", priority: 86 },
  { source_text: "Badan saya terasa hangat seperti mau demam.", category: "tubuh", unit_type: "sentence", priority: 85 },
  { source_text: "Mata saya mengantuk sekali malam ini.", category: "tubuh", unit_type: "sentence", priority: 84 },
  { source_text: "Semoga kamu cepat sembuh ya.", category: "tubuh", unit_type: "sentence", priority: 86 },
  { source_text: "Suara saya serak karena batuk.", category: "tubuh", unit_type: "sentence", priority: 83 },
  { source_text: "Istirahat yang cukup supaya badan tetap sehat.", category: "tubuh", unit_type: "sentence", priority: 84 },

  // Emosi & Sifat
  { source_text: "Kenapa kamu terlihat sedih hari ini?", category: "emosi_sifat", unit_type: "sentence", priority: 87 },
  { source_text: "Saya sangat senang mendengar kabar baik itu.", category: "emosi_sifat", unit_type: "sentence", priority: 87 },
  { source_text: "Jangan marah, mari kita bicarakan baik-baik.", category: "emosi_sifat", unit_type: "sentence", priority: 86 },
  { source_text: "Dia orang yang sangat ramah dan suka menolong.", category: "emosi_sifat", unit_type: "sentence", priority: 86 },
  { source_text: "Saya takut berjalan sendirian di tempat gelap.", category: "emosi_sifat", unit_type: "sentence", priority: 85 },
  { source_text: "Barang ini terlalu berat untuk diangkat sendiri.", category: "emosi_sifat", unit_type: "sentence", priority: 85 },
  { source_text: "Baju baru itu warnanya sangat bagus.", category: "emosi_sifat", unit_type: "sentence", priority: 84 },
  { source_text: "Saya bingung memilih yang mana.", category: "emosi_sifat", unit_type: "sentence", priority: 84 },
  { source_text: "Jangan malu untuk bertanya kalau belum paham.", category: "emosi_sifat", unit_type: "sentence", priority: 84 },
  { source_text: "Rumah itu bersih dan rapi sekali.", category: "emosi_sifat", unit_type: "sentence", priority: 83 },

  // Rumah & Benda
  { source_text: "Di mana kamu meletakkan parang tadi?", category: "rumah_benda", unit_type: "sentence", priority: 86 },
  { source_text: "Tolong ambilkan sapu di belakang pintu.", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Atap rumah ini bocor saat hujan deras.", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Kursi kayu itu sangat kuat.", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Perahu kami ditambatkan di pinggir sungai.", category: "rumah_benda", unit_type: "sentence", priority: 85 },
  { source_text: "Tas saya tertinggal di atas meja.", category: "rumah_benda", unit_type: "sentence", priority: 84 },
  { source_text: "Piring dan gelas sudah dicuci bersih.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Halaman rumah perlu dibersihkan minggu ini.", category: "rumah_benda", unit_type: "sentence", priority: 83 },
  { source_text: "Bantal dan selimut sudah disiapkan di kamar.", category: "rumah_benda", unit_type: "sentence", priority: 82 },
  { source_text: "Ponsel saya baterainya hampir habis.", category: "rumah_benda", unit_type: "sentence", priority: 84 },

  // Budaya & Sosial
  { source_text: "Besok warga kampung akan gotong royong membersihkan jalan.", category: "budaya_sosial", unit_type: "sentence", priority: 87 },
  { source_text: "Kita harus menjaga adat dan bahasa leluhur kita.", category: "budaya_sosial", unit_type: "sentence", priority: 87 },
  { source_text: "Banyak tamu datang menghadiri upacara adat hari ini.", category: "budaya_sosial", unit_type: "sentence", priority: 86 },
  { source_text: "Mari kita saling menghormati satu sama lain.", category: "budaya_sosial", unit_type: "sentence", priority: 86 },
  { source_text: "Orang tua zaman dulu sering bercerita di malam hari.", category: "budaya_sosial", unit_type: "sentence", priority: 85 },
  { source_text: "Tetangga sebelah sangat baik kepada keluarga kami.", category: "budaya_sosial", unit_type: "sentence", priority: 85 },
  { source_text: "Apakah kamu ikut rapat di balai kampung nanti sore?", category: "budaya_sosial", unit_type: "sentence", priority: 85 },
  { source_text: "Anak muda sekarang perlu belajar bahasa daerahnya.", category: "budaya_sosial", unit_type: "sentence", priority: 85 },
  { source_text: "Semua orang berkumpul untuk merayakan panen bersama.", category: "budaya_sosial", unit_type: "sentence", priority: 84 },
  { source_text: "Terima kasih atas bantuan seluruh warga kampung.", category: "budaya_sosial", unit_type: "sentence", priority: 84 },

  // =========================================================================
  // TAHAP C: KALIMAT PANJANG & MAJEMUK (10-20 KATA, Priority 65-75)
  // Melatih kata penghubung, sebab-akibat, waktu, dan narasi utuh
  // =========================================================================
  {
    source_text: "Pagi ini kami berangkat lebih awal ke kebun karena kemarin hujan deras dan jalan masih licin.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 75,
  },
  {
    source_text: "Ibu sedang memasak sayur di dapur, sedangkan ayah memperbaiki pagar rumah di halaman depan.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 75,
  },
  {
    source_text: "Saya ingin pergi ke pasar untuk membeli ikan dan sayur, tetapi motor saya sedang dipakai kakak.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 75,
  },
  {
    source_text: "Walaupun hari sudah sore dan langit mulai mendung, mereka tetap semangat menyelesaikan pekerjaan di ladang.",
    category: "alam",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Sebelum kita berangkat menuju kampung sebelah, sebaiknya kita makan dulu supaya tidak lapar di jalan.",
    category: "makanan",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Ketika saya masih kecil, kakek sering mengajak saya memancing ikan di sungai dekat rumah.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Kalau kamu ada waktu luang besok siang, silakan mampir ke rumah untuk minum kopi bersama.",
    category: "sapaan",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Kami harus menjaga bahasa daerah agar anak cucu kita nanti tetap bisa menggunakannya dengan bangga.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 74,
  },
  {
    source_text: "Dia tidak bisa hadir pada pertemuan malam ini karena badannya sedang demam dan perlu istirahat.",
    category: "tubuh",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Sesudah hujan reda, anak-anak langsung keluar rumah untuk bermain bersama teman-teman di lapangan.",
    category: "alam",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Tolong sampaikan salam saya kepada orang tuamu kalau kamu sudah sampai di kampung nanti.",
    category: "sapaan",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Saya sudah mencari kunci rumah di meja dan di dalam tas, tetapi sampai sekarang belum ketemu.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Air sungai hari ini sangat deras, jadi jangan biarkan anak-anak berenang sendirian tanpa pengawasan orang dewasa.",
    category: "alam",
    unit_type: "sentence",
    priority: 73,
  },
  {
    source_text: "Kami membawa bekal nasi, ikan goreng, dan air minum saat pergi bekerja seharian di hutan.",
    category: "makanan",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text: "Meskipun jarak rumah kami cukup jauh dari kota, kehidupan di kampung terasa tenang dan nyaman.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text: "Setiap akhir pekan, warga kampung bergotong royong membersihkan selokan supaya tidak banjir saat hujan turun.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text: "Ayah berkata bahwa kita harus selalu jujur dan menghormati orang yang lebih tua di mana pun berada.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text: "Saya sangat bersyukur karena tahun ini hasil panen padi dan buah-buahan di kebun melimpah.",
    category: "alam",
    unit_type: "sentence",
    priority: 72,
  },
  {
    source_text: "Jangan lupa mematikan kompor dan mengunci semua jendela sebelum meninggalkan rumah dalam waktu lama.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text: "Kami berbincang sambil minum teh hangat di teras rumah hingga matahari mulai terbenam di barat.",
    category: "waktu_angka",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text: "Kalau jalan utama sedang diperbaiki, kita bisa lewat jalan pintas di belakang pasar agar lebih cepat.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text: "Nenek menyimpan banyak cerita lama tentang asal-usul kampung yang selalu menarik untuk didengarkan.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text: "Saya baru sadar bahwa dompet saya tertinggal di rumah ketika sudah sampai di depan warung.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 71,
  },
  {
    source_text: "Karena semalam tidur terlalu larut, pagi ini mata saya masih terasa sangat mengantuk.",
    category: "tubuh",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text: "Paman membawa banyak buah rambutan dan langsat dari kebunnya untuk dibagikan kepada tetangga sekitar.",
    category: "makanan",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text: "Di kampung kami, kalau ada keluarga yang mengadakan acara besar, semua warga langsung datang membantu.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text: "Saya ingin belajar lebih banyak kosakata bahasa daerah supaya bisa berbicara lancar dengan orang tua.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text: "Hujan deras disertai angin kencang tadi malam membuat beberapa dahan pohon patah di pinggir jalan.",
    category: "alam",
    unit_type: "sentence",
    priority: 70,
  },
  {
    source_text: "Kakak berjanji akan pulang ke kampung pada hari libur panjang bulan depan bersama seluruh keluarganya.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text: "Jika kamu merasa tidak enak badan, sebaiknya langsung pulang dan beristirahat daripada memaksakan diri bekerja.",
    category: "tubuh",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text: "Rumah kayu peninggalan kakek itu sudah berusia puluhan tahun, tetapi tiangnya masih sangat kokoh.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text: "Tadi pagi saya melihat banyak burung terbang rendah di atas ladang sebelum matahari naik tinggi.",
    category: "alam",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text: "Kami menunggu kedatangan perahu dari hulu sungai selama hampir satu jam di dermaga kampung.",
    category: "waktu_angka",
    unit_type: "sentence",
    priority: 69,
  },
  {
    source_text: "Saya merasa sangat bahagia melihat anak-anak muda mulai peduli mencatat bahasa dan budaya daerahnya.",
    category: "emosi_sifat",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text: "Tolong ingatkan saya besok pagi supaya tidak lupa membawa dokumen penting ke kantor kecamatan.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text: "Sayur pakis yang baru dipetik dari pinggir hutan rasanya jauh lebih segar ketika ditumis hangat.",
    category: "makanan",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text: "Walaupun berbeda kampung dan dialek, kita tetap bersaudara dan bisa saling memahami satu sama lain.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 68,
  },
  {
    source_text: "Setelah selesai membersihkan halaman rumah, kami duduk beristirahat di bawah pohon mangga yang rindang.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 67,
  },
  {
    source_text: "Saya tidak menyangka jalan menuju Barong Tongkok sekarang sudah jauh lebih bagus dibandingkan dulu.",
    category: "aktivitas",
    unit_type: "sentence",
    priority: 67,
  },
  {
    source_text: "Ketika musim kemarau datang terlalu panjang, warga harus menghemat air bersih untuk kebutuhan sehari-hari.",
    category: "alam",
    unit_type: "sentence",
    priority: 67,
  },
  {
    source_text: "Ibu selalu mengingatkan kami agar tidak membuang makanan karena banyak orang bekerja keras untuk menghasilkannya.",
    category: "makanan",
    unit_type: "sentence",
    priority: 67,
  },
  {
    source_text: "Adik terlihat sangat gembira karena nilai ujiannya di sekolah bulan ini meningkat cukup tinggi.",
    category: "emosi_sifat",
    unit_type: "sentence",
    priority: 66,
  },
  {
    source_text: "Sebelum tidur malam, pastikan semua peralatan di luar rumah sudah disimpan agar tidak kehujanan.",
    category: "rumah_benda",
    unit_type: "sentence",
    priority: 66,
  },
  {
    source_text: "Kami berencana mengunjungi rumah paman di kampung seberang sungai pada hari Minggu pagi nanti.",
    category: "keluarga",
    unit_type: "sentence",
    priority: 66,
  },
  {
    source_text: "Kalau ada kata yang kurang tepat ejaannya, silakan bantu perbaiki agar arsip bahasa kita makin rapi.",
    category: "budaya_sosial",
    unit_type: "sentence",
    priority: 66,
  },
];

async function run() {
  console.log(`[SEED-PROMPTS] Menyiapkan ${EXPANDED_PROMPTS.length} soal perluasan Bank Soal...`);

  const existingRes = await pool.query<{ norm: string }>(
    `SELECT normalized_text AS norm FROM prompt_items`
  );
  const existingSet = new Set(existingRes.rows.map((r) => r.norm));

  const toInsert = EXPANDED_PROMPTS.filter(
    (p) => !existingSet.has(normalizeText(p.source_text))
  );

  if (toInsert.length === 0) {
    console.log("[SEED-PROMPTS] Semua soal sudah ada di database (0 ditambahkan).");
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
    `[SEED-PROMPTS] Berhasil menambahkan ${toInsert.length} soal baru. Total soal aktif: ${countRes.rows[0].total}.`
  );

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("[SEED-PROMPTS] Gagal:", err);
  process.exit(1);
});
