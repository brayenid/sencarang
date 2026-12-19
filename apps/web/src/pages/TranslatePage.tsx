import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { ArrowLeftRight, Globe2, Languages } from "lucide-react";
import type { LanguageItem, TranslateResponse } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Badge, Label, Textarea } from "@/components/ui/primitives";

const MATCH_TYPE_LABELS: Record<string, string> = {
  exact: "Ditemukan di Kamus",
  rag_llm: "Terjemahan Cerdas",
  no_verified_context: "Belum Tersedia",
};

/**
 * Halaman Penerjemah Dua Arah (`/translate`):
 * Mendukung Bahasa Daerah -> Bahasa Indonesia dan Bahasa Indonesia -> Bahasa Daerah
 * dengan bahasa antarmuka yang umum dan mudah dipahami.
 */
export function TranslatePage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [regionalLang, setRegionalLang] = useState("tunjung");
  const [isReverse, setIsReverse] = useState(false); // false: Daerah -> ID, true: ID -> Daerah
  const [text, setText] = useState("");
  const [result, setResult] = useState<TranslateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
        if (def) setRegionalLang(def.code);
      })
      .catch(() => {});
  }, []);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memeriksa akun...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "sudo") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Alert variant="destructive">
          Halaman Penerjemah saat ini masih dikunci khusus untuk Super Admin selama tahap
          pengumpulan data.
        </Alert>
      </div>
    );
  }

  const activeLangName = languages.find((l) => l.code === regionalLang)?.name ?? regionalLang;
  const fromLabel = isReverse ? "Bahasa Indonesia" : activeLangName;
  const toLabel = isReverse ? activeLangName : "Bahasa Indonesia";
  const sourceLang = isReverse ? "id" : regionalLang;
  const targetLang = isReverse ? regionalLang : "id";

  function handleSwapDirection() {
    setIsReverse((prev) => !prev);
    setResult(null);
    setError(null);
  }

  async function runTranslate(inputText: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: TranslateResponse }>("/api/translate", {
        method: "POST",
        body: JSON.stringify({ text: inputText, sourceLang, targetLang }),
      });
      setResult(res.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleTranslate(e: React.FormEvent) {
    e.preventDefault();
    await runTranslate(text);
  }

  return (
    <div className="space-y-5">
      {/* Baris Header Ringkas & Mudah Dipahami */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Penerjemah Bahasa</h1>
          <p className="text-sm text-muted-foreground">
            Uji terjemahan dua arah berdasarkan catatan bahasa yang sudah disetujui.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {languages.length > 0 && (
            <div className="inline-flex h-10 w-full items-center gap-2 rounded-xl border border-border/80 bg-card px-3.5 text-xs shadow-sm sm:w-auto">
              <Globe2 className="h-4 w-4 shrink-0 text-primary" />
              <label htmlFor="translate-lang-select" className="font-medium text-muted-foreground">
                Bahasa:
              </label>
              <select
                id="translate-lang-select"
                value={regionalLang}
                onChange={(e) => {
                  setRegionalLang(e.target.value);
                  setResult(null);
                }}
                className="flex-1 cursor-pointer bg-transparent pr-1 font-semibold text-foreground outline-none sm:flex-initial"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handleSwapDirection}
            className="h-10 w-full gap-2 rounded-xl border-border/80 bg-card text-xs font-semibold shadow-sm sm:w-auto"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
            Tukar Arah
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Panel Input */}
        <SurfacePanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3.5 text-sm font-semibold sm:px-6">
            <span className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-primary" />
              {fromLabel} &rarr; {toLabel}
            </span>
          </div>
          <form onSubmit={handleTranslate} className="space-y-4 p-4 sm:p-6">
            <div className="space-y-1.5">
              <Label htmlFor="ragInput">Teks {fromLabel}</Label>
              <Textarea
                id="ragInput"
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Ketik kata atau kalimat dalam ${fromLabel}...`}
                className="min-h-[150px] text-base"
              />
            </div>
            <Button type="submit" className="h-11 w-full rounded-xl sm:h-10" disabled={loading}>
              {loading ? "Menerjemahkan..." : "Terjemahkan"}
            </Button>
          </form>
        </SurfacePanel>

        {/* Panel Hasil & Rujukan */}
        <SurfacePanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3.5 sm:px-6">
            <span className="text-sm font-semibold">Hasil dalam {toLabel}</span>
            {result && (
              <Badge variant="default">
                {MATCH_TYPE_LABELS[result.matchType] ?? result.matchType}
              </Badge>
            )}
          </div>
          <div className="space-y-4 p-4 sm:p-6">
            {!result ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Hasil terjemahan akan muncul di sini.
              </p>
            ) : (
              <div className="animate-fade-in-up space-y-4">
                <div className="rounded-xl border border-primary/15 bg-secondary/45 p-4">
                  <p className="text-base font-semibold text-foreground">
                    {result.translation || result.note || "Belum ada hasil."}
                  </p>
                </div>

                {result.typoSuggestions && result.typoSuggestions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Maksud Anda:</p>
                    <div className="flex flex-wrap gap-2">
                      {result.typoSuggestions.map((sug) => (
                        <button
                          key={sug.text}
                          type="button"
                          onClick={() => {
                            setText(sug.text);
                            runTranslate(sug.text);
                          }}
                          className="rounded-full border border-primary/25 bg-secondary/60 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
                        >
                          {sug.text}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.references.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Catatan Rujukan ({result.references.length})
                    </p>
                    {result.references.map((ref) => (
                      <div key={ref.id} className="rounded-xl border p-3 text-sm">
                        <div className="font-medium">
                          {ref.sourceText} &rarr; {ref.targetText}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          Tingkat kecocokan: {(ref.similarity * 100).toFixed(0)}%
                          {ref.dialect ? ` • Dialek: ${ref.dialect}` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </SurfacePanel>
      </div>
    </div>
  );
}
