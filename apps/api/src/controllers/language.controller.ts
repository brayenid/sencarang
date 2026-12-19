import type { NextFunction, Request, Response } from "express";
import { CreateLanguageSchema, UpdateLanguageSchema } from "@dayak/shared";
import * as languageService from "../services/language.service.js";

/** Mengembalikan daftar bahasa dari tabel `languages`. */
export async function getLanguages(req: Request, res: Response, next: NextFunction) {
  try {
    const onlyActive = req.query.active === "true";
    const languages = await languageService.listLanguages(onlyActive);
    res.json({ data: languages });
  } catch (err) {
    next(err);
  }
}

/** Menambahkan bahasa baru (terproteksi login). */
export async function postLanguage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = CreateLanguageSchema.parse(req.body);
    const created = await languageService.createLanguage(body);
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
}

/** Mengubah nama tampilan atau status bahasa tanpa mengubah `code` (terproteksi login). */
export async function patchLanguage(req: Request, res: Response, next: NextFunction) {
  try {
    const code = String(req.params.code);
    const body = UpdateLanguageSchema.parse(req.body);
    const updated = await languageService.updateLanguage(code, body);
    if (!updated) {
      res.status(404).json({ error: "NOT_FOUND", message: "Bahasa tidak ditemukan." });
      return;
    }
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}
