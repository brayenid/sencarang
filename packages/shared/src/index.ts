import { z } from "zod";

/**
 * Menormalkan teks untuk keperluan pencocokan exact match dan deteksi duplikasi.
 * Menghapus spasi berlebih, mengubah ke huruf kecil, dan menormalkan bentuk Unicode (NFKC).
 *
 * @param text - Teks mentah dari pengguna atau bank soal
 * @returns Teks ter-normalisasi yang konsisten
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Peran otorisasi pengguna dalam sistem. */
export const UserRoleSchema = z.enum(["sudo", "admin", "curator", "contributor"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

/** Jenis satuan linguistik pada bank soal. */
export const UnitTypeSchema = z.enum(["word", "phrase", "sentence"]);
export type UnitType = z.infer<typeof UnitTypeSchema>;

/** Tingkat kesulitan soal. */
export const DifficultySchema = z.enum(["basic", "intermediate", "advanced"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

/** Register bahasa pada entri terjemahan. */
export const RegisterSchema = z.enum(["formal", "neutral", "casual", "cultural"]);
export type Register = z.infer<typeof RegisterSchema>;

/** Status kurasi wajib untuk setiap kontribusi. */
export const CurationStatusSchema = z.enum(["pending", "verified", "rejected"]);
export type CurationStatus = z.infer<typeof CurationStatusSchema>;

/** Aksi kontributor pada sebuah soal (untuk mekanisme anti-jenuh). */
export const PromptActionSchema = z.enum(["answered", "skipped"]);
export type PromptAction = z.infer<typeof PromptActionSchema>;

/** Representasi profil pengguna & role untuk RBAC dan manajemen user. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  contributionCount?: number;
}

/** Representasi master bahasa dinamis dari tabel `languages`. */
export interface LanguageItem {
  code: string;
  name: string;
  direction: string;
  target_lang_default: string;
  is_active: boolean;
  is_default_contribute: boolean;
  sort_order: number;
  description: string | null;
  grammar_notes?: string | null;
  created_at: string;
  updated_at: string;
}

/** Representasi butir soal Bahasa Indonesia dari tabel `prompt_items`. */
export interface PromptItem {
  id: string;
  source_text: string;
  normalized_text: string;
  unit_type: UnitType;
  category: string;
  difficulty: Difficulty;
  priority: number;
  max_responses_per_lang: number;
  is_active: boolean;
  source_batch: string;
  verified_count?: number;
  pending_count?: number;
}

/** Respons detail keterkaitan sebuah soal dengan padanan & kata/frasa terkait. */
export interface PromptRelationsResponse {
  prompt: PromptItem;
  translations: TranslationEntry[];
  relatedPrompts: Array<
    PromptItem & {
      relation_type: "lexical" | "category";
    }
  >;
}

/** Representasi entri terjemahan dari tabel `translation_entries`. */
export interface TranslationEntry {
  id: string;
  prompt_id: string | null;
  user_id: string | null;
  source_lang: string;
  target_lang: string;
  dialect: string | null;
  register: Register;
  source_text: string;
  normalized_source_text: string;
  target_text: string;
  contributor_note: string | null;
  contributor_key: string;
  contributor_name: string | null;
  status: CurationStatus;
  unit_type: UnitType;
  reviewed_by: string | null;
  reviewer_name?: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Ringkasan metrik untuk Dashboard. */
export interface DashboardSummary {
  totalPrompts: number;
  activeLanguages: number;
  pendingContributions: number;
  verifiedContributions: number;
  rejectedContributions: number;
  totalUsers: number;
  myContributions: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
  };
  promptProgress?: {
    totalPrompts: number;
    coveredPrompts: number;
    coveragePct: number;
  };
  dataReliability?: {
    scorePct: number;
    statusLabel: string;
    verifiedWords: number;
    verifiedPhrases: number;
    verifiedSentences: number;
    embeddingCoveragePct: number;
  };
  translationAccuracy?: {
    totalRatings: number;
    avgScore: number;
    accuracyPct: number;
    positivePct: number;
  };
}

/** Skema validasi pembuatan/pembaruan bahasa di dashboard admin. */
export const CreateLanguageSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-z0-9_-]+$/, "Kode bahasa hanya boleh huruf kecil, angka, '-', atau '_'"),
  name: z.string().min(2).max(120),
  direction: z.string().default("regional_to_id"),
  targetLangDefault: z.string().default("id"),
  isActive: z.boolean().default(false),
  isDefaultContribute: z.boolean().default(false),
  sortOrder: z.number().int().default(100),
  description: z.string().max(500).optional().nullable(),
  grammarNotes: z.string().max(4000).optional().nullable(),
});

/** Skema validasi ubah nama/status bahasa tanpa merusak `code`. */
export const UpdateLanguageSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  direction: z.string().optional(),
  targetLangDefault: z.string().optional(),
  isActive: z.boolean().optional(),
  isDefaultContribute: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  description: z.string().max(500).optional().nullable(),
  grammarNotes: z.string().max(4000).optional().nullable(),
});

/** Skema validasi penambahan soal baru di Bank Soal. */
export const CreatePromptSchema = z.object({
  sourceText: z.string().min(1, "Teks soal wajib diisi").max(500),
  unitType: UnitTypeSchema.default("word"),
  category: z.string().min(2).max(64).default("umum"),
  difficulty: DifficultySchema.default("basic"),
  priority: z.number().int().min(1).max(100).default(50),
  maxResponsesPerLang: z.number().int().min(1).max(50).default(5),
});

/** Skema validasi pembaruan lengkap soal di Bank Soal. */
export const UpdatePromptSchema = z.object({
  sourceText: z.string().min(1).max(500).optional(),
  unitType: UnitTypeSchema.optional(),
  category: z.string().min(2).max(64).optional(),
  difficulty: DifficultySchema.optional(),
  priority: z.number().int().min(1).max(100).optional(),
  maxResponsesPerLang: z.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

/** Skema validasi edit entri terjemahan oleh kurator/sudo. */
export const UpdateEntrySchema = z.object({
  sourceText: z.string().min(1).max(1000).optional(),
  targetText: z.string().min(1).max(1000).optional(),
  unitType: UnitTypeSchema.optional(),
  dialect: z.string().max(64).optional().nullable(),
  contributorNote: z.string().max(500).optional().nullable(),
});

/** Struktur respons list terpaginasi (mendukung Load More). */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  hasMore: boolean;
}

/** Skema validasi perubahan role pengguna (khusus sudo & admin). */
export const UpdateUserRoleSchema = z.object({
  role: UserRoleSchema,
});

/** Skema validasi pembuatan akun baru dari dashboard (`/dashboard/users`). */
export const CreateUserSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter").max(120),
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(128),
  role: UserRoleSchema.default("contributor"),
});

/** Skema validasi pengiriman kontribusi (dari soal maupun usulan bebas). */
export const SubmitContributionSchema = z.object({
  promptId: z.string().uuid().optional().nullable(),
  sourceLang: z.string().min(2).max(32),
  targetLang: z.string().min(2).max(32).default("id"),
  sourceText: z.string().min(1, "Padanan bahasa daerah wajib diisi").max(1000),
  targetText: z.string().min(1, "Teks Bahasa Indonesia wajib diisi").max(1000),
  unitType: UnitTypeSchema.optional(),
  dialect: z.string().max(64).optional().nullable(),
  register: RegisterSchema.default("neutral"),
  contributorKey: z.string().min(3).max(128),
  contributorName: z.string().max(120).optional().nullable(),
  contributorNote: z.string().max(500).optional().nullable(),
});

/** Skema validasi aksi skip soal. */
export const SkipPromptSchema = z.object({
  promptId: z.string().uuid(),
  contributorKey: z.string().min(3).max(128),
  langCode: z.string().min(2).max(32),
  skipReason: z.string().max(120).optional().nullable(),
});

/** Skema validasi keputusan kurasi oleh kurator/admin. */
export const CurateEntrySchema = z.object({
  status: z.enum(["verified", "rejected"]),
  reviewNote: z.string().max(500).optional().nullable(),
});

/** Skema validasi request penerjemahan RAG internal. */
export const TranslateRequestSchema = z.object({
  text: z.string().min(1, "Teks tidak boleh kosong").max(1000),
  sourceLang: z.string().min(2).max(32),
  targetLang: z.string().min(2).max(32).default("id"),
});

/** Struktur respons penerjemahan RAG. */
export interface TranslateResponse {
  translation: string;
  matchType: "exact" | "rag_llm" | "no_verified_context";
  confidence: number;
  references: Array<{
    id: string;
    sourceText: string;
    targetText: string;
    dialect: string | null;
    note?: string | null;
    similarity: number;
  }>;
  typoSuggestions?: Array<{
    text: string;
    translation: string;
    similarity: number;
  }>;
  note?: string;
}
