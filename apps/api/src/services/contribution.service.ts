import { normalizeText, type TranslationEntry } from "@dayak/shared";
import { query, toPgVector } from "../config/db.js";
import { invalidatePublicStatsCache } from "../config/redis.js";
import { env } from "../config/env.js";
import { generateEmbedding } from "./gemini.service.js";

/**
 * Menyimpan kontribusi relawan baru dengan status wajib `pending`.
 * Jika berasal dari Bank Soal (`promptId` ada), sekaligus mencatat `answered` di `prompt_assignments`
 * agar soal tidak muncul ulang ke kontributor yang sama untuk bahasa yang sama.
 */
function inferUnitType(text: string): "word" | "phrase" | "sentence" {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 1) return "word";
  if (words <= 4) return "phrase";
  return "sentence";
}

export async function submitContribution(input: {
  promptId?: string | null;
  userId?: string | null;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  targetText: string;
  unitType?: "word" | "phrase" | "sentence";
  dialect?: string | null;
  register: "formal" | "neutral" | "casual" | "cultural";
  contributorKey: string;
  contributorName?: string | null;
  contributorNote?: string | null;
}): Promise<TranslationEntry> {
  const normalizedSource = normalizeText(input.sourceText);
  const unitType = input.unitType ?? inferUnitType(input.sourceText);

  const res = await query<TranslationEntry>(
    `INSERT INTO translation_entries (
       prompt_id, user_id, source_lang, target_lang, unit_type, dialect, register,
       source_text, normalized_source_text, target_text,
       contributor_note, contributor_key, contributor_name, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'pending')
     RETURNING *`,
    [
      input.promptId ?? null,
      input.userId ?? null,
      input.sourceLang,
      input.targetLang,
      unitType,
      input.dialect ?? null,
      input.register,
      input.sourceText.trim(),
      normalizedSource,
      input.targetText.trim(),
      input.contributorNote ?? null,
      input.contributorKey,
      input.contributorName ?? null,
    ]
  );

  if (input.promptId) {
    await query(
      `INSERT INTO prompt_assignments (prompt_id, contributor_key, lang_code, action)
       VALUES ($1, $2, $3, 'answered')
       ON CONFLICT (prompt_id, contributor_key, lang_code) DO NOTHING`,
      [input.promptId, input.contributorKey, input.sourceLang]
    );
  }

  await invalidatePublicStatsCache();
  return res.rows[0];
}

/**
 * Mengambil riwayat kontribusi terpaginasi.
 * - Jika `userId` diberikan (untuk `contributor` / `curator`): hanya milik user tersebut.
 * - Jika `userId` adalah `null` (untuk `sudo`): seluruh riwayat kontribusi dari semua pengguna.
 */
export async function listMyContributions(params: {
  userId: string | null;
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ data: TranslationEntry[]; total: number; hasMore: boolean }> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const [rowsRes, countRes] = await Promise.all([
    query<TranslationEntry>(
      `SELECT * FROM translation_entries
       WHERE ($1::text IS NULL OR user_id = $1)
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR source_text ILIKE '%' || $3 || '%' OR target_text ILIKE '%' || $3 || '%' OR contributor_name ILIKE '%' || $3 || '%')
       ORDER BY created_at DESC
       LIMIT $4 OFFSET $5`,
      [params.userId, params.status ?? null, params.search ?? null, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM translation_entries
       WHERE ($1::text IS NULL OR user_id = $1)
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR source_text ILIKE '%' || $3 || '%' OR target_text ILIKE '%' || $3 || '%' OR contributor_name ILIKE '%' || $3 || '%')`,
      [params.userId, params.status ?? null, params.search ?? null]
    ),
  ]);

  const total = Number(countRes.rows[0]?.count ?? 0);
  return { data: rowsRes.rows, total, hasMore: offset + rowsRes.rows.length < total };
}

/**
 * Mengambil antrean kurasi terpaginasi berdasarkan status, jenis satuan, urutan, & kata kunci pencarian.
 */
export async function listCurationQueue(params: {
  status?: string;
  unitType?: string;
  search?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}): Promise<{ data: TranslationEntry[]; total: number; hasMore: boolean }> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const orderBy =
    params.sort === "az"
      ? "te.normalized_source_text ASC, te.created_at DESC"
      : params.sort === "za"
        ? "te.normalized_source_text DESC, te.created_at DESC"
        : "te.created_at DESC";

  const [rowsRes, countRes] = await Promise.all([
    query<TranslationEntry>(
      `SELECT te.*, r."name" AS reviewer_name
       FROM translation_entries te
       LEFT JOIN "user" r ON r."id" = te.reviewed_by
       WHERE ($1::text IS NULL OR te.status = $1)
         AND ($2::text IS NULL OR te.unit_type = $2)
         AND ($3::text IS NULL OR te.source_text ILIKE '%' || $3 || '%' OR te.target_text ILIKE '%' || $3 || '%')
       ORDER BY ${orderBy}
       LIMIT $4 OFFSET $5`,
      [params.status ?? null, params.unitType ?? null, params.search ?? null, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM translation_entries
       WHERE ($1::text IS NULL OR status = $1)
         AND ($2::text IS NULL OR unit_type = $2)
         AND ($3::text IS NULL OR source_text ILIKE '%' || $3 || '%' OR target_text ILIKE '%' || $3 || '%')`,
      [params.status ?? null, params.unitType ?? null, params.search ?? null]
    ),
  ]);

  const total = Number(countRes.rows[0]?.count ?? 0);
  return { data: rowsRes.rows, total, hasMore: offset + rowsRes.rows.length < total };
}

/** Memperbarui isi entri terjemahan oleh kurator/sudo. */
export async function updateEntry(
  entryId: string,
  input: {
    sourceText?: string;
    targetText?: string;
    unitType?: "word" | "phrase" | "sentence";
    dialect?: string | null;
    contributorNote?: string | null;
  }
): Promise<TranslationEntry | null> {
  const normalized = input.sourceText ? normalizeText(input.sourceText) : null;
  const res = await query<TranslationEntry>(
    `UPDATE translation_entries
     SET
       source_text = COALESCE($2, source_text),
       normalized_source_text = COALESCE($3, normalized_source_text),
       target_text = COALESCE($4, target_text),
       unit_type = COALESCE($5, unit_type),
       dialect = COALESCE($6, dialect),
       contributor_note = COALESCE($7, contributor_note),
       updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      entryId,
      input.sourceText?.trim() ?? null,
      normalized,
      input.targetText?.trim() ?? null,
      input.unitType ?? null,
      input.dialect ?? null,
      input.contributorNote ?? null,
    ]
  );
  return res.rows[0] ?? null;
}

/** Menghapus entri terjemahan secara permanen. */
export async function deleteEntry(entryId: string): Promise<boolean> {
  const res = await query(`DELETE FROM translation_entries WHERE id = $1`, [entryId]);
  if ((res.rowCount ?? 0) > 0) await invalidatePublicStatsCache();
  return (res.rowCount ?? 0) > 0;
}

/**
 * Mengedit entri milik kontributor sendiri selama masih berstatus `pending`.
 */
export async function updateOwnPendingEntry(
  entryId: string,
  userId: string,
  input: { sourceText?: string; targetText?: string; dialect?: string | null; contributorNote?: string | null }
): Promise<TranslationEntry | null> {
  const normalized = input.sourceText ? normalizeText(input.sourceText) : null;
  const res = await query<TranslationEntry>(
    `UPDATE translation_entries
     SET
       source_text = COALESCE($3, source_text),
       normalized_source_text = COALESCE($4, normalized_source_text),
       target_text = COALESCE($5, target_text),
       dialect = COALESCE($6, dialect),
       contributor_note = COALESCE($7, contributor_note),
       updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND status = 'pending'
     RETURNING *`,
    [
      entryId,
      userId,
      input.sourceText?.trim() ?? null,
      normalized,
      input.targetText?.trim() ?? null,
      input.dialect ?? null,
      input.contributorNote ?? null,
    ]
  );
  return res.rows[0] ?? null;
}

/**
 * Menghapus entri milik kontributor sendiri selama masih berstatus `pending`.
 */
export async function deleteOwnPendingEntry(entryId: string, userId: string): Promise<boolean> {
  const res = await query(
    `DELETE FROM translation_entries WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
    [entryId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

/**
 * Mengambil seluruh korpus `verified` untuk keperluan export JSON / CSV oleh `sudo`.
 */
export async function exportVerifiedCorpus(): Promise<TranslationEntry[]> {
  const res = await query<TranslationEntry>(
    `SELECT te.*, r."name" AS reviewer_name
     FROM translation_entries te
     LEFT JOIN "user" r ON r."id" = te.reviewed_by
     WHERE te.status = 'verified'
     ORDER BY te.source_lang ASC, te.reviewed_at DESC`
  );
  return res.rows;
}

/**
 * Menetapkan hasil kurasi (`verified` atau `rejected`) oleh kurator internal.
 * Jika `verified`, otomatis membuat embedding `pgvector` (bila `GEMINI_API_KEY` tersedia)
 * agar entri langsung masuk ke indeks rujukan RAG.
 */
export async function curateEntry(params: {
  entryId: string;
  status: "verified" | "rejected";
  reviewerId: string;
  reviewNote?: string | null;
}): Promise<TranslationEntry | null> {
  const existing = await query<TranslationEntry>(
    `SELECT * FROM translation_entries WHERE id = $1`,
    [params.entryId]
  );
  const entry = existing.rows[0];
  if (!entry) return null;

  let vectorLiteral: string | null = null;
  let embeddingModel: string | null = null;
  let syncedPromptId: string | null = entry.prompt_id;

  if (params.status === "verified") {
    // Auto-sync ke Bank Soal (`prompt_items`) jika belum terhubung ke soal mana pun.
    // Prioritas diset 40 (di bawah 200 soal inti yang 75-100) agar soal fleksibel tetap muncul lebih dulu.
    if (!syncedPromptId && entry.target_text.trim()) {
      const normalizedTarget = normalizeText(entry.target_text);
      const existingPrompt = await query<{ id: string }>(
        `SELECT id FROM prompt_items WHERE normalized_text = $1`,
        [normalizedTarget]
      );

      if (existingPrompt.rows[0]) {
        syncedPromptId = existingPrompt.rows[0].id;
      } else {
        const createdPrompt = await query<{ id: string }>(
          `INSERT INTO prompt_items (
             source_text, normalized_text, unit_type, category,
             difficulty, priority, max_responses_per_lang, source_batch
           )
           VALUES ($1, $2, $3, 'umum', 'basic', 40, 5, 'curated_sync')
           ON CONFLICT (normalized_text) DO UPDATE SET updated_at = NOW()
           RETURNING id`,
          [entry.target_text.trim(), normalizedTarget, entry.unit_type || "word"]
        );
        syncedPromptId = createdPrompt.rows[0]?.id ?? null;
      }
    }

    const embedding = await generateEmbedding(`${entry.source_text} — ${entry.target_text}`);
    if (embedding) {
      vectorLiteral = toPgVector(embedding);
      embeddingModel = env.GEMINI_EMBEDDING_MODEL;
    }
  }

  const updated = await query<TranslationEntry>(
    `UPDATE translation_entries
     SET
       prompt_id = COALESCE($7, prompt_id),
       status = $2,
       reviewed_by = $3,
       review_note = $4,
       reviewed_at = NOW(),
       embedding = COALESCE($5::vector, embedding),
       embedding_model = COALESCE($6, embedding_model),
       embedded_at = CASE WHEN $5 IS NOT NULL THEN NOW() ELSE embedded_at END,
       updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      params.entryId,
      params.status,
      params.reviewerId,
      params.reviewNote ?? null,
      vectorLiteral,
      embeddingModel,
      syncedPromptId,
    ]
  );

  await invalidatePublicStatsCache();
  return updated.rows[0] ?? null;
}
