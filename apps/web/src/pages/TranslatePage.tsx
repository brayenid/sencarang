import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { ArrowLeftRight, Check, ChevronRight, Globe2 } from "lucide-react";
import type { LanguageItem, TranslateResponse } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
    <div className="space-y-4 sm:space-y-5">
      {/* Baris Header Ringkas & Mudah Dipahami */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              Penerjemah Bahasa
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Uji terjemahan dua arah dari arsip yang sudah disetujui.
            </p>
          </div>

          {/* Mobile-only Globe Dropdown pemilih bahasa di samping judul */}
          {languages.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 w-9 shrink-0 rounded-xl p-0 sm:hidden"
                  aria-label="Pilih bahasa daerah"
                  title="Pilih bahasa daerah"
                >
                  <Globe2 className="h-4 w-4 text-primary" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Pilih Bahasa
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {languages.map((l) => (
                  <DropdownMenuItem
                    key={l.code}
                    onClick={() => {
                      setRegionalLang(l.code);
                      setResult(null);
                    }}
                    className="flex items-center justify-between"
                  >
                    <span className={l.code === regionalLang ? "font-semibold text-primary" : ""}>
                      {l.name}
                    </span>
                    {l.code === regionalLang && <Check className="h-3.5 w-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* Desktop-only pemilih bahasa */}
        {languages.length > 0 && (
          <div className="hidden h-10 items-center gap-2 rounded-xl border border-border/80 bg-card px-3.5 text-xs sm:inline-flex">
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
              className="cursor-pointer bg-transparent pr-1 font-semibold text-foreground outline-none"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Panel Input */}
        <SurfacePanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-6 sm:py-3">
            <span className="flex min-w-0 items-center gap-1 truncate text-xs font-semibold sm:text-sm">
              <span className="truncate">{fromLabel}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{toLabel}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSwapDirection}
              className="h-8 w-8 shrink-0 rounded-lg p-0"
              aria-label="Tukar arah terjemahan"
              title="Tukar arah terjemahan"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
            </Button>
          </div>
          <form onSubmit={handleTranslate} className="space-y-3.5 p-4 sm:space-y-4 sm:p-6">
            <div className="space-y-1.5">
              <Label htmlFor="ragInput" className="text-xs sm:text-sm">
                Teks {fromLabel}
              </Label>
              <Textarea
                id="ragInput"
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Ketik kata atau kalimat dalam ${fromLabel}...`}
                className="min-h-[110px] text-sm sm:min-h-[150px] sm:text-base"
              />
            </div>
            <Button
              type="submit"
              className="h-9 w-full rounded-xl text-xs sm:h-10 sm:text-sm"
              disabled={loading}
            >
              {loading ? "Menerjemahkan..." : "Terjemahkan"}
            </Button>
          </form>
        </SurfacePanel>

        {/* Panel Hasil & Rujukan */}
        <SurfacePanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-6 sm:py-3">
            <span className="text-xs font-semibold sm:text-sm">Hasil ({toLabel})</span>
            {result && (
              <Badge variant="default">
                {MATCH_TYPE_LABELS[result.matchType] ?? result.matchType}
              </Badge>
            )}
          </div>
          <div className="space-y-4 p-4 sm:p-6">
            {!result ? (
              <p className="py-8 text-center text-xs text-muted-foreground sm:py-12 sm:text-sm">
                Hasil terjemahan akan muncul di sini.
              </p>
            ) : (
              <div className="animate-fade-in-up space-y-4">
                <div className="rounded-xl border border-primary/15 bg-secondary/45 p-3.5 sm:p-4">
                  <p className="text-sm font-semibold text-foreground sm:text-base">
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
