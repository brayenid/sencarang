import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

/**
 * Helper parsing boolean dari string environment variable ("true"/"1" -> true).
 */
const booleanFromEnv = z
  .string()
  .optional()
  .default("false")
  .transform((val) => val.toLowerCase() === "true" || val === "1");

/**
 * Skema validasi environment backend.
 * Memastikan seluruh variabel krusial terisi dengan benar saat startup
 * agar aplikasi langsung memberi pesan error yang jelas bila ada konfigurasi yang kurang.
 */
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  FRONTEND_URL: z.string().url("FRONTEND_URL harus berupa URL valid, misal http://localhost:5173"),
  TRUSTED_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((val) =>
      val
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    ),

  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL wajib diisi (PostgreSQL lokal atau cloud Supabase/Neon)"),
  DB_SSL: booleanFromEnv,
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  REDIS_URL: z.string().optional().default(""),
  REDIS_PUBLIC_STATS_TTL: z.coerce.number().int().min(60).default(86400),

  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET wajib diisi minimal 32 karakter untuk keamanan sesi"),
  BETTER_AUTH_URL: z
    .string()
    .url("BETTER_AUTH_URL harus berupa URL valid, misal http://localhost:4000"),
  COOKIE_DOMAIN: z.string().optional().default(""),
  COOKIE_SECURE: booleanFromEnv,
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),

  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GEMINI_GENERATION_MODEL: z.string().default("gemini-3.5-flash-lite"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),

  RAG_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.72),
  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
  PROMPT_DEDUP_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.88),

  INITIAL_ADMIN_EMAIL: z.string().email().optional().or(z.literal("")),
  INITIAL_ADMIN_PASSWORD: z.string().min(8).optional().or(z.literal("")),
  INITIAL_ADMIN_NAME: z.string().optional().default("Kurator Utama"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("\n[ENV ERROR] Konfigurasi apps/api/.env belum lengkap atau tidak valid:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  console.error("\nSalin apps/api/.env.example menjadi apps/api/.env lalu lengkapi nilainya.\n");
  process.exit(1);
}

/** Konfigurasi environment backend yang sudah tervalidasi. */
export const env = parsed.data;
