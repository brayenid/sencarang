import type { LanguageItem } from "@dayak/shared";
import { query } from "../config/db.js";

/**
 * Mengambil daftar bahasa dari tabel `languages` (single source of truth).
 *
 * @param onlyActive - Jika true, hanya mengembalikan bahasa yang aktif untuk kontribusi publik
 */
export async function listLanguages(onlyActive = false): Promise<LanguageItem[]> {
  const sql = onlyActive
    ? `SELECT * FROM languages WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC`
    : `SELECT * FROM languages ORDER BY sort_order ASC, name ASC`;
  const res = await query<LanguageItem>(sql);
  return res.rows;
}

/**
 * Menambahkan bahasa daerah baru ke master `languages`.
 */
export async function createLanguage(input: {
  code: string;
  name: string;
  direction: string;
  targetLangDefault: string;
  isActive: boolean;
  isDefaultContribute: boolean;
  sortOrder: number;
  description?: string | null;
  grammarNotes?: string | null;
}): Promise<LanguageItem> {
  const res = await query<LanguageItem>(
    `INSERT INTO languages (
       code, name, direction, target_lang_default,
       is_active, is_default_contribute, sort_order, description, grammar_notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      input.code,
      input.name,
      input.direction,
      input.targetLangDefault,
      input.isActive,
      input.isDefaultContribute,
      input.sortOrder,
      input.description ?? null,
      input.grammarNotes ?? null,
    ]
  );
  return res.rows[0];
}

/**
 * Memperbarui nama tampilan atau konfigurasi bahasa berdasarkan `code` yang stabil.
 * Tidak mengubah `code` agar seluruh relasi data lama tetap utuh.
 */
export async function updateLanguage(
  code: string,
  input: {
    name?: string;
    direction?: string;
    targetLangDefault?: string;
    isActive?: boolean;
    isDefaultContribute?: boolean;
    sortOrder?: number;
    description?: string | null;
    grammarNotes?: string | null;
  }
): Promise<LanguageItem | null> {
  const res = await query<LanguageItem>(
    `UPDATE languages
     SET
       name = COALESCE($2, name),
       direction = COALESCE($3, direction),
       target_lang_default = COALESCE($4, target_lang_default),
       is_active = COALESCE($5, is_active),
       is_default_contribute = COALESCE($6, is_default_contribute),
       sort_order = COALESCE($7, sort_order),
       description = COALESCE($8, description),
       grammar_notes = CASE WHEN $9::boolean THEN $10 ELSE grammar_notes END,
       updated_at = NOW()
     WHERE code = $1
     RETURNING *`,
    [
      code,
      input.name ?? null,
      input.direction ?? null,
      input.targetLangDefault ?? null,
      input.isActive ?? null,
      input.isDefaultContribute ?? null,
      input.sortOrder ?? null,
      input.description ?? null,
      input.grammarNotes !== undefined,
      input.grammarNotes ?? null,
    ]
  );
  return res.rows[0] ?? null;
}
