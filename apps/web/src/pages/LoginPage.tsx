import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { UserRole } from "@dayak/shared";
import { authClient, signIn } from "@/lib/auth-client";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Input, Label } from "@/components/ui/primitives";

function getPostLoginPath(role: UserRole): string {
  return role === "contributor" ? "/contribute" : "/dashboard";
}

/**
 * Halaman Masuk (`/login`) terpisah dari halaman pendaftaran (`/register`).
 * - Kontributor diarahkan langsung ke `/contribute`.
 * - Kurator, Admin, & Super Admin diarahkan langsung ke `/dashboard`.
 */
export function LoginPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      window.location.replace(getPostLoginPath(user.role));
    }
  }, [authLoading, user]);

  async function redirectByRole() {
    try {
      const res = await apiFetch<{ data: { role: UserRole } }>("/api/me");
      window.location.assign(getPostLoginPath(res.data.role));
    } catch {
      window.location.assign("/dashboard");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error: authError } = await signIn.email({ email, password });
    if (authError) {
      setLoading(false);
      setError(authError.message || "Email atau kata sandi salah.");
      return;
    }
    await redirectByRole();
  }

  async function handleGoogleSso() {
    setError(null);
    const { error: ssoError } = await authClient.signIn.social({
      provider: "google",
      callbackURL: `${window.location.origin}/login`,
    });
    if (ssoError) {
      setError(
        ssoError.message ||
          "SSO Google belum diaktifkan di server (isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di apps/api/.env)."
      );
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center py-6">
      <SurfacePanel className="p-6 sm:p-8">
        <div className="space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Masuk ke Akun</h1>
            <p className="text-sm text-muted-foreground">
              Masuk untuk mulai berkontribusi atau mengelola arsip bahasa.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Kata Sandi</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
            </div>

            <Button type="submit" className="h-10 w-full rounded-xl" disabled={loading}>
              {loading ? "Memproses..." : "Masuk"}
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
            className="h-10 w-full rounded-xl"
            onClick={handleGoogleSso}
          >
            Lanjutkan dengan Google
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            Belum punya akun?{" "}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Daftar di sini
            </Link>
          </p>
        </div>
      </SurfacePanel>
    </div>
  );
}
