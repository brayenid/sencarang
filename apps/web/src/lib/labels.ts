/**
 * Pemetaan label tampilan Bahasa Indonesia untuk badge satuan, kategori, dan status kurasi.
 */
const UNIT_TYPE_LABELS: Record<string, string> = {
  word: "Kata",
  phrase: "Frasa",
  sentence: "Kalimat",
};

const CATEGORY_LABELS: Record<string, string> = {
  sapaan: "Sapaan",
  keluarga: "Keluarga",
  alam: "Alam",
  tubuh: "Tubuh",
  makanan: "Makanan",
  aktivitas: "Aktivitas",
  emosi_sifat: "Emosi & Sifat",
  waktu_angka: "Waktu & Angka",
  rumah_benda: "Rumah & Benda",
  budaya_sosial: "Budaya & Sosial",
  umum: "Umum",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

export function formatUnitType(unitType: string): string {
  return UNIT_TYPE_LABELS[unitType] ?? unitType;
}

export function formatCategory(category: string): string {
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
  return category
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function formatStatus(status: string): string {
  return STATUS_LABELS[status] ?? status;
}
