import { useEffect, useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { isTurnstileEnabled, TurnstileWidget } from "@/components/ui/turnstile";
import { toast } from "@/components/ui/toast";

const CATEGORIES = [
  { value: "saran", label: "Saran & Ide" },
  { value: "bahasa", label: "Usulan Bahasa / Dialek" },
  { value: "bug", label: "Laporan Kendala" },
  { value: "lainnya", label: "Lainnya" },
] as const;

/**
 * Halaman Saran & Masukan Publik 1 Arah (`/feedback`).
 * Terbuka untuk umum (tanpa wajib login), dilindungi honeypot, rate-limit IP,
 * dan Cloudflare Turnstile (non-intrusive).
 */
export function FeedbackPage() {
  const { user } = useCurrentUser();
  const [category, setCategory] = useState<string>("saran");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot tersembunyi
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);

  // Jika pengguna sudah login, otomatis isi nama & email terkait
  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.name || "");
      setContact((prev) => prev || user.email || "");
    }
  }, [user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 10) {
      toast.error("Tulis masukan minimal 10 karakter agar jelas dibaca.");
      return;
    }
    if (isTurnstileEnabled && !turnstileToken) {
      toast.error("Tunggu verifikasi keamanan selesai terlebih dahulu.");
      return;
    }

    setLoading(true);
    try {
      await apiFetch("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          category,
          name: name.trim() || user?.name || undefined,
          contact: contact.trim() || user?.email || undefined,
          message: message.trim(),
          website,
          turnstileToken: turnstileToken ?? undefined,
        }),
      });
      toast.success("Terima kasih! Masukan Anda berhasil dikirim.");
      setMessage("");
      setTurnstileReset((k) => k + 1);
    } catch (err) {
      toast.error((err as Error).message);
      setTurnstileReset((k) => k + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 py-4 sm:py-8">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>Saran &amp; Masukan</span>
        </div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Bantu kami membuat Sencarang lebih baik
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Punya ide fitur, koreksi bahasa, atau menemukan kendala? Kirim masukan 1 arah langsung ke
          tim pengelola. Identitas bersifat opsional.
        </p>
      </div>

      <SurfacePanel className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Honeypot tersembunyi untuk menjebak bot spam */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="fb-website">Website</label>
            <input
              id="fb-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fb-category" className="text-xs">
              Kategori
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    category === c.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fb-name" className="text-xs">
                Nama (Opsional)
              </Label>
              <Input
                id="fb-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap atau panggilan"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fb-contact" className="text-xs">
                Email / No. HP (Opsional)
              </Label>
              <Input
                id="fb-contact"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Email atau nomor WhatsApp"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fb-message" className="text-xs">
              Saran atau Masukan
            </Label>
            <Textarea
              id="fb-message"
              required
              minLength={10}
              maxLength={2000}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Tulis saran, masukan, atau hal yang ingin disampaikan..."
              className="resize-y text-sm"
            />
            <p className="text-right text-[11px] tabular-nums text-muted-foreground">
              {message.length}/2000
            </p>
          </div>

          <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileReset} />

          <div className="flex justify-end pt-1">
            <Button type="submit" className="h-10 w-full rounded-xl px-6 sm:w-auto" disabled={loading}>
              <Send className="h-4 w-4" />
              {loading ? "Mengirim..." : "Kirim Masukan"}
            </Button>
          </div>
        </form>
      </SurfacePanel>
    </div>
  );
}
