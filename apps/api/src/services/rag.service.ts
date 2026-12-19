import { normalizeText, type TranslateResponse } from "@dayak/shared";
import { query, toPgVector } from "../config/db.js";
import { generateEmbedding, generateGroundedTranslation } from "./gemini.service.js";
import { getAiSettings } from "./settings.service.js";

/**
 * Menjalankan pipeline penerjemahan 2 arah (Daerah <-> Bahasa Indonesia) berbasis RAG berjenjang:
 * 1. Exact Match pada entri `verified`.
 * 2. Vector Similarity Search (`pgvector`) pada entri `verified`.
 * 3. LLM Generation (Gemini) dengan grounding ketat pada hasil pencarian.
 */
export async function translateWithRag(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
}): Promise<TranslateResponse> {
  const normalized = normalizeText(params.text);
  const isReverse = params.sourceLang === "id" && params.targetLang !== "id";
  const regionalLang = isReverse ? params.targetLang : params.sourceLang;

  // Tahap 1: Exact Match dua arah hanya pada data `verified`
  const exactRes = await query<{
    id: string;
    source_text: string;
    target_text: string;
    dialect: string | null;
  }>(
    isReverse
      ? `SELECT id, source_text, target_text, dialect
         FROM translation_entries
         WHERE status = 'verified'
           AND source_lang = $1
           AND target_lang = 'id'
           AND LOWER(TRIM(target_text)) = $2
         ORDER BY reviewed_at DESC NULLS LAST
         LIMIT 5`
      : `SELECT id, source_text, target_text, dialect
         FROM translation_entries
         WHERE status = 'verified'
           AND source_lang = $1
           AND target_lang = 'id'
           AND normalized_source_text = $2
         ORDER BY reviewed_at DESC NULLS LAST
         LIMIT 5`,
    [regionalLang, normalized]
  );

  if (exactRes.rows.length > 0) {
    const top = exactRes.rows[0];
    return {
      translation: isReverse ? top.source_text : top.target_text,
      matchType: "exact",
      confidence: 1.0,
      references: exactRes.rows.map((r) => ({
        id: r.id,
        sourceText: isReverse ? r.target_text : r.source_text,
        targetText: isReverse ? r.source_text : r.target_text,
        dialect: r.dialect,
        similarity: 1.0,
      })),
    };
  }

  // Tahap 1.5: Pencarian kemiripan ejaan (`pg_trgm`) untuk saran "Maksud Anda..." (tanpa menyimpan typo di DB)
  const typoRes = await query<{
    matched_text: string;
    translated_text: string;
    sim: number;
  }>(
    isReverse
      ? `SELECT
           target_text AS matched_text,
           source_text AS translated_text,
           similarity(LOWER(TRIM(target_text)), $2) AS sim
         FROM translation_entries
         WHERE status = 'verified'
           AND source_lang = $1
           AND target_lang = 'id'
           AND similarity(LOWER(TRIM(target_text)), $2) >= 0.35
         ORDER BY sim DESC
         LIMIT 3`
      : `SELECT
           source_text AS matched_text,
           target_text AS translated_text,
           similarity(normalized_source_text, $2) AS sim
         FROM translation_entries
         WHERE status = 'verified'
           AND source_lang = $1
           AND target_lang = 'id'
           AND similarity(normalized_source_text, $2) >= 0.35
         ORDER BY sim DESC
         LIMIT 3`,
    [regionalLang, normalized]
  );

  const typoSuggestions = typoRes.rows.map((r) => ({
    text: r.matched_text,
    translation: r.translated_text,
    similarity: Number(r.sim),
  }));

  // Tahap 2: Hybrid Retrieval (pgvector Similarity + pg_trgm Lexical/Frasa Fallback)
  // Menggabungkan hasil vektor dan kemiripan teks agar kalimat dengan nama orang (misal "Nama saya brayen")
  // atau entri yang belum sempat di-embed tetap bisa memanfaatkan rujukan kamus terverifikasi.
  const settings = await getAiSettings();
  const queryEmbedding = await generateEmbedding(params.text);

  type RefRow = {
    id: string;
    source_text: string;
    target_text: string;
    dialect: string | null;
    contributor_note: string | null;
    similarity: number;
  };

  const mergedMap = new Map<string, RefRow>();

  if (queryEmbedding) {
    const vectorLiteral = toPgVector(queryEmbedding);
    const ragRes = await query<RefRow>(
      `SELECT
         id,
         source_text,
         target_text,
         dialect,
         contributor_note,
         (1 - (embedding <=> $1::vector)) AS similarity
       FROM translation_entries
       WHERE status = 'verified'
         AND source_lang = $2
         AND target_lang = 'id'
         AND embedding IS NOT NULL
         AND (1 - (embedding <=> $1::vector)) >= $3
       ORDER BY embedding <=> $1::vector ASC
       LIMIT $4`,
      [vectorLiteral, regionalLang, settings.ragSimilarityThreshold, settings.ragTopK]
    );
    for (const row of ragRes.rows) {
      mergedMap.set(row.id, { ...row, similarity: Number(row.similarity) });
    }
  }

  // Lengkapi dengan pencocokan trigram (`pg_trgm`) pada entri `verified`
  if (mergedMap.size < settings.ragTopK) {
    const trgmRes = await query<RefRow>(
      isReverse
        ? `SELECT
             id,
             source_text,
             target_text,
             dialect,
             contributor_note,
             similarity(LOWER(target_text), $2) AS similarity
           FROM translation_entries
           WHERE status = 'verified'
             AND source_lang = $1
             AND target_lang = 'id'
             AND similarity(LOWER(target_text), $2) >= 0.35
           ORDER BY similarity DESC
           LIMIT $3`
        : `SELECT
             id,
             source_text,
             target_text,
             dialect,
             contributor_note,
             similarity(normalized_source_text, $2) AS similarity
           FROM translation_entries
           WHERE status = 'verified'
             AND source_lang = $1
             AND target_lang = 'id'
             AND similarity(normalized_source_text, $2) >= 0.35
           ORDER BY similarity DESC
           LIMIT $3`,
      [regionalLang, normalized, settings.ragTopK]
    );
    for (const row of trgmRes.rows) {
      if (!mergedMap.has(row.id)) {
        mergedMap.set(row.id, { ...row, similarity: Number(row.similarity) });
      }
    }
  }

  const combinedRows = Array.from(mergedMap.values())
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, settings.ragTopK);

  if (combinedRows.length === 0) {
    return {
      translation: "",
      matchType: "no_verified_context",
      confidence: 0,
      references: [],
      typoSuggestions,
      note: "Belum ada catatan yang cukup dekat di kamus untuk menerjemahkan teks ini.",
    };
  }

  const langNamesRes = await query<{ code: string; name: string }>(
    `SELECT code, name FROM languages WHERE code IN ($1, $2)`,
    [params.sourceLang, params.targetLang]
  );
  const langMap = new Map(langNamesRes.rows.map((r) => [r.code, r.name]));

  const references = combinedRows.map((r) => ({
    id: r.id,
    sourceText: isReverse ? r.target_text : r.source_text,
    targetText: isReverse ? r.source_text : r.target_text,
    dialect: r.dialect,
    note: r.contributor_note,
    similarity: Number(r.similarity),
  }));

  // Tahap 3: LLM Generation ter-grounding
  const translation = await generateGroundedTranslation({
    text: params.text,
    sourceLangName: langMap.get(params.sourceLang) ?? params.sourceLang,
    targetLangName: langMap.get(params.targetLang) ?? params.targetLang,
    references,
  });

  return {
    translation,
    matchType: "rag_llm",
    confidence: references[0]?.similarity ?? 0,
    references,
    typoSuggestions,
  };
}
