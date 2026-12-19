import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import type { UserRole } from "@dayak/shared";
import { auth } from "../config/auth.js";
import { query } from "../config/db.js";

/**
 * Memperluas tipe Express Request agar membawa informasi user + role RBAC dari Better Auth & DB.
 */
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
  };
}

/**
 * Helper internal: mengambil sesi Better Auth dan membaca `role` terbaru langsung dari tabel `"user"`
 * agar perubahan role oleh `sudo` langsung berlaku tanpa perlu menunggu sesi kadaluarsa.
 */
async function resolveSessionUser(req: Request): Promise<AuthenticatedRequest["user"] | undefined> {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });
  if (!session?.user) return undefined;

  const roleRes = await query<{ role: UserRole }>(`SELECT "role" FROM "user" WHERE "id" = $1`, [
    session.user.id,
  ]);
  const role: UserRole = roleRes.rows[0]?.role ?? "contributor";

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role,
  };
}

/**
 * Middleware opsional: menempelkan `req.user` jika pengguna sedang login, tanpa memblokir akses publik.
 * Dipakai pada `/api/contributions` agar kontribusi dari akun yang login otomatis tercatat `user_id`-nya.
 */
export async function attachOptionalUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.user = await resolveSessionUser(req);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware proteksi rute: wajib login.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Akses ditolak. Silakan login terlebih dahulu.",
      });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware RBAC: membatasi rute hanya untuk role tertentu (`sudo`, `curator`, `contributor`).
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: `Akses ditolak. Role Anda (${req.user.role}) tidak memiliki izin untuk aksi ini.`,
      });
      return;
    }
    next();
  };
}
