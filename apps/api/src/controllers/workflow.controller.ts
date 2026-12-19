import type { NextFunction, Request, Response } from "express";
import {
  CurateEntrySchema,
  SkipPromptSchema,
  SubmitContributionSchema,
  TranslateRequestSchema,
} from "@dayak/shared";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";
import * as promptService from "../services/prompt.service.js";
import * as contributionService from "../services/contribution.service.js";
import * as ragService from "../services/rag.service.js";

/** Mengambil 1 soal berikutnya untuk kontributor (anti-jenuh & anti-pengulangan). */
export async function getNextPromptHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const langCode = String(req.query.langCode || "tunjung");
    const contributorKey = String(req.query.contributorKey || "");
    const category = req.query.category ? String(req.query.category) : undefined;

    if (!contributorKey) {
      res.status(400).json({
        error: "MISSING_CONTRIBUTOR_KEY",
        message: "Parameter contributorKey wajib disertakan.",
      });
      return;
    }

    const prompt = await promptService.getNextPrompt({ langCode, contributorKey, category });
    res.json({ data: prompt });
  } catch (err) {
    next(err);
  }
}

/** Mencatat skip soal oleh kontributor. */
export async function skipPromptHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const body = SkipPromptSchema.parse(req.body);
    await promptService.skipPrompt(body);
    res.status(200).json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** Menerima kontribusi dari akun yang sudah login (status awal wajib `pending`). */
export async function submitContributionHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const body = SubmitContributionSchema.parse(req.body);
    const created = await contributionService.submitContribution({
      ...body,
      userId: req.user!.id,
      contributorKey: req.user!.id,
      contributorName: req.user!.name,
    });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
}

/** Mengambil antrean kurasi terpaginasi (terproteksi login). */
export async function listCurationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status && req.query.status !== "all" ? String(req.query.status) : undefined;
    const unitType =
      req.query.unitType && req.query.unitType !== "all" ? String(req.query.unitType) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const sort = req.query.sort ? String(req.query.sort) : "newest";
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const result = await contributionService.listCurationQueue({
      status,
      unitType,
      search,
      sort,
      limit,
      offset,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/** Memverifikasi atau menolak entri kontribusi (terproteksi login). */
export async function curateEntryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const entryId = String(req.params.id);
    const body = CurateEntrySchema.parse(req.body);
    const updated = await contributionService.curateEntry({
      entryId,
      status: body.status,
      reviewerId: req.user!.id,
      reviewNote: body.reviewNote,
    });
    if (!updated) {
      res.status(404).json({ error: "NOT_FOUND", message: "Entri tidak ditemukan." });
      return;
    }
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

/** Menjalankan penerjemahan RAG internal (terproteksi login). */
export async function translateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const body = TranslateRequestSchema.parse(req.body);
    const result = await ragService.translateWithRag(body);
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}
