import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { CheckCircle2, Info, KeyRound, Link2, Unlink, User } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { runOAuthPopup } from "@/lib/oauth-popup";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmModal } from "@/components/ui/modal";
import { Alert, Badge, Input, Label } from "@/components/ui/primitives";
import kutaiBaratVillages from "@/data/kutai-barat-villages.json";

interface AccountInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  village: string | null;
  hasPassword: boolean;
  linkedProviders: string[];
}

/**
 * Halaman Atur Akun (`/dashboard/account`).
 * Memungkinkan setiap pengguna mengatur profil (nama, kampung, HP),
 * membuat atau mengubah kata sandi, serta menautkan / memutuskan akun OAuth Google.
 */
export function AccountSettingsPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [account, setAccount] = useState<AccountInfo | null>(null);

  const [name, setName] = useState("");
  const [village, setVillage] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [unlinkProvider, setUnlinkProvider] = useState<string | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAccount() {
    try {
      const res = await apiFetch<{ data: AccountInfo }>("/api/account");
      setAccount(res.data);
      setName(res.data.name);
      setVillage(res.data.village ?? "");
      setPhone(res.data.phone ?? "");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    if (user) loadAccount();
  }, [user]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat akun...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;

  const isGoogleLinked = account?.linkedProviders.includes("google") ?? false;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, village, phone }),
      });
      setNotice("Profil akun berhasil diperbarui.");
      await loadAccount();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/account/password", {
        method: "POST",
        body: JSON.stringify({
          ...(account?.hasPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setNotice(
        account?.hasPassword
          ? "Kata sandi berhasil diubah."
          : "Kata sandi lokal berhasil dibuat. Anda kini bisa masuk memakai email & sandi."
      );
      await loadAccount();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLinkGoogle() {
    setError(null);
    setNotice(null);
    const result = await runOAuthPopup(async (callbackURL) => {
      const { data, error: linkErr } = await authClient.linkSocial({
        provider: "google",
        callbackURL,
        errorCallbackURL: callbackURL,
        disableRedirect: true,
      });
      return {
        url: data?.url,
        error: linkErr?.message,
      };
    });

    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.completed) {
      setNotice("Akun Google berhasil ditautkan.");
      await loadAccount();
    }
  }

  async function handleConfirmUnlink() {
    if (!unlinkProvider) return;
    setUnlinking(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/account/oauth/${unlinkProvider}`, { method: "DELETE" });
      setUnlinkProvider(null);
      setNotice("Tautan akun Google berhasil diputuskan.");
      await loadAccount();
    } catch (err) {
      setError((err as Error).message);
      setUnlinkProvider(null);
    } finally {
      setUnlinking(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-normal tracking-tight">Atur Akun</h1>
        <p className="text-sm text-muted-foreground">
          Kelola informasi profil, kata sandi, dan tautan akun OAuth Anda.
        </p>
      </div>

      {notice && (
        <Alert className="flex items-center gap-2 border-primary/25 bg-secondary/60 text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{notice}</span>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}

      {/* 1. Profil Akun */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-medium">
          <User className="h-4 w-4 text-primary" />
          <span>Informasi Profil</span>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Nama Lengkap</Label>
              <Input
                id="acc-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-email">Email</Label>
              <Input id="acc-email" value={account?.email ?? user.email} disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-village">Asal Kampung</Label>
              <Combobox
                id="acc-village"
                value={village}
                onChange={setVillage}
                options={kutaiBaratVillages}
                placeholder="Pilih atau ketik Kampung, Kecamatan"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-phone">Nomor HP (Opsional)</Label>
              <Input
                id="acc-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" className="rounded-lg px-4" disabled={savingProfile}>
              {savingProfile ? "Menyimpan..." : "Simpan Profil"}
            </Button>
          </div>
        </form>
      </Card>

      {/* 2. Kata Sandi (Buat Baru / Ubah) */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>{account?.hasPassword ? "Ubah Kata Sandi" : "Buat Kata Sandi Lokal"}</span>
          </div>
          <Badge variant={account?.hasPassword ? "default" : "secondary"}>
            {account?.hasPassword ? "Aktif" : "Belum Diatur"}
          </Badge>
        </div>

        {!account?.hasPassword && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Akun Anda belum memiliki kata sandi lokal. Buat kata sandi agar tetap bisa masuk
              dengan email meski tautan Google dilepas.
            </span>
          </div>
        )}

        <form onSubmit={handleSavePassword} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {account?.hasPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-cur-pw">Kata Sandi Saat Ini</Label>
                <Input
                  id="acc-cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="acc-new-pw">Kata Sandi Baru (min. 8 karakter)</Label>
              <Input
                id="acc-new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" className="rounded-lg px-4" disabled={savingPassword}>
              {savingPassword
                ? "Menyimpan..."
                : account?.hasPassword
                  ? "Ubah Kata Sandi"
                  : "Buat Kata Sandi"}
            </Button>
          </div>
        </form>
      </Card>

      {/* 3. Tautan Akun OAuth */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-medium">
          <Link2 className="h-4 w-4 text-primary" />
          <span>Akun Terhubung (SSO)</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
          <div>
            <p className="text-sm font-medium text-foreground">Google</p>
            <p className="text-xs text-muted-foreground">
              {isGoogleLinked
                ? "Akun Google sudah tertaut dan dapat digunakan untuk masuk sekali klik."
                : "Tautkan akun Google agar Anda bisa masuk lebih cepat."}
            </p>
          </div>

          {isGoogleLinked ? (
            <div className="flex items-center gap-2">
              <Badge variant="default">Terhubung</Badge>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-lg text-destructive hover:text-destructive"
                disabled={!account?.hasPassword}
                title={
                  !account?.hasPassword
                    ? "Buat kata sandi lokal terlebih dahulu sebelum melepas Google"
                    : "Putuskan tautan Google"
                }
                onClick={() => setUnlinkProvider("google")}
              >
                <Unlink className="h-3.5 w-3.5" />
                Putuskan
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-lg"
              onClick={handleLinkGoogle}
            >
              <Link2 className="h-3.5 w-3.5" />
              Tautkan Google
            </Button>
          )}
        </div>
      </Card>

      <ConfirmModal
        open={Boolean(unlinkProvider)}
        title="Putuskan Tautan Google"
        message="Apakah Anda yakin ingin memutuskan tautan akun Google? Setelah diputus, Anda masuk menggunakan email dan kata sandi lokal."
        confirmLabel="Ya, Putuskan"
        loading={unlinking}
        onCancel={() => setUnlinkProvider(null)}
        onConfirm={handleConfirmUnlink}
      />
    </div>
  );
}
