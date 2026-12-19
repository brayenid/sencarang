import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { UserRole } from "@dayak/shared";
import { authClient, signUp } from "@/lib/auth-client";
import { runOAuthPopup } from "@/lib/oauth-popup";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Input, Label } from "@/components/ui/primitives";
import { isTurnstileEnabled, TurnstileWidget } from "@/components/ui/turnstile";
import kutaiBaratVillages from "@/data/kutai-barat-villages.json";

function getPostLoginPath(role: UserRole): string {
  return role === "contributor" ? "/contribute" : "/dashboard";
}

/**
 * Halaman Pendaftaran Relawan (`/register`).
 * Dilengkapi kolom Nama Lengkap, Email, Asal Kampung, Nomor HP (opsional), dan Kata Sandi.
 */
export function RegisterPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [village, setVillage] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);

  useEffect(() => {
    if (!authLoading && user) {
      window.location.replace(getPostLoginPath(user.role));
    }
  }, [authLoading, user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (isTurnstileEnabled) {
      if (!turnstileToken) {
        setLoading(false);
        setError("Tunggu verifikasi keamanan selesai terlebih dahulu.");
        return;
      }
      try {
        await apiFetch("/api/turnstile/verify", {
          method: "POST",
          body: JSON.stringify({ token: turnstileToken }),
        });
      } catch (err) {
        setLoading(false);
        setTurnstileReset((k) => k + 1);
        setError((err as Error).message);
        return;
      }
    }

    const payload = {
      name: name.trim(),
      email: email.trim(),
      password,
      village: village.trim(),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
    };

    const { error: signUpError } = await signUp.email(payload as Parameters<typeof signUp.email>[0]);
    if (signUpError) {
      setLoading(false);
      setError(signUpError.message || "Pendaftaran gagal. Pastikan email belum terdaftar.");
      return;
    }

    try {
      const res = await apiFetch<{ data: { role: UserRole } }>("/api/me");
      window.location.assign(getPostLoginPath(res.data.role));
    } catch {
      window.location.assign("/contribute");
    }
  }

  async function handleGoogleSso() {
    setError(null);
    const result = await runOAuthPopup(async (callbackURL) => {
      const { data, error: ssoError } = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL: callbackURL,
        disableRedirect: true,
      });
      return {
        url: data?.url,
        error: ssoError?.message,
      };
    });

    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.completed) {
      try {
        const res = await apiFetch<{ data: { role: UserRole } }>("/api/me");
        window.location.assign(getPostLoginPath(res.data.role));
      } catch {
        window.location.assign("/contribute");
      }
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-lg flex-col justify-center py-6">
      <SurfacePanel className="p-6 sm:p-8">
        <div className="space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Daftar Akun Relawan
            </h1>
            <p className="text-sm text-muted-foreground">
              Buat akun agar setiap padanan bahasa yang Anda kirim tercatat rapi.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Nama Lengkap</Label>
                <Input
                  id="reg-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-village">Asal Kampung</Label>
                <Combobox
                  id="reg-village"
                  required
                  value={village}
                  onChange={setVillage}
                  options={kutaiBaratVillages}
                  placeholder="Pilih atau ketik Kampung, Kecamatan"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-email">Email</Label>
                <Input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-phone">Nomor HP (Opsional)</Label>
                <Input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 0812xxxxxxxx"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Kata Sandi</Label>
              <Input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
            </div>

            <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileReset} />

            <Button type="submit" className="h-10 w-full rounded-xl" disabled={loading}>
              {loading ? "Memproses..." : "Daftar & Mulai Berkontribusi"}
            </Button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-card px-2 text-muted-foreground">atau</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="h-10 w-full gap-2.5 rounded-xl"
            onClick={handleGoogleSso}
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Lanjutkan dengan Google
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            Sudah punya akun?{" "}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </SurfacePanel>
    </div>
  );
}
