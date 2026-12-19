import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

/**
 * Middleware penanganan error terpusat untuk Express.
 * Mengubah error validasi Zod menjadi 400 yang mudah dibaca dan mencatat error tak terduga.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "Data yang dikirim tidak valid.",
      details: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
    return;
  }

  console.error("[API ERROR]", err);
  res.status(500).json({
    error: "INTERNAL_SERVER_ERROR",
    message: "Terjadi kesalahan pada server.",
  });
}
