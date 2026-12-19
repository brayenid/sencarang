import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";
import { invalidatePublicStatsCache } from "../config/redis.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface SeedKamusRow {
  source_text: string;
  target_text: string;
  contributor_note?: string | null;
}

/**
 * Skrip seed idempotent untuk memasukkan data bersih `seed-data/kamus-tunjung.seed.json`
 * ke `translation_entries` dengan status awal **`pending`** agar dapat dikurasi manual 1 per 1
 * di `/dashboard/curation`.
 */
async function runSeedKamus() {
  const filePath = path.resolve(__dirname, "../../seed-data/kamus-tunjung.seed.json");
  const raw = await fs.readFile(filePath, "utf-8");
  const items = JSON.parse(raw) as SeedKamusRow[];

  console.log(`[SEED-KAMUS] Memproses ${items.length} entri ke antrean kurasi (pending)...`);

  // Muat pasangan yang sudah ada di DB agar pengecekan idempotent cepat
  const existingRes = await pool.query<{ normalized_source_text: string; norm_target: string }>(
    `SELECT normalized_source_text, LOWER(TRIM(target_text)) AS norm_target
     FROM translation_entries
     WHERE source_lang = 'tunjung' AND target_lang = 'id'`
  );
  const existingSet = new Set(
    existingRes.rows.map((r) => `${r.normalized_source_text}||${r.norm_target}`)
  );

  let inserted = 0;
  let skipped = 0;

  for (const item of items) {
    const normSource = normalizeText(item.source_text);
    const normTarget = normalizeText(item.target_text);
    const key = `${normSource}||${normTarget}`;

    if (existingSet.has(key)) {
      skipped++;
      continue;
    }

    await pool.query(
      `INSERT INTO translation_entries (
         prompt_id, user_id, source_lang, target_lang, dialect, register,
         source_text, normalized_source_text, target_text,
         contributor_note, contributor_key, contributor_name, status
       )
       VALUES (NULL, NULL, 'tunjung', 'id', NULL, 'neutral', $1, $2, $3, $4, 'seed_kamus_tunjung', 'Kamus Tunjung (BRIN & Kubar)', 'pending')`,
      [item.source_text.trim(), normSource, item.target_text.trim(), item.contributor_note ?? null]
    );

    existingSet.add(key);
    inserted++;
  }

  await invalidatePublicStatsCache();
  console.log(
    `[SEED-KAMUS] Selesai! ${inserted} entri baru masuk antrean pending, ${skipped} dilewati (sudah ada).`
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
