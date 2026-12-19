import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeText } from "@dayak/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = "https://kamus-tunjung.com";
const CONCURRENCY = 5;
const BATCH_DELAY_MS = 120;

interface RawEntry {
  kata_tunjung: string | null;
  kata_indonesia: string | null;
  kata_inggris?: string | null;
  turunan_kata?: string | null;
  jenis_kata?: string | null;
  kalimat_tunjung?: string | null;
  kalimat_indo?: string | null;
}

export interface CleanedKamusSeedItem {
  source_text: string;
  target_text: string;
  contributor_note: string | null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanText(val: string | null | undefined): string {
  if (!val) return "";
  return val
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJson<T>(url: string, retries = 2): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "SencarangPreservationBot/0.1 (non-commercial)" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch {
      if (attempt < retries) await sleep(400 * (attempt + 1));
    }
  }
  return null;
}

/**
 * Mengambil seluruh daftar kata dari `kamus-tunjung.com`, membersihkan teks,
 * menghapus duplikasi, lalu menyimpannya ke `apps/api/seed-data/kamus-tunjung.seed.json`.
 */
async function main() {
  console.log("[SCRAPE] Mengambil daftar huruf dari kamus-tunjung.com...");
  const alphaRes = await fetchJson<{ success: boolean; data: string[] }>(
    `${BASE_URL}/library.php?action=get_alphabets&direction=dayak-id`
  );
  const alphabets = alphaRes?.data ?? [];
  console.log(`[SCRAPE] Ditemukan ${alphabets.length} huruf: ${alphabets.join(", ")}`);

  // 1. Kumpulkan seluruh headword dari tiap huruf & halaman
  const wordSet = new Set<string>();
  for (const letter of alphabets) {
    const firstPage = await fetchJson<{
      success: boolean;
      data: { words: string[]; totalPages: number };
    }>(`${BASE_URL}/library.php?action=get_words&direction=dayak-id&letter=${encodeURIComponent(letter)}&page=1`);

    if (!firstPage?.data) continue;
    firstPage.data.words.forEach((w) => wordSet.add(w));
    const totalPages = firstPage.data.totalPages || 1;

    for (let page = 2; page <= totalPages; page++) {
      const pageRes = await fetchJson<{ success: boolean; data: { words: string[] } }>(
        `${BASE_URL}/library.php?action=get_words&direction=dayak-id&letter=${encodeURIComponent(letter)}&page=${page}`
      );
      pageRes?.data?.words?.forEach((w) => wordSet.add(w));
      await sleep(80);
    }
  }

  const allWords = Array.from(wordSet);
  console.log(`[SCRAPE] Total kata unik untuk diambil detailnya: ${allWords.length}`);

  // 2. Ambil detail entri per kata secara sopan (batched concurrency)
  const dedupMap = new Map<string, CleanedKamusSeedItem>();
  let processed = 0;

  for (let i = 0; i < allWords.length; i += CONCURRENCY) {
    const batch = allWords.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map((word) =>
        fetchJson<{ success: boolean; data: RawEntry[] }>(
          `${BASE_URL}/search.php?keyword=${encodeURIComponent(word)}&direction=dayak-id`
        )
      )
    );

    for (const res of results) {
      if (!res?.data) continue;
      for (const entry of res.data) {
        const sourceText = cleanText(entry.kata_tunjung);
        const targetText = cleanText(entry.kata_indonesia);
        if (!sourceText || !targetText) continue;

        const key = `${normalizeText(sourceText)}||${normalizeText(targetText)}`;
        if (dedupMap.has(key)) continue;

        const noteParts: string[] = [];
        const jenis = cleanText(entry.jenis_kata);
        if (jenis) noteParts.push(`Kelas kata: ${jenis}`);

        const kalTunjung = cleanText(entry.kalimat_tunjung);
        const kalIndo = cleanText(entry.kalimat_indo);
        if (kalTunjung && kalIndo) {
          noteParts.push(`Contoh: "${kalTunjung}" = "${kalIndo}"`);
        }
        noteParts.push("Sumber: kamus-tunjung.com (BRIN & Kubar)");

        dedupMap.set(key, {
          source_text: sourceText,
          target_text: targetText,
          contributor_note: noteParts.join(" | "),
        });
      }
    }

    processed += batch.length;
    if (processed % 200 === 0 || processed === allWords.length) {
      console.log(`[SCRAPE] Progres: ${processed}/${allWords.length} kata (${dedupMap.size} entri bersih)`);
    }
    await sleep(BATCH_DELAY_MS);
  }

  const cleanedList = Array.from(dedupMap.values()).sort((a, b) =>
    a.source_text.localeCompare(b.source_text, "id")
  );

  const outPath = path.resolve(__dirname, "../seed-data/kamus-tunjung.seed.json");
  await fs.writeFile(outPath, JSON.stringify(cleanedList, null, 2), "utf-8");
  console.log(`[SCRAPE] Selesai! ${cleanedList.length} entri bersih disimpan ke ${outPath}`);
}

main().catch((err) => {
  console.error("[SCRAPE] Gagal:", err);
  process.exit(1);
});
