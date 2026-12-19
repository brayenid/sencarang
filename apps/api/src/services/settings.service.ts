import { query } from "../config/db.js";
import { env } from "../config/env.js";

export type GenerationProvider = "gemini" | "openrouter" | "deepseek" | "openai_compatible";
export type EmbeddingProvider = "gemini" | "openai_compatible";

export interface AiSettings {
  generationProvider: GenerationProvider;
  generationBaseUrl: string;
  generationApiKey: string;
  generationModel: string;

  embeddingProvider: EmbeddingProvider;
  embeddingBaseUrl: string;
  embeddingApiKey: string;
  embeddingModel: string;

  ragSimilarityThreshold: number;
  ragTopK: number;
}

export interface MaskedAiSettings extends Omit<AiSettings, "generationApiKey" | "embeddingApiKey"> {
  hasGenerationApiKey: boolean;
  hasEmbeddingApiKey: boolean;
}

export const PROVIDER_DEFAULT_BASE_URLS: Record<GenerationProvider, string> = {
  gemini: "https://generativelanguage.googleapis.com",
  openrouter: "https://openrouter.ai/api/v1",
  deepseek: "https://api.deepseek.com/v1",
  openai_compatible: "https://api.openai.com/v1",
};

const SETTING_KEYS = [
  "ai_generation_provider",
  "ai_generation_base_url",
  "ai_generation_api_key",
  "ai_generation_model",
  "ai_embedding_provider",
  "ai_embedding_base_url",
  "ai_embedding_api_key",
  "ai_embedding_model",
  "rag_similarity_threshold",
  "rag_top_k",
] as const;

/**
 * Membaca pengaturan AI multi-provider dari `app_settings` dengan fallback ke `.env`.
 */
export async function getAiSettings(): Promise<AiSettings> {
  let map = new Map<string, string>();
  try {
    const res = await query<{ key: string; value: string }>(
      `SELECT key, value FROM app_settings WHERE key = ANY($1::text[])`,
      [SETTING_KEYS]
    );
    map = new Map(res.rows.map((r) => [r.key, r.value]));
  } catch {
    // Fallback ke default env
  }

  const generationProvider = (map.get("ai_generation_provider") ||
    "gemini") as GenerationProvider;
  const embeddingProvider = (map.get("ai_embedding_provider") || "gemini") as EmbeddingProvider;

  return {
    generationProvider,
    generationBaseUrl:
      map.get("ai_generation_base_url") || PROVIDER_DEFAULT_BASE_URLS[generationProvider],
    generationApiKey: map.get("ai_generation_api_key") || env.GEMINI_API_KEY,
    generationModel: map.get("ai_generation_model") || env.GEMINI_GENERATION_MODEL,

    embeddingProvider,
    embeddingBaseUrl:
      map.get("ai_embedding_base_url") ||
      (embeddingProvider === "gemini"
        ? PROVIDER_DEFAULT_BASE_URLS.gemini
        : PROVIDER_DEFAULT_BASE_URLS.openai_compatible),
    embeddingApiKey: map.get("ai_embedding_api_key") || env.GEMINI_API_KEY,
    embeddingModel: map.get("ai_embedding_model") || env.GEMINI_EMBEDDING_MODEL,

    ragSimilarityThreshold: Number(
      map.get("rag_similarity_threshold") ?? env.RAG_SIMILARITY_THRESHOLD
    ),
    ragTopK: Number(map.get("rag_top_k") ?? env.RAG_TOP_K),
  };
}

/** Mengembalikan pengaturan AI dengan API key yang disamarkan untuk UI dashboard. */
export async function getMaskedAiSettings(): Promise<MaskedAiSettings> {
  const s = await getAiSettings();
  const { generationApiKey, embeddingApiKey, ...rest } = s;
  return {
    ...rest,
    hasGenerationApiKey: Boolean(generationApiKey),
    hasEmbeddingApiKey: Boolean(embeddingApiKey),
  };
}

/** Menyimpan pengaturan AI multi-provider dari dashboard Super Admin. */
export async function updateAiSettings(input: Partial<AiSettings>): Promise<MaskedAiSettings> {
  const entries: Array<[string, string]> = [];

  if (input.generationProvider) entries.push(["ai_generation_provider", input.generationProvider]);
  if (input.generationBaseUrl?.trim()) {
    entries.push(["ai_generation_base_url", input.generationBaseUrl.trim()]);
  }
  if (input.generationApiKey?.trim()) {
    entries.push(["ai_generation_api_key", input.generationApiKey.trim()]);
  }
  if (input.generationModel?.trim()) {
    entries.push(["ai_generation_model", input.generationModel.trim()]);
  }

  if (input.embeddingProvider) entries.push(["ai_embedding_provider", input.embeddingProvider]);
  if (input.embeddingBaseUrl?.trim()) {
    entries.push(["ai_embedding_base_url", input.embeddingBaseUrl.trim()]);
  }
  if (input.embeddingApiKey?.trim()) {
    entries.push(["ai_embedding_api_key", input.embeddingApiKey.trim()]);
  }
  if (input.embeddingModel?.trim()) {
    entries.push(["ai_embedding_model", input.embeddingModel.trim()]);
  }

  if (
    typeof input.ragSimilarityThreshold === "number" &&
    !Number.isNaN(input.ragSimilarityThreshold)
  ) {
    entries.push([
      "rag_similarity_threshold",
      String(Math.min(1, Math.max(0, input.ragSimilarityThreshold))),
    ]);
  }
  if (typeof input.ragTopK === "number" && !Number.isNaN(input.ragTopK)) {
    entries.push(["rag_top_k", String(Math.min(20, Math.max(1, Math.round(input.ragTopK))))]);
  }

  for (const [key, value] of entries) {
    await query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value]
    );
  }

  return getMaskedAiSettings();
}
