/**
 * Helper untuk menjalankan alur OAuth (Login / Tautkan Akun) di dalam popup window kecil
 * agar halaman utama tidak berpindah.
 *
 * Popup dibuka secara sinkron saat klik agar tidak diblokir oleh popup blocker browser,
 * lalu diarahkan ke URL OAuth dari Better Auth (`disableRedirect: true`).
 */
export const OAUTH_CALLBACK_MESSAGE = "sencarang:oauth-complete";

export interface OAuthPopupResult {
  completed: boolean;
  error?: string;
}

export async function runOAuthPopup(
  fetchAuthUrl: (callbackURL: string) => Promise<{ url?: string; error?: string }>
): Promise<OAuthPopupResult> {
  const width = 500;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

  // Buka popup secara sinkron di dalam event klik agar tidak kena popup blocker
  const popup = window.open(
    "",
    "sencarang_oauth_popup",
    `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`
  );

  const callbackURL = `${window.location.origin}/auth/callback`;

  // Jika popup diblokir browser, fallback ke redirect biasa
  if (!popup) {
    const res = await fetchAuthUrl(window.location.href);
    if (res.error) return { completed: false, error: res.error };
    if (res.url) {
      window.location.assign(res.url);
    }
    return { completed: false };
  }

  popup.document.title = "Menghubungkan ke Google...";
  popup.document.body.innerHTML =
    '<div style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;color:#475569;font-size:14px;">Menghubungkan ke Google...</div>';

  const res = await fetchAuthUrl(callbackURL);
  if (res.error || !res.url) {
    popup.close();
    return { completed: false, error: res.error || "Gagal memulai proses autentikasi Google." };
  }

  popup.location.href = res.url;

  return new Promise<OAuthPopupResult>((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener("message", handleMessage);
      window.clearInterval(pollTimer);
    };

    const finish = (result: OAuthPopupResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!event.data || event.data.type !== OAUTH_CALLBACK_MESSAGE) return;
      finish({ completed: !event.data.error, error: event.data.error });
    };

    window.addEventListener("message", handleMessage);

    // Pantau jika pengguna menutup popup secara manual
    const pollTimer = window.setInterval(() => {
      if (popup.closed) {
        finish({ completed: false });
      }
    }, 400);
  });
}
