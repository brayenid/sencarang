import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, GitBranch, Languages } from "lucide-react";
import type { PromptRelationsResponse } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { formatCategory, formatStatus, formatUnitType } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/primitives";

/**
 * Halaman Detail & Keterkaitan Soal (`/dashboard/prompts/:id`).
 * Menampilkan:
 * 1. Semua padanan bahasa daerah (`translation_entries`) yang terhubung via `prompt_id`.
 * 2. Kata, frasa, dan kalimat terkait secara leksikal (berbagi kata dasar) maupun kategori.
 */
export function PromptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useCurrentUser();
  const [data, setData] = useState<PromptRelationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !user) return;
    setLoading(true);
    setError(null);
    apiFetch<{ data: PromptRelationsResponse }>(`/api/prompts/${id}/relations`)
      .then((res) => setData(res.data))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [id, user]);

  if (authLoading || loading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat keterkaitan soal...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "contributor") return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/dashboard/prompts">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Bank Soal
          </Link>
        </Button>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {data && (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-2xl">{data.prompt.source_text}</CardTitle>
                <div className="flex gap-2">
                  <Badge variant="outline">{formatCategory(data.prompt.category)}</Badge>
                  <Badge variant="secondary">{formatUnitType(data.prompt.unit_type)}</Badge>
                  <Badge variant={data.prompt.is_active ? "default" : "secondary"}>
                    {data.prompt.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
              </div>
              <CardDescription>
                Prioritas {data.prompt.priority} • Padanan terverifikasi:{" "}
                <strong>{data.prompt.verified_count ?? 0}</strong> • Menunggu kurasi:{" "}
                <strong>{data.prompt.pending_count ?? 0}</strong>
              </CardDescription>
            </CardHeader>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Padanan Bahasa Daerah Terhubung */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Languages className="h-4 w-4 text-primary" />
                  Padanan Bahasa Daerah Terhubung ({data.translations.length})
                </CardTitle>
                <CardDescription>
                  Semua kontribusi yang menjawab soal ini (`prompt_id`).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.translations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Belum ada padanan bahasa daerah yang masuk untuk soal ini.
                  </p>
                ) : (
                  data.translations.map((tr) => (
                    <div key={tr.id} className="rounded-xl border p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{tr.source_text}</span>
                        <Badge variant={tr.status === "verified" ? "default" : "secondary"}>
                          {formatStatus(tr.status)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Bahasa: {tr.source_lang}
                        {tr.dialect ? ` • Dialek: ${tr.dialect}` : ""} • Relawan:{" "}
                        {tr.contributor_name || tr.contributor_key}
                      </p>
                      {tr.contributor_note && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Catatan: {tr.contributor_note}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Kata / Frasa / Kalimat Terkait */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GitBranch className="h-4 w-4 text-primary" />
                  Kata, Frasa & Kalimat Terkait ({data.relatedPrompts.length})
                </CardTitle>
                <CardDescription>
                  Relasi leksikal (mengandung kata yang sama) dan kategori serumpun.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.relatedPrompts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada soal terkait ditemukan.</p>
                ) : (
                  data.relatedPrompts.map((rel) => (
                    <Link
                      key={rel.id}
                      to={`/dashboard/prompts/${rel.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm transition hover:bg-muted/50"
                    >
                      <div>
                        <p className="font-medium">{rel.source_text}</p>
                        <p className="text-xs text-muted-foreground">
                          {rel.unit_type} • {rel.category} • Verified: {rel.verified_count ?? 0}
                        </p>
                      </div>
                      <Badge variant={rel.relation_type === "lexical" ? "default" : "outline"}>
                        {rel.relation_type === "lexical" ? "Kata Terkait" : "Sekategori"}
                      </Badge>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
