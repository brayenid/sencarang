import { env } from "../config/env.js";

/**
 * Verifikasi token Cloudflare Turnstile ke API siteverify.
 * - Jika `TURNSTILE_SECRET_KEY` belum diisi, verifikasi dilewati (graceful) agar dev/staging tetap lancar.
 * - Jika sudah diisi, token wajib valid agar spam/bot ditolak.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp?: string
): Promise<{ ok: boolean; message?: string }> {
  if (!env.TURNSTILE_SECRET_KEY) {
    return { ok: true };
  }

  if (!token || typeof token !== "string" || !token.trim()) {
    return {
      ok: false,
      message: "Verifikasi keamanan (Cloudflare Turnstile) belum selesai. Silakan coba lagi.",
    };
  }

  try {
    const body = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token.trim(),
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });

    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const data = (await resp.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) {
      return {
        ok: false,
        message: "Verifikasi keamanan gagal atau kedaluwarsa. Muat ulang dan coba lagi.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "Gagal menghubungi layanan verifikasi keamanan. Coba beberapa saat lagi.",
    };
  }
}
