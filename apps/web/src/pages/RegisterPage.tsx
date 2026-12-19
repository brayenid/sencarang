import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { UserRole } from "@dayak/shared";
import { authClient, signUp } from "@/lib/auth-client";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Input, Label } from "@/components/ui/primitives";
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

  useEffect(() => {
    if (!authLoading && user) {
      window.location.replace(getPostLoginPath(user.role));
    }
  }, [authLoading, user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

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
            className="h-10 w-full rounded-xl"
            onClick={handleGoogleSso}
          >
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
