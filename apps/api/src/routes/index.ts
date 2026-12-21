import { Router } from "express";
import { query } from "../config/db.js";
import {
  getCachedJson,
  PUBLIC_STATS_CACHE_KEY,
  setCachedJson,
} from "../config/redis.js";
import { attachOptionalUser, requireAuth, requireRole } from "../middleware/auth.middleware.js";
import * as languageController from "../controllers/language.controller.js";
import * as workflowController from "../controllers/workflow.controller.js";
import * as dashboardController from "../controllers/dashboard.controller.js";

export const apiRouter = Router();

// --- Health Check ---
apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// --- Statistik Publik untuk Halaman Utama (Cache Redis Jangka Panjang + Fallback PostgreSQL) ---
apiRouter.get("/stats/public", async (_req, res, next) => {
  try {
    const cached = await getCachedJson<{
      totalPrompts: number;
      totalContributions: number;
      verifiedContributions: number;
      totalContributors: number;
    }>(PUBLIC_STATS_CACHE_KEY);

    if (cached) {
      res.setHeader("X-Cache", "HIT");
      res.json({ data: cached });
      return;
    }

    const [promptsRes, totalContribRes, verifiedRes, contributorsRes] = await Promise.all([
      query<{ count: string }>(`SELECT COUNT(*) AS count FROM prompt_items WHERE is_active = TRUE`),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM translation_entries WHERE status IN ('pending', 'verified')`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM translation_entries WHERE status = 'verified'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(DISTINCT contributor_key) AS count FROM translation_entries`
      ),
    ]);

    const stats = {
      totalPrompts: Number(promptsRes.rows[0]?.count ?? 0),
      totalContributions: Number(totalContribRes.rows[0]?.count ?? 0),
      verifiedContributions: Number(verifiedRes.rows[0]?.count ?? 0),
      totalContributors: Number(contributorsRes.rows[0]?.count ?? 0),
    };

    await setCachedJson(PUBLIC_STATS_CACHE_KEY, stats);
    res.setHeader("X-Cache", "MISS");
    res.json({ data: stats });
  } catch (err) {
    next(err);
  }
});

// --- Kamus Leksikal Internal (Hanya entri `verified`, khusus `curator`, `admin`, `sudo`) ---
apiRouter.get("/dictionary", requireAuth, requireRole("sudo", "admin", "curator"), async (req, res, next) => {
  try {
    const lang = req.query.lang && req.query.lang !== "all" ? String(req.query.lang) : null;
    const letter =
      req.query.letter && req.query.letter !== "all"
        ? String(req.query.letter).trim().toLowerCase().slice(0, 1)
        : null;
    const unitType =
      req.query.unitType && req.query.unitType !== "all" ? String(req.query.unitType) : null;
    const search = req.query.search ? String(req.query.search).trim() : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const [rowsRes, countRes] = await Promise.all([
      query(
        `SELECT
           id, source_lang, target_lang, unit_type, dialect,
           source_text, target_text, contributor_note, reviewed_at
         FROM translation_entries
         WHERE status = 'verified'
           AND ($1::text IS NULL OR source_lang = $1)
           AND ($2::text IS NULL OR normalized_source_text LIKE $2 || '%')
           AND ($3::text IS NULL OR unit_type = $3)
           AND (
             $4::text IS NULL
             OR source_text ILIKE '%' || $4 || '%'
             OR target_text ILIKE '%' || $4 || '%'
             OR contributor_note ILIKE '%' || $4 || '%'
             OR dialect ILIKE '%' || $4 || '%'
           )
         ORDER BY normalized_source_text ASC, target_text ASC
         LIMIT $5 OFFSET $6`,
        [lang, letter, unitType, search, limit, offset]
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count
         FROM translation_entries
         WHERE status = 'verified'
           AND ($1::text IS NULL OR source_lang = $1)
           AND ($2::text IS NULL OR normalized_source_text LIKE $2 || '%')
           AND ($3::text IS NULL OR unit_type = $3)
           AND (
             $4::text IS NULL
             OR source_text ILIKE '%' || $4 || '%'
             OR target_text ILIKE '%' || $4 || '%'
             OR contributor_note ILIKE '%' || $4 || '%'
             OR dialect ILIKE '%' || $4 || '%'
           )`,
        [lang, letter, unitType, search]
      ),
    ]);

    const total = Number(countRes.rows[0]?.count ?? 0);
    res.json({
      data: rowsRes.rows,
      total,
      hasMore: offset + rowsRes.rows.length < total,
    });
  } catch (err) {
    next(err);
  }
});

// --- Profil & Ringkasan Dashboard (Semua role yang login) ---
apiRouter.get("/me", requireAuth, dashboardController.getMeHandler);

// --- Pengaturan Akun Pribadi (Profil, Buat/Ubah Sandi, Tautan OAuth) ---
apiRouter.get("/account", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const [userRes, accountsRes] = await Promise.all([
      query<{
        id: string;
        name: string;
        email: string;
        role: string;
        phone: string | null;
        village: string | null;
      }>(`SELECT "id", "name", "email", "role", "phone", "village" FROM "user" WHERE "id" = $1`, [
        authReq.user!.id,
      ]),
      query<{ id: string; providerId: string; accountId: string; password: string | null }>(
        `SELECT "id", "providerId", "accountId", "password" FROM "account" WHERE "userId" = $1`,
        [authReq.user!.id]
      ),
    ]);

    const userRow = userRes.rows[0];
    const providers = accountsRes.rows.map((a) => a.providerId);
    const hasPassword = accountsRes.rows.some(
      (a) => a.providerId === "credential" && Boolean(a.password)
    );

    res.json({
      data: {
        ...userRow,
        hasPassword,
        linkedProviders: providers.filter((p) => p !== "credential"),
      },
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/account/profile", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const { name, phone, village } = req.body as {
      name?: string;
      phone?: string | null;
      village?: string | null;
    };
    if (!name || name.trim().length < 2) {
      res.status(400).json({ error: "INVALID_NAME", message: "Nama minimal 2 karakter." });
      return;
    }

    const updated = await query(
      `UPDATE "user"
       SET "name" = $2, "phone" = $3, "village" = $4, "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING "id", "name", "email", "role", "phone", "village"`,
      [authReq.user!.id, name.trim(), phone?.trim() || null, village?.trim() || null]
    );
    res.json({ data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/account/password", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const { fromNodeHeaders } = await import("better-auth/node");
    const { auth } = await import("../config/auth.js");
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({
        error: "WEAK_PASSWORD",
        message: "Kata sandi baru minimal 8 karakter.",
      });
      return;
    }

    const credRes = await query<{ id: string }>(
      `SELECT "id" FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' AND "password" IS NOT NULL`,
      [authReq.user!.id]
    );
    const hasPassword = (credRes.rowCount ?? 0) > 0;
    const headers = fromNodeHeaders(req.headers);

    if (hasPassword) {
      if (!currentPassword) {
        res.status(400).json({
          error: "MISSING_CURRENT_PASSWORD",
          message: "Kata sandi saat ini wajib diisi.",
        });
        return;
      }
      await auth.api.changePassword({
        body: { currentPassword, newPassword, revokeOtherSessions: false },
        headers,
      });
    } else {
      await auth.api.setPassword({
        body: { newPassword },
        headers,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    const msg = (err as Error)?.message || "Gagal memperbarui kata sandi.";
    res.status(400).json({ error: "PASSWORD_ERROR", message: msg });
  }
});

apiRouter.delete("/account/oauth/:provider", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const provider = String(req.params.provider);

    const accountsRes = await query<{ id: string; providerId: string; password: string | null }>(
      `SELECT "id", "providerId", "password" FROM "account" WHERE "userId" = $1`,
      [authReq.user!.id]
    );

    const hasPassword = accountsRes.rows.some(
      (a) => a.providerId === "credential" && Boolean(a.password)
    );
    const otherOAuth = accountsRes.rows.filter(
      (a) => a.providerId !== "credential" && a.providerId !== provider
    );

    if (!hasPassword && otherOAuth.length === 0) {
      res.status(400).json({
        error: "LAST_LOGIN_METHOD",
        message: "Buat kata sandi terlebih dahulu sebelum memutuskan tautan akun Google.",
      });
      return;
    }

    await query(
      `DELETE FROM "account" WHERE "userId" = $1 AND "providerId" = $2`,
      [authReq.user!.id, provider]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
apiRouter.get("/dashboard/summary", requireAuth, dashboardController.getSummaryHandler);
apiRouter.get("/contributions/mine", requireAuth, dashboardController.getMyContributionsHandler);
apiRouter.patch("/contributions/mine/:id", requireAuth, dashboardController.updateOwnEntryHandler);
apiRouter.delete("/contributions/mine/:id", requireAuth, dashboardController.deleteOwnEntryHandler);

// --- Master Bahasa & Ruang Sekolah AI (Publik baca, Sudo & Admin tulis/hapus) ---
apiRouter.get("/languages", languageController.getLanguages);
apiRouter.get("/languages/:code", requireAuth, requireRole("sudo", "admin"), async (req, res, next) => {
  try {
    const code = String(req.params.code);
    const langRes = await query(`SELECT * FROM languages WHERE code = $1`, [code]);
    if (langRes.rows.length === 0) {
      res.status(404).json({ error: "NOT_FOUND", message: "Bahasa tidak ditemukan." });
      return;
    }
    const [statsRes, lessonsRes] = await Promise.all([
      query<{ verified_count: number; sentence_count: number }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'verified')::int AS verified_count,
           COUNT(*) FILTER (WHERE status = 'verified' AND unit_type = 'sentence')::int AS sentence_count
         FROM translation_entries
         WHERE source_lang = $1`,
        [code]
      ),
      query(
        `SELECT * FROM language_lessons WHERE lang_code = $1 ORDER BY sort_order ASC, created_at ASC`,
        [code]
      ),
    ]);
    res.json({
      data: {
        language: langRes.rows[0],
        stats: statsRes.rows[0] ?? { verified_count: 0, sentence_count: 0 },
        lessons: lessonsRes.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});
apiRouter.post("/languages/:code/lessons", requireAuth, requireRole("sudo", "admin"), async (req, res, next) => {
  try {
    const code = String(req.params.code);
    const { topic = "tata_bahasa", title, content, examples, isActive = true } = (req.body ?? {}) as {
      topic?: string;
      title?: string;
      content?: string;
      examples?: string;
      isActive?: boolean;
    };
    const cleanTitle = (title ?? "").trim();
    const cleanContent = (content ?? "").trim();
    if (!cleanTitle || !cleanContent) {
      res.status(400).json({ error: "INVALID_INPUT", message: "Judul dan isi materi wajib diisi." });
      return;
    }
    const inserted = await query(
      `INSERT INTO language_lessons (lang_code, topic, title, content, examples, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [code, topic.trim() || "tata_bahasa", cleanTitle.slice(0, 160), cleanContent, examples?.trim() || null, Boolean(isActive)]
    );
    res.status(201).json({ data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});
apiRouter.patch("/languages/:code/lessons/:id", requireAuth, requireRole("sudo", "admin"), async (req, res, next) => {
  try {
    const code = String(req.params.code);
    const id = String(req.params.id);
    const { topic, title, content, examples, isActive } = (req.body ?? {}) as {
      topic?: string;
      title?: string;
      content?: string;
      examples?: string | null;
      isActive?: boolean;
    };
    const updated = await query(
      `UPDATE language_lessons
       SET topic = COALESCE($3, topic),
           title = COALESCE($4, title),
           content = COALESCE($5, content),
           examples = CASE WHEN $6::boolean THEN $7 ELSE examples END,
           is_active = COALESCE($8, is_active),
           updated_at = NOW()
       WHERE id = $1 AND lang_code = $2
       RETURNING *`,
      [
        id,
        code,
        topic !== undefined ? topic.trim() : null,
        title !== undefined ? title.trim().slice(0, 160) : null,
        content !== undefined ? content.trim() : null,
        examples !== undefined,
        examples ? examples.trim() : null,
        isActive !== undefined ? Boolean(isActive) : null,
      ]
    );
    if (updated.rows.length === 0) {
      res.status(404).json({ error: "NOT_FOUND", message: "Materi tidak ditemukan." });
      return;
    }
    res.json({ data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});
apiRouter.delete("/languages/:code/lessons/:id", requireAuth, requireRole("sudo", "admin"), async (req, res, next) => {
  try {
    const code = String(req.params.code);
    const id = String(req.params.id);
    await query(`DELETE FROM language_lessons WHERE id = $1 AND lang_code = $2`, [id, code]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
apiRouter.post("/languages", requireAuth, requireRole("sudo", "admin"), languageController.postLanguage);
apiRouter.patch("/languages/:code", requireAuth, requireRole("sudo", "admin"), languageController.patchLanguage);
apiRouter.delete("/languages/:code", requireAuth, requireRole("sudo", "admin"), dashboardController.deleteLanguageHandler);

// --- Alur Kontribusi (`/contribute`, wajib login agar identitas & riwayat relawan tercatat) ---
apiRouter.get("/prompts/next", requireAuth, workflowController.getNextPromptHandler);
apiRouter.post("/prompts/skip", requireAuth, workflowController.skipPromptHandler);
apiRouter.post("/contributions", requireAuth, workflowController.submitContributionHandler);
apiRouter.post("/contributions/bulk", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const { sourceLang = "tunjung", targetLang = "id", rows } = req.body as {
      sourceLang?: string;
      targetLang?: string;
      rows?: Array<{
        sourceText?: string;
        targetText?: string;
        unitType?: "word" | "phrase" | "sentence";
        dialect?: string | null;
        note?: string | null;
      }>;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: "EMPTY_ROWS", message: "Minimal isi satu baris data." });
      return;
    }

    const { submitContribution } = await import("../services/contribution.service.js");
    let insertedCount = 0;

    for (const row of rows.slice(0, 200)) {
      const s = (row.sourceText ?? "").trim();
      const t = (row.targetText ?? "").trim();
      if (!s || !t) continue;
      await submitContribution({
        promptId: null,
        userId: authReq.user!.id,
        sourceLang,
        targetLang,
        sourceText: s,
        targetText: t,
        unitType: row.unitType,
        dialect: row.dialect?.trim() || null,
        register: "neutral",
        contributorKey: authReq.user!.id,
        contributorName: authReq.user!.name,
        contributorNote: row.note?.trim() || null,
      });
      insertedCount++;
    }

    res.status(201).json({ data: { insertedCount } });
  } catch (err) {
    next(err);
  }
});

// --- Bank Soal Management (`curator`, `admin`, `sudo`) ---
apiRouter.get("/prompts", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.listPromptsHandler);
apiRouter.get("/prompts/:id/relations", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.getPromptRelationsHandler);
apiRouter.post("/prompts", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.createPromptHandler);
apiRouter.patch("/prompts/:id", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.updatePromptHandler);
apiRouter.delete("/prompts/:id", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.deletePromptHandler);

// --- Alur Kurasi & Edit/Hapus Entri (`curator`, `admin`, `sudo`) ---
apiRouter.get("/curation", requireAuth, requireRole("sudo", "admin", "curator"), workflowController.listCurationHandler);
apiRouter.patch("/curation/bulk", requireAuth, requireRole("sudo", "admin", "curator"), async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const { items } = req.body as {
      items?: Array<{ id: string; status: "verified" | "rejected" }>;
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "EMPTY_ITEMS", message: "Minimal pilih satu entri untuk disimpan." });
      return;
    }

    const { curateEntry } = await import("../services/contribution.service.js");
    let updatedCount = 0;

    for (const item of items.slice(0, 200)) {
      if (!item.id || (item.status !== "verified" && item.status !== "rejected")) continue;
      const updated = await curateEntry({
        entryId: item.id,
        status: item.status,
        reviewerId: authReq.user!.id,
      });
      if (updated) updatedCount++;
    }

    res.json({ data: { updatedCount } });
  } catch (err) {
    next(err);
  }
});
apiRouter.patch("/curation/:id", requireAuth, requireRole("sudo", "admin", "curator"), workflowController.curateEntryHandler);
apiRouter.patch("/curation/:id/edit", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.updateEntryHandler);
apiRouter.patch("/dictionary/bulk-edit", requireAuth, requireRole("sudo", "admin", "curator"), async (req, res, next) => {
  try {
    const { items } = (req.body ?? {}) as {
      items?: Array<{
        id?: string;
        sourceText?: string;
        targetText?: string;
        unitType?: "word" | "phrase" | "sentence";
        dialect?: string | null;
        contributorNote?: string | null;
      }>;
    };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "EMPTY_ITEMS", message: "Minimal ubah satu entri untuk disimpan." });
      return;
    }

    const { normalizeText } = await import("@dayak/shared");
    const allowedTypes = new Set(["word", "phrase", "sentence"]);
    let updatedCount = 0;

    for (const item of items.slice(0, 200)) {
      const id = (item.id ?? "").trim();
      const s = (item.sourceText ?? "").trim();
      const t = (item.targetText ?? "").trim();
      if (!id || !s || !t) continue;
      const ut = item.unitType && allowedTypes.has(item.unitType) ? item.unitType : null;
      const upd = await query(
        `UPDATE translation_entries
         SET source_text = $2,
             normalized_source_text = $3,
             target_text = $4,
             unit_type = COALESCE($5, unit_type),
             dialect = $6,
             contributor_note = CASE WHEN $7::boolean THEN $8 ELSE contributor_note END,
             updated_at = NOW()
         WHERE id = $1`,
        [
          id,
          s,
          normalizeText(s),
          t,
          ut,
          item.dialect?.trim() || null,
          item.contributorNote !== undefined,
          item.contributorNote ? item.contributorNote.trim() : null,
        ]
      );
      if ((upd.rowCount ?? 0) > 0) updatedCount++;
    }

    res.json({ data: { updatedCount } });
  } catch (err) {
    next(err);
  }
});
apiRouter.delete("/curation/:id", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.deleteEntryHandler);

// --- Kontributor & Detail Kontribusinya (`curator`, `admin`, `sudo`) ---
apiRouter.get("/contributors", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.listContributorsHandler);
apiRouter.get("/contributors/:id", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.getContributorProfileHandler);
apiRouter.get("/contributors/:id/contributions", requireAuth, requireRole("sudo", "admin", "curator"), dashboardController.listContributorEntriesHandler);

// --- Manajemen Pengguna & Role + Export Korpus (`sudo` & `admin`, dengan proteksi akun `sudo`) ---
apiRouter.get("/users", requireAuth, requireRole("sudo", "admin"), dashboardController.listUsersHandler);
apiRouter.post("/users", requireAuth, requireRole("sudo", "admin"), dashboardController.createUserHandler);
apiRouter.patch("/users/:id", requireAuth, requireRole("sudo", "admin"), async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const targetId = String(req.params.id);
    const { name, email } = req.body as { name?: string; email?: string };

    const targetRes = await query<{ id: string; role: string; email: string }>(
      `SELECT "id", "role", "email" FROM "user" WHERE "id" = $1`,
      [targetId]
    );
    const target = targetRes.rows[0];
    if (!target) {
      res.status(404).json({ error: "NOT_FOUND", message: "Pengguna tidak ditemukan." });
      return;
    }

    if (target.role === "sudo" && authReq.user!.role !== "sudo") {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Hanya Super Admin (sudo) yang dapat mengubah akun sudo.",
      });
      return;
    }

    const cleanName = typeof name === "string" ? name.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!cleanName) {
      res.status(400).json({ error: "INVALID_NAME", message: "Nama wajib diisi." });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "INVALID_EMAIL", message: "Format email tidak valid." });
      return;
    }

    if (cleanEmail !== target.email.toLowerCase()) {
      const dup = await query<{ id: string }>(
        `SELECT "id" FROM "user" WHERE LOWER("email") = $1 AND "id" <> $2 LIMIT 1`,
        [cleanEmail, targetId]
      );
      if (dup.rows.length > 0) {
        res.status(409).json({ error: "EMAIL_EXISTS", message: "Email sudah digunakan pengguna lain." });
        return;
      }
    }

    const updated = await query<{ id: string; name: string; email: string; role: string }>(
      `UPDATE "user" SET "name" = $1, "email" = $2, "updatedAt" = NOW() WHERE "id" = $3 RETURNING "id", "name", "email", "role"`,
      [cleanName, cleanEmail, targetId]
    );
    res.json({ data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});
apiRouter.patch("/users/:id/role", requireAuth, requireRole("sudo", "admin"), dashboardController.updateUserRoleHandler);
apiRouter.delete("/users/:id", requireAuth, requireRole("sudo", "admin"), dashboardController.deleteUserHandler);
apiRouter.get("/export/corpus", requireAuth, requireRole("sudo", "admin"), dashboardController.exportCorpusHandler);

// --- Alur Penerjemah RAG Internal (`/translate` & `/dashboard/translate`, khusus `curator`, `admin`, `sudo`) ---
apiRouter.post("/translate", requireAuth, requireRole("sudo", "admin", "curator"), workflowController.translateHandler);
apiRouter.post("/translate/rate", requireAuth, async (req, res, next) => {
  try {
    const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
    const { sourceLang, targetLang, sourceText, translatedText, matchType = "rag_llm", score } =
      (req.body ?? {}) as {
        sourceLang?: string;
        targetLang?: string;
        sourceText?: string;
        translatedText?: string;
        matchType?: string;
        score?: number;
      };

    const numScore = Number(score);
    if (!Number.isInteger(numScore) || numScore < 1 || numScore > 5) {
      res.status(400).json({ error: "INVALID_SCORE", message: "Nilai harus antara 1 sampai 5." });
      return;
    }
    if (!sourceText?.trim() || !translatedText?.trim()) {
      res.status(400).json({ error: "INVALID_INPUT", message: "Teks sumber dan hasil wajib ada." });
      return;
    }

    await query(
      `INSERT INTO translation_ratings (source_lang, target_lang, source_text, translated_text, match_type, score, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        (sourceLang ?? "tunjung").slice(0, 32),
        (targetLang ?? "id").slice(0, 32),
        sourceText.trim().slice(0, 1000),
        translatedText.trim().slice(0, 1000),
        matchType.slice(0, 32),
        numScore,
        authReq.user?.id ?? null,
      ]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Simpan perbaikan langsung dari `/dashboard/translate` sebagai entri `verified`
apiRouter.post(
  "/translate/verify-correction",
  requireAuth,
  requireRole("sudo", "admin", "curator"),
  async (req, res, next) => {
    try {
      const authReq = req as import("../middleware/auth.middleware.js").AuthenticatedRequest;
      const { sourceLang, targetLang, sourceText, correctedText } = (req.body ?? {}) as {
        sourceLang?: string;
        targetLang?: string;
        sourceText?: string;
        correctedText?: string;
      };

      const rawSrc = (sourceText ?? "").trim();
      const rawDst = (correctedText ?? "").trim();
      if (!rawSrc || !rawDst) {
        res.status(400).json({ error: "INVALID_INPUT", message: "Teks sumber dan hasil perbaikan wajib diisi." });
        return;
      }

      const isReverse = sourceLang === "id";
      const regionalLang = isReverse ? (targetLang || "tunjung") : (sourceLang || "tunjung");

      // Jika input & perbaikan sama-sama multi-baris dengan jumlah baris sama, simpan per baris
      const srcLines = rawSrc.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const dstLines = rawDst.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const pairs =
        srcLines.length > 1 && srcLines.length === dstLines.length && srcLines.length <= 30
          ? srcLines.map((s, i) => ({ s, d: dstLines[i] }))
          : [{ s: rawSrc, d: rawDst }];

      const { submitContribution, curateEntry } = await import("../services/contribution.service.js");
      const { normalizeText: normText } = await import("@dayak/shared");
      let savedCount = 0;
      let skippedCount = 0;

      for (const pair of pairs) {
        const regionalText = isReverse ? pair.d : pair.s;
        const indonesianText = isReverse ? pair.s : pair.d;

        // Hindari duplikat: lewati jika pasangan identik sudah ada & verified
        const dup = await query(
          `SELECT 1 FROM translation_entries
           WHERE status = 'verified'
             AND source_lang = $1
             AND target_lang = 'id'
             AND normalized_source_text = $2
             AND LOWER(TRIM(target_text)) = $3
           LIMIT 1`,
          [regionalLang, normText(regionalText), indonesianText.toLowerCase().trim()]
        );
        if (dup.rows.length > 0) {
          skippedCount++;
          continue;
        }

        const wordCount = indonesianText.split(/\s+/).filter(Boolean).length;
        const unitType = wordCount <= 1 ? "word" : wordCount <= 4 ? "phrase" : "sentence";

        const created = await submitContribution({
          promptId: null,
          userId: authReq.user!.id,
          sourceLang: regionalLang,
          targetLang: "id",
          sourceText: regionalText,
          targetText: indonesianText,
          unitType,
          dialect: null,
          register: "neutral",
          contributorKey: authReq.user!.id,
          contributorName: authReq.user!.name,
          contributorNote: "[Perbaikan Langsung Uji Penerjemah]",
        });

        await curateEntry({
          entryId: created.id,
          status: "verified",
          reviewerId: authReq.user!.id,
          reviewNote: "Disetujui langsung dari Uji Penerjemah",
        });
        savedCount++;
      }

      res.status(201).json({ data: { savedCount, skippedCount } });
    } catch (err) {
      next(err);
    }
  }
);

// --- Pengaturan Model AI Dinamis Multi-Provider (Khusus `sudo`) ---
apiRouter.get("/system/ai-settings", requireAuth, requireRole("sudo"), async (_req, res, next) => {
  try {
    const { getMaskedAiSettings } = await import("../services/settings.service.js");
    const settings = await getMaskedAiSettings();
    res.json({ data: settings });
  } catch (err) {
    next(err);
  }
});

apiRouter.patch("/system/ai-settings", requireAuth, requireRole("sudo"), async (req, res, next) => {
  try {
    const { updateAiSettings } = await import("../services/settings.service.js");
    const updated = await updateAiSettings(req.body ?? {});
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// --- Diagnostik & Tester Infrastruktur (Khusus `sudo`) ---
apiRouter.get("/system/diagnostics", requireAuth, requireRole("sudo"), async (_req, res, next) => {
  try {
    const { env } = await import("../config/env.js");
    const { pingRedis } = await import("../config/redis.js");
    const { generateEmbedding, pingGeminiGeneration } = await import("../services/gemini.service.js");
    const { getAiSettings } = await import("../services/settings.service.js");
    const aiSettings = await getAiSettings();

    // 1. Server Status
    const memMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
    const serverCheck = {
      status: "ok" as const,
      nodeVersion: process.version,
      nodeEnv: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: memMb,
    };

    // 2. PostgreSQL + Ekstensi (pgcrypto, vector, pg_trgm)
    let pgCheck: {
      status: "ok" | "error";
      latencyMs: number;
      version?: string;
      extensions: Record<string, boolean>;
      counts?: Record<string, number>;
      error?: string;
    };
    const pgStart = Date.now();
    try {
      const [verRes, extRes, countRes] = await Promise.all([
        query<{ version: string }>(`SELECT version()`),
        query<{ extname: string }>(
          `SELECT extname FROM pg_extension WHERE extname IN ('pgcrypto', 'vector', 'pg_trgm')`
        ),
        query<{
          languages: string;
          prompts: string;
          entries: string;
          users: string;
        }>(`
          SELECT
            (SELECT COUNT(*) FROM languages) AS languages,
            (SELECT COUNT(*) FROM prompt_items) AS prompts,
            (SELECT COUNT(*) FROM translation_entries) AS entries,
            (SELECT COUNT(*) FROM "user") AS users
        `),
      ]);
      const installed = new Set(extRes.rows.map((r) => r.extname));
      pgCheck = {
        status: "ok",
        latencyMs: Date.now() - pgStart,
        version: verRes.rows[0]?.version?.split(",")[0] ?? "PostgreSQL",
        extensions: {
          pgcrypto: installed.has("pgcrypto"),
          vector: installed.has("vector"),
          pg_trgm: installed.has("pg_trgm"),
        },
        counts: {
          languages: Number(countRes.rows[0]?.languages ?? 0),
          prompts: Number(countRes.rows[0]?.prompts ?? 0),
          entries: Number(countRes.rows[0]?.entries ?? 0),
          users: Number(countRes.rows[0]?.users ?? 0),
        },
      };
    } catch (err) {
      pgCheck = {
        status: "error",
        latencyMs: Date.now() - pgStart,
        extensions: { pgcrypto: false, vector: false, pg_trgm: false },
        error: (err as Error).message,
      };
    }

    // 3. Redis Cache
    const redisPing = await pingRedis();
    const redisCheck = {
      status: redisPing.connected ? ("ok" as const) : ("warn" as const),
      latencyMs: redisPing.latencyMs,
      detail: redisPing.detail,
    };

    // 4. AI Embedding (pgvector)
    let aiEmbedCheck: {
      status: "ok" | "warn" | "error";
      provider: string;
      model: string;
      latencyMs: number | null;
      dimensions?: number;
      detail: string;
    };
    if (!aiSettings.embeddingApiKey) {
      aiEmbedCheck = {
        status: "warn",
        provider: aiSettings.embeddingProvider,
        model: aiSettings.embeddingModel,
        latencyMs: null,
        detail: "API Key Embedding belum diatur (isi di Pengaturan AI atau .env).",
      };
    } else {
      const embStart = Date.now();
      try {
        const vec = await generateEmbedding("uji koneksi embedding sencarang");
        aiEmbedCheck = {
          status: vec && vec.length === env.EMBEDDING_DIMENSIONS ? "ok" : "warn",
          provider: aiSettings.embeddingProvider,
          model: aiSettings.embeddingModel,
          latencyMs: Date.now() - embStart,
          dimensions: vec?.length ?? 0,
          detail: `Berhasil membuat vektor (${vec?.length ?? 0} dimensi, target ${env.EMBEDDING_DIMENSIONS})`,
        };
      } catch (err) {
        aiEmbedCheck = {
          status: "error",
          provider: aiSettings.embeddingProvider,
          model: aiSettings.embeddingModel,
          latencyMs: Date.now() - embStart,
          detail: (err as Error).message,
        };
      }
    }

    // 5. AI Generatif (Penerjemah RAG)
    let aiGenCheck: {
      status: "ok" | "warn" | "error";
      provider: string;
      model: string;
      latencyMs: number | null;
      detail: string;
    };
    if (!aiSettings.generationApiKey) {
      aiGenCheck = {
        status: "warn",
        provider: aiSettings.generationProvider,
        model: aiSettings.generationModel,
        latencyMs: null,
        detail: "API Key Generatif belum diatur (isi di Pengaturan AI atau .env).",
      };
    } else {
      const genStart = Date.now();
      try {
        const reply = await pingGeminiGeneration();
        aiGenCheck = {
          status: "ok",
          provider: aiSettings.generationProvider,
          model: aiSettings.generationModel,
          latencyMs: Date.now() - genStart,
          detail: `Respons model: "${reply}"`,
        };
      } catch (err) {
        aiGenCheck = {
          status: "error",
          provider: aiSettings.generationProvider,
          model: aiSettings.generationModel,
          latencyMs: Date.now() - genStart,
          detail: (err as Error).message,
        };
      }
    }

    res.json({
      data: {
        checkedAt: new Date().toISOString(),
        server: serverCheck,
        postgres: pgCheck,
        redis: redisCheck,
        aiEmbedding: aiEmbedCheck,
        aiGeneration: aiGenCheck,
      },
    });
  } catch (err) {
    next(err);
  }
});

// --- Verifikasi Cloudflare Turnstile (untuk Login, Register, Kontribusi, Saran) ---
apiRouter.post("/turnstile/verify", async (req, res, next) => {
  try {
    const { token } = (req.body ?? {}) as { token?: string };
    const { verifyTurnstileToken } = await import("../services/turnstile.service.js");
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress;
    const check = await verifyTurnstileToken(token, ip);
    if (!check.ok) {
      res.status(400).json({ error: "TURNSTILE_FAILED", message: check.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Saran & Masukan Publik 1 Arah (`/api/feedback`) ---
apiRouter.post("/feedback", async (req, res, next) => {
  try {
    const {
      name,
      contact,
      category = "saran",
      message,
      website, // honeypot anti-bot
      turnstileToken,
    } = (req.body ?? {}) as {
      name?: string;
      contact?: string;
      category?: string;
      message?: string;
      website?: string;
      turnstileToken?: string;
    };

    // 1. Honeypot: jika terisi, abaikan diam-diam agar bot mengira berhasil
    if (website && website.trim().length > 0) {
      res.status(201).json({ ok: true });
      return;
    }

    // 2. Validasi isi pesan & kategori
    const cleanMsg = (message ?? "").trim();
    if (cleanMsg.length < 10) {
      res.status(400).json({
        error: "MESSAGE_TOO_SHORT",
        message: "Saran atau masukan minimal 10 karakter agar jelas dibaca.",
      });
      return;
    }
    if (cleanMsg.length > 2000) {
      res.status(400).json({
        error: "MESSAGE_TOO_LONG",
        message: "Pesan maksimal 2.000 karakter.",
      });
      return;
    }

    // 2b. Filter kata tidak sopan / kasar
    const { containsProfanity } = await import("../utils/profanity.js");
    if (containsProfanity(cleanMsg) || (name && containsProfanity(name))) {
      res.status(400).json({
        error: "INAPPROPRIATE_LANGUAGE",
        message: "Mohon gunakan bahasa yang sopan dan santun saat menyampaikan masukan.",
      });
      return;
    }

    const allowedCategories = new Set(["saran", "bug", "bahasa", "lainnya"]);
    const cleanCategory = allowedCategories.has(category) ? category : "saran";

    // 3. Verifikasi Cloudflare Turnstile (aktif otomatis bila TURNSTILE_SECRET_KEY diisi)
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.socket.remoteAddress ||
      "unknown";
    const { verifyTurnstileToken } = await import("../services/turnstile.service.js");
    const tsCheck = await verifyTurnstileToken(turnstileToken, ip);
    if (!tsCheck.ok) {
      res.status(400).json({ error: "TURNSTILE_FAILED", message: tsCheck.message });
      return;
    }

    // 4. Rate limit anti-spam berbasis hash IP: maks 3 kiriman per 10 menit
    const crypto = await import("node:crypto");
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    const recentRes = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM feedback_submissions
       WHERE ip_hash = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
      [ipHash]
    );
    if (Number(recentRes.rows[0]?.count ?? 0) >= 3) {
      res.status(429).json({
        error: "RATE_LIMITED",
        message: "Terlalu banyak kiriman dalam waktu singkat. Coba lagi beberapa menit lagi.",
      });
      return;
    }

    // 5. Deteksi user jika sedang login (opsional)
    let userId: string | null = null;
    try {
      const { fromNodeHeaders } = await import("better-auth/node");
      const { auth } = await import("../config/auth.js");
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      userId = session?.user?.id ?? null;
    } catch {
      userId = null;
    }

    const inserted = await query<{ id: string; created_at: string }>(
      `INSERT INTO feedback_submissions (name, contact, category, message, ip_hash, user_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, created_at`,
      [
        name?.trim().slice(0, 120) || null,
        contact?.trim().slice(0, 160) || null,
        cleanCategory,
        cleanMsg,
        ipHash,
        userId,
      ]
    );

    res.status(201).json({ data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

apiRouter.get(
  "/feedback",
  requireAuth,
  requireRole("sudo", "admin", "curator"),
  async (req, res, next) => {
    try {
      const status = String(req.query.status ?? "all");
      const limit = Math.min(Math.max(Number(req.query.limit ?? 30), 1), 100);
      const offset = Math.max(Number(req.query.offset ?? 0), 0);

      const whereClause =
        status === "new" || status === "read" || status === "archived" ? `WHERE f.status = $1` : "";
      const params: unknown[] = whereClause ? [status] : [];

      const [listRes, countRes, newCountRes] = await Promise.all([
        query(
          `SELECT f.id, f.name, f.contact, f.category, f.message, f.status, f.created_at,
                  u.name AS user_name, u.email AS user_email
           FROM feedback_submissions f
           LEFT JOIN "user" u ON u.id = f.user_id
           ${whereClause}
           ORDER BY f.created_at DESC
           LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset]
        ),
        query<{ total: string }>(
          `SELECT COUNT(*)::text AS total FROM feedback_submissions f ${whereClause}`,
          params
        ),
        query<{ total: string }>(
          `SELECT COUNT(*)::text AS total FROM feedback_submissions WHERE status = 'new'`
        ),
      ]);

      const total = Number(countRes.rows[0]?.total ?? 0);
      res.json({
        data: listRes.rows,
        total,
        newCount: Number(newCountRes.rows[0]?.total ?? 0),
        hasMore: offset + listRes.rows.length < total,
      });
    } catch (err) {
      next(err);
    }
  }
);

apiRouter.patch(
  "/feedback/:id",
  requireAuth,
  requireRole("sudo", "admin", "curator"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const { status } = (req.body ?? {}) as { status?: string };
      if (status !== "new" && status !== "read" && status !== "archived") {
        res.status(400).json({ error: "INVALID_STATUS", message: "Status tidak valid." });
        return;
      }
      const updated = await query(
        `UPDATE feedback_submissions SET status = $1 WHERE id = $2 RETURNING id, status`,
        [status, id]
      );
      if (updated.rows.length === 0) {
        res.status(404).json({ error: "NOT_FOUND", message: "Saran tidak ditemukan." });
        return;
      }
      res.json({ data: updated.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

apiRouter.delete(
  "/feedback/:id",
  requireAuth,
  requireRole("sudo", "admin"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      await query(`DELETE FROM feedback_submissions WHERE id = $1`, [id]);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);
