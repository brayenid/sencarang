import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";

export type ErrorCode = 400 | 403 | 404 | 500 | 503;

const ERROR_COPY: Record<ErrorCode, { title: string; description: string }> = {
  400: {
    title: "Permintaan Tidak Valid",
    description: "Data atau tautan yang dikirim tidak dapat diproses. Silakan periksa kembali.",
  },
  403: {
    title: "Akses Ditolak",
    description: "Akun Anda tidak memiliki izin untuk membuka halaman ini.",
  },
  404: {
    title: "Halaman Tidak Ditemukan",
    description: "Tautan yang Anda tuju mungkin sudah dipindahkan atau tidak tersedia.",
  },
  500: {
    title: "Terjadi Kesalahan di Server",
    description: "Sistem mengalami kendala tak terduga. Coba muat ulang halaman beberapa saat lagi.",
  },
  503: {
    title: "Layanan Sedang Tidak Tersedia",
    description: "Server sedang dalam pemeliharaan atau kelebihan beban. Silakan coba lagi nanti.",
  },
};

/**
 * Halaman Error Terpadu untuk 400, 403, 404, 500, dan 503 agar aplikasi tidak pernah blank.
 */
export function ErrorPage({
  code = 404,
  message,
  onReset,
}: {
  code?: ErrorCode;
  message?: string;
  onReset?: () => void;
}) {
  const navigate = useNavigate();
  const copy = ERROR_COPY[code] ?? ERROR_COPY[500];

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center py-10">
      <SurfacePanel className="p-8 text-center sm:p-10">
        <p className="font-display text-5xl font-semibold tracking-tight text-primary tabular-nums">
          {code}
        </p>
        <h1 className="mt-3 text-xl font-medium tracking-tight text-foreground">{copy.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {message || copy.description}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
          {onReset ? (
            <Button type="button" className="rounded-xl" onClick={onReset}>
              <RefreshCw className="h-4 w-4" />
              Muat Ulang
            </Button>
          ) : (
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Button>
          )}
          <Button asChild className="rounded-xl">
            <Link to="/">
              <Home className="h-4 w-4" />
              Ke Beranda
            </Link>
          </Button>
        </div>
      </SurfacePanel>
    </div>
  );
}
