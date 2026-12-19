import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeText } from "@dayak/shared";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { auth } from "../config/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface SeedPromptRow {
  source_text: string;
  unit_type: "word" | "phrase" | "sentence";
  category: string;
  difficulty: "basic" | "intermediate" | "advanced";
  priority: number;
  max_responses_per_lang: number;
  source_batch?: string;
}

/**
 * Menjalankan initial seed secara **idempotent**:
 * 1. Master bahasa (`id`, `tunjung` aktif & default, `benuaq` nonaktif sebagai persiapan).
 * 2. Bank soal awal (~200 butir) dari `seed-data/prompts.initial.json` dengan `ON CONFLICT DO NOTHING`.
 * 3. Opsional: Akun admin/kurator awal jika `INITIAL_ADMIN_EMAIL` & `INITIAL_ADMIN_PASSWORD` diisi.
 */
async function runSeed() {
  console.log("[SEED] Memulai proses seed idempotent...");

  // 1. Seed Master Bahasa Dinamis
  const initialLanguages = [
    {
      code: "id",
      name: "Bahasa Indonesia",
      direction: "target_reference",
      target_lang_default: "id",
      is_active: false,
      is_default_contribute: false,
      sort_order: 0,
      description: "Bahasa nasional rujukan dan bahasa target terjemahan.",
    },
    {
      code: "tunjung",
      name: "Dayak Tunjung",
      direction: "regional_to_id",
      target_lang_default: "id",
      is_active: true,
      is_default_contribute: true,
      sort_order: 10,
      description: "Fokus tahap awal pelestarian bahasa daerah Dayak Tunjung (Tonyooi).",
    },
    {
      code: "benuaq",
      name: "Dayak Benuaq",
      direction: "regional_to_id",
      target_lang_default: "id",
      is_active: false,
      is_default_contribute: false,
      sort_order: 20,
      description: "Disiapkan dalam status nonaktif hingga fase ekspansi bahasa berikutnya.",
    },
  ];

  for (const lang of initialLanguages) {
    // ON CONFLICT DO NOTHING agar perubahan nama/status oleh admin di DB tidak tertimpa saat seed ulang
    await pool.query(
      `INSERT INTO languages (
         code, name, direction, target_lang_default,
         is_active, is_default_contribute, sort_order, description
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (code) DO NOTHING`,
      [
        lang.code,
        lang.name,
        lang.direction,
        lang.target_lang_default,
        lang.is_active,
        lang.is_default_contribute,
        lang.sort_order,
        lang.description,
      ]
    );
  }
  console.log("[SEED] Master bahasa selesai diperiksa/diisi.");

  // 2. Seed Bank Soal Awal (~200 butir) dari file statis
  const promptsPath = path.resolve(__dirname, "../../seed-data/prompts.initial.json");
  const rawJson = await fs.readFile(promptsPath, "utf-8");
  const prompts = JSON.parse(rawJson) as SeedPromptRow[];

  let insertedCount = 0;
  for (const item of prompts) {
    const normalized = normalizeText(item.source_text);
    const res = await pool.query(
      `INSERT INTO prompt_items (
         source_text, normalized_text, unit_type, category,
         difficulty, priority, max_responses_per_lang, source_batch
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (normalized_text) DO NOTHING`,
      [
        item.source_text.trim(),
        normalized,
        item.unit_type,
        item.category,
        item.difficulty,
        item.priority,
        item.max_responses_per_lang,
        item.source_batch ?? "initial_seed_v1",
      ]
    );
    if ((res.rowCount ?? 0) > 0) {
      insertedCount++;
    }
  }
  console.log(
    `[SEED] Bank soal diproses: ${prompts.length} total di file, ${insertedCount} baru ditambahkan (idempotent).`
  );

  // 3. Opsional: Seed Akun Admin/Kurator Awal via Better Auth
  if (env.INITIAL_ADMIN_EMAIL && env.INITIAL_ADMIN_PASSWORD) {
    const existingUser = await pool.query(`SELECT id FROM "user" WHERE email = $1`, [
      env.INITIAL_ADMIN_EMAIL,
    ]);

    if (existingUser.rowCount === 0) {
      await auth.api.signUpEmail({
        body: {
          email: env.INITIAL_ADMIN_EMAIL,
          password: env.INITIAL_ADMIN_PASSWORD,
          name: env.INITIAL_ADMIN_NAME,
        },
      });
      console.log(`[SEED] Akun sudo awal dibuat: ${env.INITIAL_ADMIN_EMAIL}`);
    } else {
      console.log(`[SEED] Akun sudo awal sudah ada: ${env.INITIAL_ADMIN_EMAIL}`);
    }

    // Pastikan akun admin awal selalu memiliki role 'sudo'
    await pool.query(`UPDATE "user" SET "role" = 'sudo' WHERE email = $1`, [
      env.INITIAL_ADMIN_EMAIL,
    ]);
  }

  console.log("[SEED] Seluruh proses seed selesai.");
}

runSeed()
  .catch((err) => {
    console.error("[SEED] Gagal menjalankan seed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
