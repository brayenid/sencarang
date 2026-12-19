import type { PromptItem } from "@dayak/shared";
import { query } from "../config/db.js";

/**
 * Mengambil soal berikutnya untuk kontributor dengan mekanisme **anti-jenuh & anti-pengulangan**:
 * 1. Mengecualikan soal yang sudah dijawab atau di-skip oleh `contributorKey` pada `langCode`.
 * 2. Mengecualikan soal yang sudah mencapai kuota `max_responses_per_lang` untuk `langCode`.
 * 3. Mengurutkan berdasarkan prioritas tertinggi + sedikit pengacakan untuk rotasi kategori.
 *
 * @param params - `langCode`, `contributorKey`, dan opsional filter `category`
 */
export async function getNextPrompt(params: {
  langCode: string;
  contributorKey: string;
  category?: string;
}): Promise<PromptItem | null> {
  const res = await query<PromptItem>(
    `SELECT p.*
     FROM prompt_items p
     WHERE p.is_active = TRUE
       AND ($3::text IS NULL OR p.category = $3)
       AND NOT EXISTS (
         SELECT 1 FROM prompt_assignments pa
         WHERE pa.prompt_id = p.id
           AND pa.contributor_key = $2
           AND pa.lang_code = $1
       )
       AND (
         SELECT COUNT(*) FROM translation_entries te
         WHERE te.prompt_id = p.id
           AND te.source_lang = $1
           AND te.status IN ('pending', 'verified')
       ) < p.max_responses_per_lang
     ORDER BY p.priority DESC, RANDOM()
     LIMIT 1`,
    [params.langCode, params.contributorKey, params.category ?? null]
  );

  return res.rows[0] ?? null;
}

/**
 * Mencatat aksi `skipped` pada `prompt_assignments` agar soal tidak diulang ke kontributor yang sama.
 */
export async function skipPrompt(params: {
  promptId: string;
  contributorKey: string;
  langCode: string;
  skipReason?: string | null;
}): Promise<void> {
  await query(
    `INSERT INTO prompt_assignments (prompt_id, contributor_key, lang_code, action, skip_reason)
     VALUES ($1, $2, $3, 'skipped', $4)
     ON CONFLICT (prompt_id, contributor_key, lang_code) DO NOTHING`,
    [params.promptId, params.contributorKey, params.langCode, params.skipReason ?? null]
  );
}
