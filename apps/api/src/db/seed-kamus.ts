import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";
import { invalidatePublicStatsCache } from "../config/redis.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BATCH_SIZE = 200;

interface SeedKamusRow {
  source_text: string;
  target_text: string;
  contributor_note?: string | null;
}

function inferUnitType(text: string): "word" | "phrase" | "sentence" {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 1) return "word";
  if (words <= 4) return "phrase";
  return "sentence";
}

/**
 * Skrip seed idempotent (batched) untuk memasukkan data bersih `seed-data/kamus-tunjung.seed.json`
 * ke `translation_entries` dengan status awal **`pending`** agar dapat dikurasi di `/dashboard/curation`.
 */
async function runSeedKamus() {
  const filePath = path.resolve(__dirname, "../../seed-data/kamus-tunjung.seed.json");
  const raw = await fs.readFile(filePath, "utf-8");
  const items = JSON.parse(raw) as SeedKamusRow[];

  console.log(`[SEED-KAMUS] Memproses ${items.length} entri ke antrean kurasi (pending)...`);

  const existingRes = await pool.query<{ normalized_source_text: string; norm_target: string }>(
    `SELECT normalized_source_text, LOWER(TRIM(target_text)) AS norm_target
     FROM translation_entries
     WHERE source_lang = 'tunjung' AND target_lang = 'id'`
  );
  const existingSet = new Set(
    existingRes.rows.map((r) => `${r.normalized_source_text}||${r.norm_target}`)
  );

  const toInsert: Array<{
    source: string;
    normSource: string;
    target: string;
    unitType: "word" | "phrase" | "sentence";
    note: string | null;
  }> = [];

  for (const item of items) {
    const normSource = normalizeText(item.source_text);
    const normTarget = normalizeText(item.target_text);
    const key = `${normSource}||${normTarget}`;
    if (existingSet.has(key)) continue;

    existingSet.add(key);
    toInsert.push({
      source: item.source_text.trim(),
      normSource,
      target: item.target_text.trim(),
      unitType: inferUnitType(item.source_text),
      note: item.contributor_note ?? null,
    });
  }

  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    const batch = toInsert.slice(i, i + BATCH_SIZE);
    const values: unknown[] = [];
    const placeholders = batch
      .map((row, idx) => {
        const base = idx * 5;
        values.push(row.source, row.normSource, row.target, row.unitType, row.note);
        return `(NULL, NULL, 'tunjung', 'id', $${base + 4}, NULL, 'neutral', $${base + 1}, $${base + 2}, $${base + 3}, $${base + 5}, 'seed_kamus_tunjung', 'Kamus Tunjung (BRIN & Kubar)', 'pending')`;
      })
      .join(", ");

    await pool.query(
      `INSERT INTO translation_entries (
         prompt_id, user_id, source_lang, target_lang, unit_type, dialect, register,
         source_text, normalized_source_text, target_text,
         contributor_note, contributor_key, contributor_name, status
       )
       VALUES ${placeholders}`,
      values
    );
  }

  await invalidatePublicStatsCache();
  console.log(
    `[SEED-KAMUS] Selesai! ${toInsert.length} entri baru masuk antrean pending, ${items.length - toInsert.length} dilewati (sudah ada).`
  );
}

runSeedKamus()
  .catch((err) => {
    console.error("[SEED-KAMUS] Gagal:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
    process.exit(process.exitCode ?? 0);
  });
