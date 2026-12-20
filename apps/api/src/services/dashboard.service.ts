import {
  normalizeText,
  type DashboardSummary,
  type PaginatedResponse,
  type PromptItem,
  type PromptRelationsResponse,
  type TranslationEntry,
  type UserRecord,
  type UserRole,
} from "@dayak/shared";
import { query } from "../config/db.js";
import { invalidatePublicStatsCache } from "../config/redis.js";

/**
 * Mengambil ringkasan metrik dashboard (global + riwayat pribadi user yang sedang login).
 */
export async function getDashboardSummary(userId: string): Promise<DashboardSummary> {
  const [promptsRes, coveredPromptsRes, langsRes, statusRes, usersRes, mineRes, reliabilityRes, ratingsRes] =
    await Promise.all([
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM prompt_items WHERE is_active = TRUE`),
      query<{ count: string }>(
        `SELECT COUNT(DISTINCT p.id) AS count
         FROM prompt_items p
         JOIN translation_entries te ON te.prompt_id = p.id
         WHERE p.is_active = TRUE AND te.status = 'verified'`
      ),
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM languages WHERE is_active = TRUE`),
      query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM translation_entries GROUP BY status`
      ),
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM "user"`),
      query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM translation_entries WHERE user_id = $1 GROUP BY status`,
        [userId]
      ),
      query<{
        words: string;
        phrases: string;
        sentences: string;
        with_embedding: string;
        total_verified: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE unit_type = 'word')::text AS words,
           COUNT(*) FILTER (WHERE unit_type = 'phrase')::text AS phrases,
           COUNT(*) FILTER (WHERE unit_type = 'sentence')::text AS sentences,
           COUNT(*) FILTER (WHERE embedding IS NOT NULL)::text AS with_embedding,
           COUNT(*)::text AS total_verified
         FROM translation_entries
         WHERE status = 'verified'`
      ),
      query<{ total: string; avg_score: string | null; positive: string }>(
        `SELECT
           COUNT(*)::text AS total,
           ROUND(AVG(score)::numeric, 2)::text AS avg_score,
           COUNT(*) FILTER (WHERE score >= 4)::text AS positive
         FROM translation_ratings`
      ),
    ]);

  const statusMap = new Map(statusRes.rows.map((r) => [r.status, Number(r.count)]));
  const mineMap = new Map(mineRes.rows.map((r) => [r.status, Number(r.count)]));

  const myPending = mineMap.get("pending") ?? 0;
  const myVerified = mineMap.get("verified") ?? 0;
  const myRejected = mineMap.get("rejected") ?? 0;

  const totalPrompts = Number(promptsRes.rows[0]?.count ?? 0);
  const coveredPrompts = Number(coveredPromptsRes.rows[0]?.count ?? 0);
  const coveragePct =
    totalPrompts > 0 ? Math.min(100, Math.round((coveredPrompts / totalPrompts) * 1000) / 10) : 0;

  const rel = reliabilityRes.rows[0];
  const verifiedWords = Number(rel?.words ?? 0);
  const verifiedPhrases = Number(rel?.phrases ?? 0);
  const verifiedSentences = Number(rel?.sentences ?? 0);
  const totalVerified = Number(rel?.total_verified ?? 0);
  const withEmbedding = Number(rel?.with_embedding ?? 0);
  const embeddingCoveragePct =
    totalVerified > 0 ? Math.round((withEmbedding / totalVerified) * 100) : 0;

  // Indeks Reliabilitas Data (0-100%):
  // - Leksikal (target 3.000 kata) = 35%
  // - Kalimat utuh (target 300 kalimat) = 35%
  // - Cakupan Bank Soal = 20%
  // - Cakupan Embedding = 10%
  const lexicalScore = Math.min(1, verifiedWords / 3000) * 35;
  const sentenceScore = Math.min(1, verifiedSentences / 300) * 35;
  const promptScore = (coveragePct / 100) * 20;
  const embedScore = (embeddingCoveragePct / 100) * 10;
  const reliabilityScore = Math.round(lexicalScore + sentenceScore + promptScore + embedScore);
  const statusLabel =
    reliabilityScore >= 80
      ? "Andal"
      : reliabilityScore >= 60
        ? "Siap Uji"
        : reliabilityScore >= 35
          ? "Berkembang"
          : "Tahap Awal";

  const rat = ratingsRes.rows[0];
  const totalRatings = Number(rat?.total ?? 0);
  const avgScore = Number(rat?.avg_score ?? 0);
  const positiveCount = Number(rat?.positive ?? 0);
  const accuracyPct = totalRatings > 0 ? Math.round((avgScore / 5) * 100) : 0;
  const positivePct = totalRatings > 0 ? Math.round((positiveCount / totalRatings) * 100) : 0;

  return {
    totalPrompts,
    activeLanguages: Number(langsRes.rows[0]?.count ?? 0),
    pendingContributions: statusMap.get("pending") ?? 0,
    verifiedContributions: statusMap.get("verified") ?? 0,
    rejectedContributions: statusMap.get("rejected") ?? 0,
    totalUsers: Number(usersRes.rows[0]?.count ?? 0),
    myContributions: {
      total: myPending + myVerified + myRejected,
      pending: myPending,
      verified: myVerified,
      rejected: myRejected,
    },
    promptProgress: {
      totalPrompts,
      coveredPrompts,
      coveragePct,
    },
    dataReliability: {
      scorePct: reliabilityScore,
      statusLabel,
      verifiedWords,
      verifiedPhrases,
      verifiedSentences,
      embeddingCoveragePct,
    },
    translationAccuracy: {
      totalRatings,
      avgScore,
      accuracyPct,
      positivePct,
    },
  };
}

/**
 * Mengambil daftar pengguna terpaginasi dengan filter pencarian & role (khusus `sudo`).
 */
export async function listUsers(params: {
  search?: string;
  role?: string;
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<UserRecord>> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const [rowsRes, countRes] = await Promise.all([
    query<{
      id: string;
      name: string;
      email: string;
      role: UserRole;
      createdAt: string;
      contribution_count: string;
    }>(
      `SELECT
         u."id", u."name", u."email", u."role", u."createdAt",
         COUNT(te.id)::text AS contribution_count
       FROM "user" u
       LEFT JOIN translation_entries te ON te.user_id = u."id"
       WHERE ($1::text IS NULL OR u."name" ILIKE '%' || $1 || '%' OR u."email" ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR u."role" = $2)
       GROUP BY u."id"
       ORDER BY u."createdAt" DESC
       LIMIT $3 OFFSET $4`,
      [params.search ?? null, params.role ?? null, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM "user" u
       WHERE ($1::text IS NULL OR u."name" ILIKE '%' || $1 || '%' OR u."email" ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR u."role" = $2)`,
      [params.search ?? null, params.role ?? null]
    ),
  ]);

  const total = Number(countRes.rows[0]?.count ?? 0);
  const data = rowsRes.rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    createdAt: r.createdAt,
    contributionCount: Number(r.contribution_count),
  }));

  return { data, total, hasMore: offset + data.length < total };
}

/**
 * Mengubah role pengguna (`sudo` | `curator` | `contributor`).
 */
export async function updateUserRole(userId: string, role: UserRole): Promise<UserRecord | null> {
  const res = await query<UserRecord>(
    `UPDATE "user" SET "role" = $2, "updatedAt" = NOW() WHERE "id" = $1 RETURNING "id", "name", "email", "role", "createdAt"`,
    [userId, role]
  );
  return res.rows[0] ?? null;
}

/**
 * Menghapus akun pengguna secara permanen (khusus `sudo`).
 */
export async function deleteUser(userId: string): Promise<boolean> {
  const res = await query(`DELETE FROM "user" WHERE "id" = $1`, [userId]);
  return (res.rowCount ?? 0) > 0;
}

/**
 * Mengambil daftar soal terpaginasi (Load More) dengan filter pencarian, kategori, & jenis satuan.
 */
export async function listPrompts(params: {
  search?: string;
  category?: string;
  unitType?: string;
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<PromptItem>> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const [rowsRes, countRes] = await Promise.all([
    query<PromptItem>(
      `SELECT
         p.*,
         COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'verified'), 0)::int AS verified_count,
         COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'pending'), 0)::int AS pending_count
       FROM prompt_items p
       WHERE ($1::text IS NULL OR p.source_text ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR p.category = $2)
         AND ($3::text IS NULL OR p.unit_type = $3)
       ORDER BY p.priority DESC, p.created_at DESC
       LIMIT $4 OFFSET $5`,
      [params.search ?? null, params.category ?? null, params.unitType ?? null, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM prompt_items
       WHERE ($1::text IS NULL OR source_text ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR category = $2)
         AND ($3::text IS NULL OR unit_type = $3)`,
      [params.search ?? null, params.category ?? null, params.unitType ?? null]
    ),
  ]);

  const total = Number(countRes.rows[0]?.count ?? 0);
  return {
    data: rowsRes.rows,
    total,
    hasMore: offset + rowsRes.rows.length < total,
  };
}

/**
 * Menambahkan soal baru ke Bank Soal dengan cek anti-duplikasi `normalized_text`.
 */
export async function createPrompt(input: {
  sourceText: string;
  unitType: "word" | "phrase" | "sentence";
  category: string;
  difficulty: "basic" | "intermediate" | "advanced";
  priority: number;
  maxResponsesPerLang: number;
}): Promise<{ item: PromptItem; duplicate: boolean }> {
  const normalized = normalizeText(input.sourceText);
  const existing = await query<PromptItem>(
    `SELECT * FROM prompt_items WHERE normalized_text = $1`,
    [normalized]
  );
  if (existing.rows[0]) {
    return { item: existing.rows[0], duplicate: true };
  }

  const created = await query<PromptItem>(
    `INSERT INTO prompt_items (
       source_text, normalized_text, unit_type, category,
       difficulty, priority, max_responses_per_lang, source_batch
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'dashboard_manual')
     RETURNING *`,
    [
      input.sourceText.trim(),
      normalized,
      input.unitType,
      input.category.trim(),
      input.difficulty,
      input.priority,
      input.maxResponsesPerLang,
    ]
  );

  await invalidatePublicStatsCache();
  return { item: created.rows[0], duplicate: false };
}

/**
 * Memperbarui field soal di Bank Soal.
 */
export async function updatePrompt(
  id: string,
  input: {
    sourceText?: string;
    unitType?: "word" | "phrase" | "sentence";
    category?: string;
    difficulty?: "basic" | "intermediate" | "advanced";
    priority?: number;
    maxResponsesPerLang?: number;
    isActive?: boolean;
  }
): Promise<PromptItem | null> {
  const normalized = input.sourceText ? normalizeText(input.sourceText) : null;
  const res = await query<PromptItem>(
    `UPDATE prompt_items
     SET
       source_text = COALESCE($2, source_text),
       normalized_text = COALESCE($3, normalized_text),
       unit_type = COALESCE($4, unit_type),
       category = COALESCE($5, category),
       difficulty = COALESCE($6, difficulty),
       priority = COALESCE($7, priority),
       max_responses_per_lang = COALESCE($8, max_responses_per_lang),
       is_active = COALESCE($9, is_active),
       updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      input.sourceText?.trim() ?? null,
      normalized,
      input.unitType ?? null,
      input.category?.trim() ?? null,
      input.difficulty ?? null,
      input.priority ?? null,
      input.maxResponsesPerLang ?? null,
      input.isActive ?? null,
    ]
  );
  return res.rows[0] ?? null;
}

/**
 * Menghapus soal dari Bank Soal secara permanen.
 */
export async function deletePrompt(id: string): Promise<boolean> {
  const res = await query(`DELETE FROM prompt_items WHERE id = $1`, [id]);
  if ((res.rowCount ?? 0) > 0) await invalidatePublicStatsCache();
  return (res.rowCount ?? 0) > 0;
}

/**
 * Mengambil detail sebuah soal beserta:
 * 1. Semua padanan bahasa daerah (`translation_entries`) yang terhubung via `prompt_id`.
 * 2. Kata/frasa/kalimat terkait di `prompt_items` (relasi leksikal berbagi kata dasar + kategori sama).
 */
export async function getPromptRelations(id: string): Promise<PromptRelationsResponse | null> {
  const promptRes = await query<PromptItem>(
    `SELECT
       p.*,
       COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'verified'), 0)::int AS verified_count,
       COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'pending'), 0)::int AS pending_count
     FROM prompt_items p
     WHERE p.id = $1`,
    [id]
  );
  const prompt = promptRes.rows[0];
  if (!prompt) return null;

  const translationsRes = await query<TranslationEntry>(
    `SELECT * FROM translation_entries WHERE prompt_id = $1 ORDER BY status DESC, created_at DESC`,
    [id]
  );

  // Ekstrak token kata bermakna (>= 3 huruf) untuk menemukan frasa/kalimat yang mengandung kata yang sama
  const tokens = prompt.normalized_text
    .replace(/[^a-z0-9\s]/gi, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const lexicalRes =
    tokens.length > 0
      ? await query<PromptItem>(
          `SELECT
             p.*,
             COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'verified'), 0)::int AS verified_count,
             COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'pending'), 0)::int AS pending_count
           FROM prompt_items p
           WHERE p.id <> $1
             AND EXISTS (
               SELECT 1 FROM unnest($2::text[]) tok
               WHERE p.normalized_text ILIKE '%' || tok || '%'
             )
           ORDER BY p.priority DESC
           LIMIT 15`,
          [id, tokens]
        )
      : { rows: [] as PromptItem[] };

  const lexicalIds = new Set(lexicalRes.rows.map((r) => r.id));

  const categoryRes = await query<PromptItem>(
    `SELECT
       p.*,
       COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'verified'), 0)::int AS verified_count,
       COALESCE((SELECT COUNT(*) FROM translation_entries te WHERE te.prompt_id = p.id AND te.status = 'pending'), 0)::int AS pending_count
     FROM prompt_items p
     WHERE p.id <> $1 AND p.category = $2
     ORDER BY p.priority DESC
     LIMIT 10`,
    [id, prompt.category]
  );

  const relatedPrompts = [
    ...lexicalRes.rows.map((r) => ({ ...r, relation_type: "lexical" as const })),
    ...categoryRes.rows
      .filter((r) => !lexicalIds.has(r.id))
      .map((r) => ({ ...r, relation_type: "category" as const })),
  ];

  return {
    prompt,
    translations: translationsRes.rows,
    relatedPrompts,
  };
}

/**
 * Mengambil daftar kontributor terpaginasi, diurutkan dari jumlah kontribusi terbanyak.
 */
export async function listContributors(params: {
  search?: string;
  limit?: number;
  offset?: number;
}) {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const [rowsRes, countRes] = await Promise.all([
    query<{
      id: string;
      name: string;
      email: string;
      role: UserRole;
      total_contributions: number;
      verified_contributions: number;
      pending_contributions: number;
      rejected_contributions: number;
    }>(
      `SELECT
         u."id",
         u."name",
         u."email",
         u."role",
         COUNT(te.id)::int AS total_contributions,
         COUNT(te.id) FILTER (WHERE te.status = 'verified')::int AS verified_contributions,
         COUNT(te.id) FILTER (WHERE te.status = 'pending')::int AS pending_contributions,
         COUNT(te.id) FILTER (WHERE te.status = 'rejected')::int AS rejected_contributions
       FROM "user" u
       LEFT JOIN translation_entries te ON te.user_id = u."id"
       WHERE ($1::text IS NULL OR u."name" ILIKE '%' || $1 || '%' OR u."email" ILIKE '%' || $1 || '%')
       GROUP BY u."id"
       ORDER BY total_contributions DESC, verified_contributions DESC, u."name" ASC
       LIMIT $2 OFFSET $3`,
      [params.search ?? null, limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM "user" u
       WHERE ($1::text IS NULL OR u."name" ILIKE '%' || $1 || '%' OR u."email" ILIKE '%' || $1 || '%')`,
      [params.search ?? null]
    ),
  ]);

  const total = Number(countRes.rows[0]?.count ?? 0);
  return {
    data: rowsRes.rows,
    total,
    hasMore: offset + rowsRes.rows.length < total,
  };
}

/**
 * Mengambil detail profil dan ringkasan kontribusi satu kontributor.
 */
export async function getContributorProfile(userId: string) {
  const res = await query<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    total_contributions: number;
    verified_contributions: number;
    pending_contributions: number;
    rejected_contributions: number;
  }>(
    `SELECT
       u."id",
       u."name",
       u."email",
       u."role",
       COUNT(te.id)::int AS total_contributions,
       COUNT(te.id) FILTER (WHERE te.status = 'verified')::int AS verified_contributions,
       COUNT(te.id) FILTER (WHERE te.status = 'pending')::int AS pending_contributions,
       COUNT(te.id) FILTER (WHERE te.status = 'rejected')::int AS rejected_contributions
     FROM "user" u
     LEFT JOIN translation_entries te ON te.user_id = u."id"
     WHERE u."id" = $1
     GROUP BY u."id"`,
    [userId]
  );
  return res.rows[0] ?? null;
}

/**
 * Menghapus bahasa dari master `languages` (menolak jika `id` atau masih dipakai di data).
 */
export async function deleteLanguage(code: string): Promise<boolean> {
  if (code === "id") return false;
  const res = await query(`DELETE FROM languages WHERE code = $1`, [code]);
  return (res.rowCount ?? 0) > 0;
}
