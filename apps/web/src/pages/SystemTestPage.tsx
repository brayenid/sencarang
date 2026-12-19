import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Server,
  Sliders,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/primitives";

type CheckStatus = "ok" | "warn" | "error";

interface DiagnosticsResponse {
  checkedAt: string;
  server: {
    status: CheckStatus;
    nodeVersion: string;
    nodeEnv: string;
    uptimeSeconds: number;
    memoryMb: number;
  };
  postgres: {
    status: CheckStatus;
    latencyMs: number;
    version?: string;
    extensions: Record<string, boolean>;
    counts?: Record<string, number>;
    error?: string;
  };
  redis: {
    status: CheckStatus;
    latencyMs: number | null;
    detail: string;
  };
  aiEmbedding: {
    status: CheckStatus;
    provider: string;
    model: string;
    latencyMs: number | null;
    dimensions?: number;
    detail: string;
  };
  aiGeneration: {
    status: CheckStatus;
    provider: string;
    model: string;
    latencyMs: number | null;
    detail: string;
  };
}

function StatusBadge({ status }: { status: CheckStatus }) {
  if (status === "ok") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Terhubung
      </span>
    );
  }
  if (status === "warn") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        Peringatan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-900 dark:bg-rose-500/15 dark:text-rose-200">
      <XCircle className="h-3.5 w-3.5" />
      Gagal
    </span>
  );
}

/**
 * Halaman Status Sistem (`/dashboard/system-status`, khusus Super Admin `sudo`).
 * Memantau kesehatan Server, PostgreSQL + ekstensi, Redis, serta koneksi layanan AI aktif.
 */
export function SystemTestPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [data, setData] = useState<DiagnosticsResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runDiagnostics() {
    setRunning(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: DiagnosticsResponse }>("/api/system/diagnostics");
      setData(res.data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (user?.role === "sudo") {
      runDiagnostics();
    }
  }, [user?.role]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memeriksa akses...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "sudo") return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Status Sistem</h1>
          <p className="text-sm text-muted-foreground">
            Pantau koneksi database, server, cache, dan layanan AI yang sedang aktif.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="h-9 rounded-lg px-3.5">
            <Link to="/dashboard/ai-settings">
              <Sliders className="h-3.5 w-3.5" />
              Pengaturan AI
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 rounded-lg px-4"
            disabled={running}
            onClick={runDiagnostics}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
            {running ? "Memeriksa..." : "Periksa Ulang"}
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {data && (
        <>
          <p className="text-xs text-muted-foreground">
            Terakhir diperiksa: {new Date(data.checkedAt).toLocaleString("id-ID")}
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <Server className="h-4 w-4 text-primary" />
                  <span>Server Backend API</span>
                </div>
                <StatusBadge status={data.server.status} />
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Node.js</dt>
                  <dd className="font-medium">{data.server.nodeVersion}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Mode</dt>
                  <dd className="font-medium">{data.server.nodeEnv}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Uptime</dt>
                  <dd className="font-medium tabular-nums">{data.server.uptimeSeconds} detik</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Memori RSS</dt>
                  <dd className="font-medium tabular-nums">{data.server.memoryMb} MB</dd>
                </div>
              </dl>
            </Card>

            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <Database className="h-4 w-4 text-primary" />
                  <span>PostgreSQL &amp; Ekstensi</span>
                </div>
                <StatusBadge status={data.postgres.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                {data.postgres.error
                  ? data.postgres.error
                  : `${data.postgres.version} • Latensi ${data.postgres.latencyMs} ms`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(data.postgres.extensions).map(([ext, active]) => (
                  <Badge key={ext} variant={active ? "default" : "secondary"}>
                    {ext}: {active ? "Aktif" : "Belum"}
                  </Badge>
                ))}
              </div>
              {data.postgres.counts && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Bahasa: {data.postgres.counts.languages} • Soal: {data.postgres.counts.prompts} •
                  Entri: {data.postgres.counts.entries} • Akun: {data.postgres.counts.users}
                </p>
              )}
            </Card>

            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <HardDrive className="h-4 w-4 text-primary" />
                  <span>Redis Cache</span>
                </div>
                <StatusBadge status={data.redis.status} />
              </div>
              <p className="text-xs text-muted-foreground">{data.redis.detail}</p>
              {data.redis.latencyMs !== null && (
                <p className="text-xs font-medium tabular-nums">
                  Latensi: {data.redis.latencyMs} ms
                </p>
              )}
            </Card>

            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <Cpu className="h-4 w-4 text-primary" />
                  <span>AI Embedding</span>
                </div>
                <StatusBadge status={data.aiEmbedding.status} />
              </div>
              <p className="text-xs font-medium">
                {data.aiEmbedding.provider} • {data.aiEmbedding.model}
              </p>
              <p className="break-words text-xs text-muted-foreground">{data.aiEmbedding.detail}</p>
              {data.aiEmbedding.latencyMs !== null && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Latensi: {data.aiEmbedding.latencyMs} ms
                </p>
              )}
            </Card>

            <Card className="space-y-3 p-5 md:col-span-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>AI Generatif (Penerjemah)</span>
                </div>
                <StatusBadge status={data.aiGeneration.status} />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium">
                  {data.aiGeneration.provider} • {data.aiGeneration.model}
                </span>
                {data.aiGeneration.latencyMs !== null && (
                  <span className="text-muted-foreground tabular-nums">
                    Latensi: {data.aiGeneration.latencyMs} ms
                  </span>
                )}
              </div>
              <p className="break-words text-xs text-muted-foreground">
                {data.aiGeneration.detail}
              </p>
            </Card>
          </div>
        </>
      )}

      {!data && !running && !error && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Activity className="h-4 w-4" />
          Klik &ldquo;Periksa Ulang&rdquo; untuk memulai pemeriksaan.
        </div>
      )}

      {/* Catatan Akun Infrastruktur (Khusus Super Admin) */}
      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Server className="h-4 w-4 text-primary" />
            <span>Catatan Akun Infrastruktur</span>
          </div>
          <Badge variant="outline" className="text-[11px]">
            Khusus Super Admin
          </Badge>
        </div>
        <dl className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-lg border bg-muted/20 p-3">
            <dt className="text-muted-foreground">Neon (Database)</dt>
            <dd className="mt-1 font-medium text-foreground">bfenomenal@gmail.com</dd>
            <dd className="mt-0.5 text-[11px] text-muted-foreground">Login via OAuth</dd>
          </div>
          <div className="rounded-lg border bg-muted/20 p-3">
            <dt className="text-muted-foreground">Vercel (Hosting Web &amp; API)</dt>
            <dd className="mt-1 font-medium text-foreground">bisajadi119@gmail.com</dd>
            <dd className="mt-0.5 text-[11px] text-muted-foreground">Akun utama deploy</dd>
          </div>
          <div className="rounded-lg border bg-muted/20 p-3">
            <dt className="text-muted-foreground">Sumopod (Domain)</dt>
            <dd className="mt-1 font-medium text-foreground">bfenomenal@gmail.com</dd>
            <dd className="mt-0.5 text-[11px] text-muted-foreground">Login via OAuth</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
