import { Link } from "react-router-dom";
import { ArrowRight, BookMarked, CheckCircle2, Clock, Globe2, HeartHandshake, Loader2, PenLine, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";

/**
 * Halaman Tentang (`/about`):
 * Menjelaskan latar belakang, tujuan, dan alur kerja Sencarang ("Arsip sarang taai").
 */
export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4 sm:py-8">
      {/* Header */}
      <section className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Tentang Sencarang
        </p>
        <h1 className="text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          Mari sempekat mencatat bahasa kita
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Sencarang adalah ruang kolaborasi terbuka untuk mencatat, memeriksa, dan merawat bahasa
          daerah Dayak agar tetap hidup, terdokumentasi rapi, dan mudah diakses lintas generasi.
          Tahap awal difokuskan pada <strong>Bahasa Dayak Tunjung</strong> di Kutai Barat sebelum
          diperluas ke bahasa daerah lainnya.
        </p>
      </section>

      {/* Tahapan & Progres Saat Ini (Compact Stepper tanpa container, dot centered) */}
      <section className="py-2">
        <div className="relative mx-auto grid max-w-2xl grid-cols-3 gap-2">
          {/* Garis penghubung horizontal di belakang dot */}
          <div
            className="pointer-events-none absolute left-[16.666%] right-[16.666%] top-3.5 h-0.5 bg-border"
            aria-hidden="true"
          >
            <div className="h-full w-1/2 bg-emerald-500/60" />
          </div>

          {/* Step 1: Selesai */}
          <div className="relative flex flex-col items-center text-center">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-emerald-500 bg-background text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <p className="mt-2 text-xs font-semibold text-foreground sm:text-sm">Pembuatan Wadah</p>
            <span className="mt-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Selesai
            </span>
          </div>

          {/* Step 2: Proses */}
          <div className="relative flex flex-col items-center text-center">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-primary/15">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </span>
            <p className="mt-2 text-xs font-semibold text-foreground sm:text-sm">
              Pengumpulan Data
            </p>
            <span className="mt-0.5 text-[11px] font-medium text-primary">Sedang Proses</span>
          </div>

          {/* Step 3: Akan Datang */}
          <div className="relative flex flex-col items-center text-center">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-border bg-background text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
            </span>
            <p className="mt-2 text-xs font-semibold text-muted-foreground sm:text-sm">
              Fitur Terjemahan
            </p>
            <span className="mt-0.5 text-[11px] text-muted-foreground">Akan Datang</span>
          </div>
        </div>
      </section>

      {/* 3 Pilar Utama */}
      <section className="space-y-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Bagaimana Sencarang Bekerja
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Alur kolaborasi dari catatan relawan hingga menjadi arsip bahasa yang terpercaya.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <SurfacePanel className="space-y-2.5 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <Users className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Gotong Royong Komunitas</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Siapa pun yang menuturkan atau mengenal bahasa daerah dapat ikut menyumbangkan padanan
              kata, frasa, maupun kalimat sehari-hari beserta dialek kampungnya.
            </p>
          </SurfacePanel>

          <SurfacePanel className="space-y-2.5 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Diperiksa Kurator</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Setiap kiriman ditinjau terlebih dahulu oleh kurator bahasa untuk menjaga ejaan, makna,
              dan konteks penggunaan tetap akurat sebelum masuk ke arsip utama.
            </p>
          </SurfacePanel>

          <SurfacePanel className="space-y-2.5 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <BookMarked className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Menuju Kamus &amp; Penerjemah</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Kumpulan padanan yang sudah disetujui menjadi pondasi kamus leksikal dan alat bantu
              penerjemahan dua arah yang terus berkembang dari waktu ke waktu.
            </p>
          </SurfacePanel>
        </div>
      </section>

      {/* Prinsip & Arah */}
      <section className="space-y-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Prinsip &amp; Komitmen Kami
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Nilai dasar yang kami pegang dalam merawat keberagaman bahasa daerah.
          </p>
        </div>

        <SurfacePanel className="space-y-4 p-5 sm:p-7">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <HeartHandshake className="h-4 w-4 text-primary" />
          <span>Prinsip Pencatatan</span>
        </div>
        <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <li className="flex items-start gap-2.5">
            <Globe2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong className="text-foreground">Menghargai variasi dialek:</strong> satu kata
              dalam Bahasa Indonesia bisa memiliki beberapa padanan berbeda antar kampung, dan
              semuanya layak dicatat.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <PenLine className="mt-1 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong className="text-foreground">Sederhana untuk semua:</strong> pencatatan dibuat
              ringan agar relawan dapat berkontribusi langsung dari ponsel kapan saja.
            </span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button asChild size="sm" className="h-9 rounded-xl px-4">
            <Link to="/contribute">
              Mulai Berkontribusi
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-9 rounded-xl px-4">
            <Link to="/">Kembali ke Beranda</Link>
          </Button>
        </div>
      </SurfacePanel>
      </section>
    </div>
  );
}
