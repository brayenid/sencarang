import type { NextFunction, Response } from "express";
import {
  CreatePromptSchema,
  CreateUserSchema,
  UpdateEntrySchema,
  UpdatePromptSchema,
  UpdateUserRoleSchema,
} from "@dayak/shared";
import { auth } from "../config/auth.js";
import { query } from "../config/db.js";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";
import * as dashboardService from "../services/dashboard.service.js";
import * as contributionService from "../services/contribution.service.js";

function parsePagination(queryObj: Record<string, unknown>) {
  const limit = Math.min(Math.max(Number(queryObj.limit) || 20, 1), 100);
  const offset = Math.max(Number(queryObj.offset) || 0, 0);
  return { limit, offset };
}

/** Mengembalikan profil + role pengguna yang sedang login. */
export async function getMeHandler(req: AuthenticatedRequest, res: Response) {
  res.json({ data: req.user });
}

/** Mengembalikan ringkasan metrik dashboard. */
export async function getSummaryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const summary = await dashboardService.getDashboardSummary(req.user!.id);
    res.json({ data: summary });
  } catch (err) {
    next(err);
  }
}

/** Mengembalikan riwayat kontribusi (`sudo` & `admin` melihat seluruh kontribusi, role lain hanya miliknya). */
export async function getMyContributionsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { limit, offset } = parsePagination(req.query);
    const status = req.query.status && req.query.status !== "all" ? String(req.query.status) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const canSeeAll = req.user!.role === "sudo" || req.user!.role === "admin";
    const result = await contributionService.listMyContributions({
      userId: canSeeAll ? null : req.user!.id,
      status,
      search,
      limit,
      offset,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Mengembalikan daftar pengguna & role terpaginasi (khusus sudo). */
export async function listUsersHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { limit, offset } = parsePagination(req.query);
    const search = req.query.search ? String(req.query.search) : undefined;
    const role = req.query.role && req.query.role !== "all" ? String(req.query.role) : undefined;
    const result = await dashboardService.listUsers({ search, role, limit, offset });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Membuat akun pengguna baru dari dashboard (`sudo` bisa semua role, `admin` kecuali `sudo`). */
export async function createUserHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const body = CreateUserSchema.parse(req.body);
    if (req.user!.role === "admin" && body.role === "sudo") {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Admin tidak diizinkan membuat akun dengan role superadmin (sudo).",
      });
      return;
    }

    const existing = await query(`SELECT "id" FROM "user" WHERE email = $1`, [body.email]);
    if ((existing.rowCount ?? 0) > 0) {
      res.status(409).json({ error: "EMAIL_EXISTS", message: "Email sudah terdaftar." });
      return;
    }

    await auth.api.signUpEmail({
      body: {
        name: body.name,
        email: body.email,
        password: body.password,
      },
    });

    const updated = await query(
      `UPDATE "user" SET "role" = $2, "updatedAt" = NOW() WHERE email = $1 RETURNING "id", "name", "email", "role", "createdAt"`,
      [body.email, body.role]
    );

    res.status(201).json({ data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

/** Mengubah role pengguna (`sudo` bisa semua, `admin` dilarang menyentuh atau membuat `sudo`). */
export async function updateUserRoleHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const targetUserId = String(req.params.id);
    const body = UpdateUserRoleSchema.parse(req.body);

    const targetRes = await query<{ role: string }>(`SELECT "role" FROM "user" WHERE "id" = $1`, [
      targetUserId,
    ]);
    const targetRole = targetRes.rows[0]?.role;
    if (!targetRole) {
      res.status(404).json({ error: "NOT_FOUND", message: "Pengguna tidak ditemukan." });
      return;
    }

    if (req.user!.role === "admin" && (targetRole === "sudo" || body.role === "sudo")) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Admin tidak dapat mengelola akun superadmin (sudo).",
      });
      return;
    }

    const updated = await dashboardService.updateUserRole(targetUserId, body.role);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

/** Mengambil daftar Bank Soal terpaginasi untuk dashboard (curator & sudo). */
export async function listPromptsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { limit, offset } = parsePagination(req.query);
    const search = req.query.search ? String(req.query.search) : undefined;
    const category =
      req.query.category && req.query.category !== "all" ? String(req.query.category) : undefined;
    const unitType =
      req.query.unitType && req.query.unitType !== "all" ? String(req.query.unitType) : undefined;
    const result = await dashboardService.listPrompts({
      search,
      category,
      unitType,
      limit,
      offset,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Menambahkan soal baru dengan cek anti-duplikasi (curator & sudo). */
export async function createPromptHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const body = CreatePromptSchema.parse(req.body);
    const result = await dashboardService.createPrompt(body);
    if (result.duplicate) {
      res.status(409).json({
        error: "DUPLICATE_PROMPT",
        message: "Soal dengan teks ter-normalisasi yang sama sudah ada di Bank Soal.",
        data: result.item,
      });
      return;
    }
    res.status(201).json({ data: result.item });
  } catch (err) {
    next(err);
  }
}

/** Memperbarui soal secara lengkap di Bank Soal (curator & sudo). */
export async function updatePromptHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const body = UpdatePromptSchema.parse(req.body);
    const updated = await dashboardService.updatePrompt(id, body);
    if (!updated) {
      res.status(404).json({ error: "NOT_FOUND", message: "Soal tidak ditemukan." });
      return;
    }
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

/** Menghapus soal dari Bank Soal (curator & sudo). */
export async function deletePromptHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const deleted = await dashboardService.deletePrompt(id);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND", message: "Soal tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Mengambil detail soal, padanan bahasa daerah terhubung, dan kata/frasa terkait. */
export async function getPromptRelationsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const result = await dashboardService.getPromptRelations(id);
    if (!result) {
      res.status(404).json({ error: "NOT_FOUND", message: "Soal tidak ditemukan." });
      return;
    }
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

/** Menghapus bahasa dari master `languages` (khusus sudo). */
export async function deleteLanguageHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const code = String(req.params.code);
    if (code === "id") {
      res.status(400).json({ error: "PROTECTED", message: "Bahasa rujukan 'id' tidak dapat dihapus." });
      return;
    }
    const deleted = await dashboardService.deleteLanguage(code);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND", message: "Bahasa tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Mengedit isi entri terjemahan oleh kurator/sudo. */
export async function updateEntryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const body = UpdateEntrySchema.parse(req.body);
    const updated = await contributionService.updateEntry(id, body);
    if (!updated) {
      res.status(404).json({ error: "NOT_FOUND", message: "Entri tidak ditemukan." });
      return;
    }
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

/** Menghapus entri terjemahan secara permanen (curator & sudo). */
export async function deleteEntryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const deleted = await contributionService.deleteEntry(id);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND", message: "Entri tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Edit entri milik sendiri selama masih `pending` (atau bebas jika `sudo`). */
export async function updateOwnEntryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const body = UpdateEntrySchema.parse(req.body);
    const updated =
      req.user!.role === "sudo"
        ? await contributionService.updateEntry(id, body)
        : await contributionService.updateOwnPendingEntry(id, req.user!.id, body);
    if (!updated) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Entri tidak ditemukan atau sudah tidak berstatus pending.",
      });
      return;
    }
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

/** Hapus entri milik sendiri selama masih `pending` (atau bebas jika `sudo`). */
export async function deleteOwnEntryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const deleted =
      req.user!.role === "sudo"
        ? await contributionService.deleteEntry(id)
        : await contributionService.deleteOwnPendingEntry(id, req.user!.id);
    if (!deleted) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Entri tidak ditemukan atau sudah tidak berstatus pending.",
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Menghapus pengguna (`sudo` bisa semua kecuali diri sendiri; `admin` tidak bisa menghapus `sudo`). */
export async function deleteUserHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const targetId = String(req.params.id);
    if (targetId === req.user!.id) {
      res.status(400).json({ error: "SELF_DELETE", message: "Tidak dapat menghapus akun sendiri." });
      return;
    }

    const targetRes = await query<{ role: string }>(`SELECT "role" FROM "user" WHERE "id" = $1`, [
      targetId,
    ]);
    const targetRole = targetRes.rows[0]?.role;
    if (!targetRole) {
      res.status(404).json({ error: "NOT_FOUND", message: "Pengguna tidak ditemukan." });
      return;
    }

    if (req.user!.role === "admin" && targetRole === "sudo") {
      res.status(403).json({
        error: "FORBIDDEN",
        message: "Admin tidak dapat menghapus akun superadmin (sudo).",
      });
      return;
    }

    await dashboardService.deleteUser(targetId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Mengembalikan daftar kontributor diurutkan berdasarkan jumlah kontribusi terbanyak. */
export async function listContributorsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { limit, offset } = parsePagination(req.query);
    const search = req.query.search ? String(req.query.search) : undefined;
    const result = await dashboardService.listContributors({ search, limit, offset });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Mengembalikan profil & ringkasan kontribusi satu kontributor. */
export async function getContributorProfileHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const profile = await dashboardService.getContributorProfile(id);
    if (!profile) {
      res.status(404).json({ error: "NOT_FOUND", message: "Kontributor tidak ditemukan." });
      return;
    }
    res.json({ data: profile });
  } catch (err) {
    next(err);
  }
}

/** Mengembalikan daftar kontribusi milik kontributor tertentu (terpaginasi Load More). */
export async function listContributorEntriesHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const id = String(req.params.id);
    const { limit, offset } = parsePagination(req.query);
    const status = req.query.status && req.query.status !== "all" ? String(req.query.status) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const result = await contributionService.listMyContributions({
      userId: id,
      status,
      search,
      limit,
      offset,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Export korpus `verified` ke format JSON atau CSV (khusus `sudo`). */
export async function exportCorpusHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const format = String(req.query.format || "json").toLowerCase();
    const rows = await contributionService.exportVerifiedCorpus();

    if (format === "csv") {
      const header = ["id", "source_lang", "target_lang", "source_text", "target_text", "dialect", "contributor_name", "reviewer_name", "reviewed_at"];
      const escapeCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
      const lines = [
        header.join(","),
        ...rows.map((r) =>
          [
            r.id,
            r.source_lang,
            r.target_lang,
            r.source_text,
            r.target_text,
            r.dialect,
            r.contributor_name || r.contributor_key,
            r.reviewer_name,
            r.reviewed_at,
          ]
            .map(escapeCsv)
            .join(",")
        ),
      ];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="korpus-verified.csv"');
      res.send(lines.join("\n"));
      return;
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="korpus-verified.json"');
    res.json({ exportedAt: new Date().toISOString(), count: rows.length, data: rows });
  } catch (err) {
    next(err);
  }
}
