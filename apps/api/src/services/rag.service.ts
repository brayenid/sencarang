import { normalizeText, type TranslateResponse } from "@dayak/shared";
import { query, toPgVector } from "../config/db.js";
import {
  generateEmbedding,
  generateGroundedTranslation,
  normalizeIndonesianForLookup,
} from "./gemini.service.js";
import { getAiSettings } from "./settings.service.js";

/**
 * Menjalankan pipeline penerjemahan 2 arah (Daerah <-> Bahasa Indonesia) berbasis RAG berjenjang:
 * 1. Exact Match pada entri `verified`.
 * 2. Vector Similarity Search (`pgvector`) pada entri `verified`.
 * 3. LLM Generation (Gemini) dengan grounding ketat pada hasil pencarian.
 */
async function translateSingleLine(params: {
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
    contributor_note: string | null;
  }>(
    isReverse
      ? `SELECT id, source_text, target_text, dialect, contributor_note
         FROM translation_entries
         WHERE status = 'verified'
           AND source_lang = $1
           AND target_lang = 'id'
           AND LOWER(TRIM(target_text)) = $2
         ORDER BY reviewed_at DESC NULLS LAST
         LIMIT 5`
      : `SELECT id, source_text, target_text, dialect, contributor_note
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
        note: r.contributor_note,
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

  // Tahap 2: Hybrid Retrieval (AI Query Normalization + pgvector + pg_trgm + Token Lookup)
  // Untuk arah ID -> Daerah, bakukan dulu bahasa gaul/typo lewat AI (misal "cowo" -> "laki-laki")
  // agar kata baku di kamus ikut ditemukan sebagai rujukan.
  const settings = await getAiSettings();
  let lookupText = params.text;
  let lookupNormalized = normalized;

  if (isReverse) {
    try {
      const standardized = await normalizeIndonesianForLookup(params.text);
      if (standardized) {
        lookupText = standardized;
        lookupNormalized = normalizeText(standardized);
      }
    } catch {
      // fallback ke teks asli jika pembakuan gagal
    }
  }

  const queryEmbedding = await generateEmbedding(lookupText);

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

  // Lengkapi dengan pencocokan per-kata (Token / Lexical Lookup + kata hasil pembakuan AI)
  const combinedSourceForTokens =
    lookupNormalized !== normalized ? `${normalized} ${lookupNormalized}` : normalized;
  const rawTokens = combinedSourceForTokens
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9'-]/g, ""))
    .filter((w) => w.length >= 2);

  const tokenSet = new Set<string>(rawTokens);
  if (isReverse) {
    const SPACED_VARIANTS: Record<string, string> = {
      dimana: "di mana",
      kemana: "ke mana",
      darimana: "dari mana",
      disini: "di sini",
      disana: "di sana",
    };
    for (const w of rawTokens) {
      if (SPACED_VARIANTS[w]) tokenSet.add(SPACED_VARIANTS[w]);
      // Stemming akhiran ringan Bahasa Indonesia (-nya, -ku, -mu, -lah, -kah, -pun)
      const stripped = w.replace(/(nya|ku|mu|lah|kah|pun)$/i, "");
      if (stripped.length >= 3 && stripped !== w) {
        tokenSet.add(stripped);
      }
    }
  }

  const tokens = Array.from(tokenSet).slice(0, 20);

  if (tokens.length > 1) {
    const tokenRes = await query<RefRow>(
      isReverse
        ? `WITH ranked AS (
             SELECT
               e.id,
               e.source_text,
               e.target_text,
               e.dialect,
               e.contributor_note,
               CASE
                 WHEN LOWER(TRIM(e.target_text)) = t.token THEN 1
                 WHEN EXISTS (
                   SELECT 1
                   FROM regexp_split_to_table(LOWER(e.target_text), '\\s*[;,]\\s*') AS part
                   WHERE TRIM(part) = t.token
                 ) THEN 2
                 ELSE 3
               END AS match_rank,
               CASE
                 WHEN LOWER(TRIM(e.target_text)) = t.token THEN 0.95
                 WHEN EXISTS (
                   SELECT 1
                   FROM regexp_split_to_table(LOWER(e.target_text), '\\s*[;,]\\s*') AS part
                   WHERE TRIM(part) = t.token
                 ) THEN 0.88
                 ELSE 0.72
               END::float AS similarity,
               ROW_NUMBER() OVER (
                 PARTITION BY t.token
                 ORDER BY
                   CASE
                     WHEN LOWER(TRIM(e.target_text)) = t.token THEN 1
                     WHEN EXISTS (
                       SELECT 1
                       FROM regexp_split_to_table(LOWER(e.target_text), '\\s*[;,]\\s*') AS part
                       WHERE TRIM(part) = t.token
                     ) THEN 2
                     ELSE 3
                   END ASC,
                   LENGTH(e.target_text) ASC
               ) AS rn
             FROM unnest($2::text[]) AS t(token)
             JOIN translation_entries e
               ON e.status = 'verified'
              AND e.source_lang = $1
              AND e.target_lang = 'id'
              AND (
                LOWER(TRIM(e.target_text)) = t.token
                OR LOWER(e.target_text) ~ ('\\m' || t.token || '\\M')
              )
           )
           SELECT id, source_text, target_text, dialect, contributor_note, similarity
           FROM ranked
           WHERE rn <= 2
           ORDER BY match_rank ASC, similarity DESC
           LIMIT 20`
        : `SELECT DISTINCT ON (e.normalized_source_text)
             e.id,
             e.source_text,
             e.target_text,
             e.dialect,
             e.contributor_note,
             0.90::float AS similarity
           FROM translation_entries e
           WHERE e.status = 'verified'
             AND e.source_lang = $1
             AND e.target_lang = 'id'
             AND e.normalized_source_text = ANY($2::text[])
           ORDER BY e.normalized_source_text, e.created_at DESC
           LIMIT 16`,
      [regionalLang, tokens]
    );

    for (const row of tokenRes.rows) {
      if (!mergedMap.has(row.id)) {
        mergedMap.set(row.id, { ...row, similarity: Number(row.similarity) });
      }
    }
  }

  // Contoh POLA KALIMAT: ambil beberapa kalimat/frasa terverifikasi yang paling mirip strukturnya
  // agar AI menirukan susunan kalimat (bukan hanya kosakata) dari koreksi & kontribusi sebelumnya.
  if (rawTokens.length >= 3) {
    const patternRes = await query<RefRow>(
      isReverse
        ? `SELECT id, source_text, target_text, dialect, contributor_note,
                  similarity(LOWER(target_text), $2)::float AS similarity
           FROM translation_entries
           WHERE status = 'verified'
             AND source_lang = $1
             AND target_lang = 'id'
             AND unit_type IN ('sentence', 'phrase')
             AND similarity(LOWER(target_text), $2) >= 0.2
           ORDER BY similarity DESC
           LIMIT 3`
        : `SELECT id, source_text, target_text, dialect, contributor_note,
                  similarity(normalized_source_text, $2)::float AS similarity
           FROM translation_entries
           WHERE status = 'verified'
             AND source_lang = $1
             AND target_lang = 'id'
             AND unit_type IN ('sentence', 'phrase')
             AND similarity(normalized_source_text, $2) >= 0.2
           ORDER BY similarity DESC
           LIMIT 3`,
      [regionalLang, normalized]
    );
    for (const row of patternRes.rows) {
      if (!mergedMap.has(row.id)) {
        mergedMap.set(row.id, { ...row, similarity: Number(row.similarity) });
      }
    }
  }

  const maxRefs = Math.max(settings.ragTopK, tokens.length * 2 + 3) + 3;
  const combinedRows = Array.from(mergedMap.values())
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, maxRefs);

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

  const [langNamesRes, lessonsRes] = await Promise.all([
    query<{ code: string; name: string; grammar_notes: string | null }>(
      `SELECT code, name, grammar_notes FROM languages WHERE code IN ($1, $2)`,
      [params.sourceLang, params.targetLang]
    ),
    query<{ topic: string; title: string; content: string; examples: string | null }>(
      `SELECT topic, title, content, examples
       FROM language_lessons
       WHERE lang_code = $1 AND is_active = TRUE
       ORDER BY sort_order ASC, created_at ASC
       LIMIT 8`,
      [regionalLang]
    ),
  ]);
  const langMap = new Map(langNamesRes.rows.map((r) => [r.code, r.name]));
  const regionalGrammarNotes =
    langNamesRes.rows.find((r) => r.code === regionalLang)?.grammar_notes ?? null;

  const references = combinedRows.map((r) => ({
    id: r.id,
    sourceText: isReverse ? r.target_text : r.source_text,
    targetText: isReverse ? r.source_text : r.target_text,
    dialect: r.dialect,
    note: r.contributor_note,
    similarity: Number(r.similarity),
  }));

  // Tahap 3: LLM Generation ter-grounding (beserta panduan tata bahasa & materi Ruang Sekolah)
  const translation = await generateGroundedTranslation({
    text: params.text,
    sourceLangName: langMap.get(params.sourceLang) ?? params.sourceLang,
    targetLangName: langMap.get(params.targetLang) ?? params.targetLang,
    grammarNotes: regionalGrammarNotes,
    lessons: lessonsRes.rows,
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


/**
 * Pintu masuk penerjemahan: jika input berisi beberapa baris, setiap baris diterjemahkan
 * terpisah (Exact Match per kalimat tetap bekerja untuk koreksi yang sudah `verified`),
 * lalu hasilnya digabung kembali baris per baris.
 */
export async function translateWithRag(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
}): Promise<TranslateResponse> {
  const lines = params.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return translateSingleLine({ ...params, text: lines[0] ?? params.text });
  }

  const limited = lines.slice(0, 12);
  const results: TranslateResponse[] = [];
  const CHUNK = 4;
  for (let i = 0; i < limited.length; i += CHUNK) {
    const chunk = limited.slice(i, i + CHUNK);
    const part = await Promise.all(
      chunk.map((line) => translateSingleLine({ ...params, text: line }))
    );
    results.push(...part);
  }

  const translation = results.map((r) => r.translation || "[belum tersedia]").join("\n");

  const allExact = results.every((r) => r.matchType === "exact");
  const noneUseful = results.every((r) => r.matchType === "no_verified_context");
  const matchType = allExact ? "exact" : noneUseful ? "no_verified_context" : "rag_llm";

  const seen = new Set<string>();
  const references = results
    .flatMap((r) => r.references)
    .filter((ref) => {
      if (seen.has(ref.id)) return false;
      seen.add(ref.id);
      return true;
    })
    .slice(0, 30);

  const avgConfidence = results.reduce((sum, r) => sum + (r.confidence ?? 0), 0) / results.length;

  return {
    translation,
    matchType,
    confidence: avgConfidence,
    references,
    typoSuggestions: results[0]?.typoSuggestions,
    note:
      lines.length > limited.length
        ? `Hanya ${limited.length} baris pertama yang diterjemahkan (maksimal 12 baris per permintaan).`
        : undefined,
  };
}
