import { useEffect } from "react";
import { OAUTH_CALLBACK_MESSAGE } from "@/lib/oauth-popup";

/**
 * Halaman penerima callback OAuth di dalam popup window (`/auth/callback`).
 * Mengirim sinyal selesai ke window utama lalu menutup popup secara otomatis.
 */
export function OAuthCallbackPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error_description") || params.get("error") || undefined;

    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(
        { type: OAUTH_CALLBACK_MESSAGE, error },
        window.location.origin
      );
      window.close();
    } else {
      window.location.replace(error ? `/login?error=${encodeURIComponent(error)}` : "/login");
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
      <p className="text-sm text-muted-foreground">
        Autentikasi selesai. Jendela ini akan tertutup otomatis...
      </p>
    </div>
  );
}
