import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";

interface PublicStats {
  totalPrompts: number;
  totalContributions: number;
  verifiedContributions: number;
  totalContributors: number;
}

/**
 * Halaman Utama (`/`) bergaya modern SaaS (terinspirasi Sumopod):
 * - Hero terpusat dengan ruang napas lega, tipografi bersih, dan CTA tegas
 * - Panel showcase progres data real-time bergaya product-frame di bawah hero
 * - Bagian "Mengapa Ini Ada?" dan "Langkah Mudah Kontribusi" yang lapang di bawahnya
 */
export function LandingPage() {
  const { user } = useCurrentUser();
  const [stats, setStats] = useState<PublicStats | null>(null);

  useEffect(() => {
    apiFetch<{ data: PublicStats }>("/api/stats/public")
      .then((res) => setStats(res.data))
      .catch(() => {});
  }, []);

  const targetCount = stats?.totalPrompts || 200;
  const verifiedPct = stats
    ? Math.min(100, Math.round((stats.verifiedContributions / Math.max(targetCount, 1)) * 100))
    : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-12 py-6 sm:py-12">
      {/* 1. Centered Hero Section (Sumopod-style spaciousness & clarity) */}
      <section className="mx-auto max-w-3xl text-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-border bg-muted/70 px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
          <svg
            className="h-5 w-5 shrink-0 drop-shadow-sm"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tr-back" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <linearGradient id="tr-front" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff5757" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
            </defs>
            {/* Kartu belakang 3D */}
            <rect x="9" y="8" width="13" height="13" rx="3.2" fill="url(#tr-back)" />
            <path
              d="M13 13.5h5m-2.5-1.5v1.5m-1.5 0c.3 1.7 1.4 3.1 3.2 4m-3.2 0c1.2-.7 2.2-1.8 2.8-3.2"
              stroke="#ffffff"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Kartu depan 3D */}
            <rect
              x="2"
              y="3"
              width="13"
              height="13"
              rx="3.2"
              fill="url(#tr-front)"
              stroke="#ffffff"
              strokeWidth="0.9"
            />
            <path
              d="M6.2 12.2 8.5 6.8l2.3 5.4M7 10.6h3"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Fokus saat ini: Bahasa Tunjung</span>
        </div>

        <h1 className="mt-6 text-4xl font-medium leading-[1.12] tracking-tight text-foreground sm:text-5xl">
          Mari sempekat mencatat bahasa kita
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Ruang kolaborasi terbuka untuk mencatat padanan kata, frasa, dan kalimat dalam Arsip
          sarang taai ke Bahasa Indonesia. Setiap kiriman ditinjau kurator agar tersimpan rapi
          sebagai arsip bersama.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-11 w-full rounded-xl px-7 font-medium sm:w-auto">
            <Link to="/contribute">
              Mulai Berkontribusi
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="h-11 w-full rounded-xl bg-card px-7 font-medium sm:w-auto"
          >
            <Link to={user ? "/dashboard" : "/login"}>
              {user ? "Buka Dashboard" : "Masuk / Daftar Akun"}
            </Link>
          </Button>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Fitur penerjemahan belum dibuka karena masih dalam proses pengumpulan dan pemeriksaan
          data.
        </p>
      </section>

      {/* 2. Product-Frame Live Progress Showcase */}
      <section className="overflow-hidden rounded-2xl border bg-card shadow-[0_8px_30px_-12px_rgba(20,40,91,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span className="text-xs font-medium text-foreground">
              Progres Pengumpulan Data Terkini
            </span>
          </div>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {stats
              ? `${verifiedPct}% dari target awal ${targetCount} kata/kalimat`
              : "Memuat progres..."}
          </span>
        </div>

        <div className="p-6 sm:p-8">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
              style={{
                width: `${Math.max(verifiedPct, stats && stats.totalContributions > 0 ? 4 : 0)}%`,
              }}
            />
          </div>

          <dl className="mt-7 grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-0 sm:divide-x">
            <div className="sm:pr-6">
              <dt className="text-xs text-muted-foreground">Padanan Masuk</dt>
              <dd className="mt-1.5 text-3xl font-semibold tabular-nums text-foreground">
                {stats ? stats.totalContributions : "-"}
              </dd>
            </div>
            <div className="sm:px-6">
              <dt className="text-xs text-muted-foreground">Sudah Disetujui</dt>
              <dd className="mt-1.5 text-3xl font-semibold tabular-nums text-primary">
                {stats ? stats.verifiedContributions : "-"}
              </dd>
            </div>
            <div className="sm:px-6">
              <dt className="text-xs text-muted-foreground">Daftar Kata Awal</dt>
              <dd className="mt-1.5 text-3xl font-semibold tabular-nums text-foreground">
                {stats ? stats.totalPrompts : "-"}
              </dd>
            </div>
            <div className="sm:pl-6">
              <dt className="text-xs text-muted-foreground">Relawan Terlibat</dt>
              <dd className="mt-1.5 text-3xl font-semibold tabular-nums text-foreground">
                {stats ? stats.totalContributors : "-"}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 3. Mengapa Ini Ada & Langkah Mudah Kontribusi */}
      <div className="grid gap-8 border-t pt-10 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-5">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">
            Mengapa Ini Ada?
          </p>
          <p className="text-base font-medium leading-relaxed text-foreground">
            Sederhananya, untuk tetap eksis, kita harus terus mencatat, mendokumentasikan, dan
            menggambarkan apa yang menurut kita berharga, salah satunya adalah bahasa kita sendiri.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Menurut artikel{" "}
            <a
              href="https://badanbahasa.kemendikdasmen.go.id/artikel-detail/4160/rapor-merah:-bahasa-daerah-di-indonesia-akan-punah"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary"
            >
              Rapor Merah: Bahasa Daerah di Indonesia Akan Punah!
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>{" "}
            dari Badan Pengembangan dan Pembinaan Bahasa (Kemendikdasmen), bahasa daerah di
            Indonesia terancam punah. Sencarang adalah langkah kecil kita untuk mulai menjaganya.
          </p>
        </section>

        <section className="space-y-4 lg:col-span-7">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">
            Langkah Mudah Kontribusi
          </p>

          <ol className="divide-y rounded-2xl border bg-card px-6">
            <li className="grid gap-1 py-4 sm:grid-cols-[2.5rem_1fr]">
              <span className="text-xs font-medium tabular-nums text-primary">01</span>
              <div>
                <h3 className="text-sm font-medium text-foreground">Masuk atau Daftar Akun</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Buat akun relawan singkat agar setiap padanan yang Anda kirim tercatat di riwayat
                  pribadi.
                </p>
              </div>
            </li>

            <li className="grid gap-1 py-4 sm:grid-cols-[2.5rem_1fr]">
              <span className="text-xs font-medium tabular-nums text-primary">02</span>
              <div>
                <h3 className="text-sm font-medium text-foreground">
                  Pilih Bahasa &amp; Isi Padanan
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Jawab daftar kata yang tersedia atau usulkan sendiri, Anda bisa mengirim lebih
                  dari satu padanan beserta dialek kampung sekaligus.
                </p>
              </div>
            </li>

            <li className="grid gap-1 py-4 sm:grid-cols-[2.5rem_1fr]">
              <span className="text-xs font-medium tabular-nums text-primary">03</span>
              <div>
                <h3 className="text-sm font-medium text-foreground">Pemeriksaan Kurator</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Kiriman Anda ditinjau kurator untuk memastikan ketepatan arti dan konsistensi
                  penulisan.
                </p>
              </div>
            </li>

            <li className="grid gap-1 py-4 sm:grid-cols-[2.5rem_1fr]">
              <span className="text-xs font-medium tabular-nums text-primary">04</span>
              <div>
                <h3 className="text-sm font-medium text-foreground">
                  Masuk Kamus &amp; Siap Digunakan
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Padanan yang disetujui resmi tersimpan sebagai Arsip sarang taai dan menjadi
                  rujukan penerjemahan bersama.
                </p>
              </div>
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
