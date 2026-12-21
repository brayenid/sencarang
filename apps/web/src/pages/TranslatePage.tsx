import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { ArrowLeftRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight, Copy, Globe2, Pencil, Star } from "lucide-react";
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
import { Modal } from "@/components/ui/modal";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

const PUBLIC_MATCH_LABELS: Record<string, string> = {
  exact: "Dari Kamus",
  rag_llm: "Bantuan AI",
  no_verified_context: "Belum Tersedia",
};

const TECH_MATCH_LABELS: Record<string, string> = {
  exact: "Exact Match (Kamus)",
  rag_llm: "Hybrid RAG + LLM",
  no_verified_context: "No Verified Context",
};

/**
 * Halaman Penerjemah Dua Arah:
 * - `mode="public"` (`/translate`): tampilan bersih & ramah pengguna tanpa istilah teknis.
 * - `mode="technical"` (`/dashboard/translate`): tampilan lengkap untuk sudo, admin, & kurator
 *   dengan detail teknis (matchType, skor kemiripan %, rujukan terbuka).
 */
export function TranslatePage({ mode = "public" }: { mode?: "public" | "technical" }) {
  const isTech = mode === "technical";
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [regionalLang, setRegionalLang] = useState(
    () => localStorage.getItem("sencarang-translate-lang") || "tunjung"
  );
  const [isReverse, setIsReverse] = useState(
    () => localStorage.getItem("sencarang-translate-reverse") === "1"
  ); // false: Daerah -> ID, true: ID -> Daerah
  const [text, setText] = useState("");
  const [result, setResult] = useState<TranslateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showRefs, setShowRefs] = useState(false);
  const [copied, setCopied] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestedText, setSuggestedText] = useState("");
  const [suggestDialect, setSuggestDialect] = useState("");
  const [suggestNote, setSuggestNote] = useState("");
  const [submittingSuggest, setSubmittingSuggest] = useState(false);
  const [ratedScore, setRatedScore] = useState<number | null>(null);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [inlineEdit, setInlineEdit] = useState("");
  const [savingVerify, setSavingVerify] = useState(false);

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const saved = localStorage.getItem("sencarang-translate-lang");
        if (saved && res.data.some((l) => l.code === saved)) {
          setRegionalLang(saved);
        } else {
          const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
          if (def) setRegionalLang(def.code);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem("sencarang-translate-lang", regionalLang);
  }, [regionalLang]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memeriksa akun...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const isReviewer = user.role === "sudo" || user.role === "admin" || user.role === "curator";
  if ((isTech && !isReviewer) || (!isTech && user.role !== "sudo")) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Alert variant="destructive">
          Halaman Penerjemah saat ini masih dikunci khusus untuk tim pengelola selama tahap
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
    setIsReverse((prev) => {
      const next = !prev;
      localStorage.setItem("sencarang-translate-reverse", next ? "1" : "0");
      return next;
    });
    setResult(null);
    setError(null);
  }

  async function runTranslate(inputText: string) {
    setLoading(true);
    setError(null);
    setShowRefs(false);
    setCopied(false);
    setRatedScore(null);
    try {
      const res = await apiFetch<{ data: TranslateResponse }>("/api/translate", {
        method: "POST",
        body: JSON.stringify({ text: inputText, sourceLang, targetLang }),
      });
      setResult(res.data);
      setInlineEdit(res.data.translation || "");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    const toCopy = isTech ? inlineEdit : result?.translation;
    if (!toCopy) return;
    try {
      await navigator.clipboard.writeText(toCopy);
      setCopied(true);
      toast.success("Hasil terjemahan disalin.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleVerifyInlineCorrection() {
    if (!text.trim() || !inlineEdit.trim() || savingVerify) return;
    setSavingVerify(true);
    try {
      const res = await apiFetch<{ data: { savedCount: number; skippedCount?: number } }>("/api/translate/verify-correction", {
        method: "POST",
        body: JSON.stringify({
          sourceLang,
          targetLang,
          sourceText: text.trim(),
          correctedText: inlineEdit.trim(),
        }),
      });
      const skipped = res.data.skippedCount ?? 0;
      if (res.data.savedCount === 0 && skipped > 0) {
        toast.success("Perbaikan ini sudah ada di kamus (tidak diduplikasi).");
      } else {
        toast.success(
          `${res.data.savedCount} kalimat disimpan & verified${skipped > 0 ? `, ${skipped} sudah ada` : ""}. Langsung dipakai penerjemah.`
        );
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingVerify(false);
    }
  }

  async function handleRateTranslation(score: number) {
    if (!result?.translation || ratedScore !== null || ratingLoading) return;
    setRatingLoading(true);
    try {
      await apiFetch("/api/translate/rate", {
        method: "POST",
        body: JSON.stringify({
          sourceLang,
          targetLang,
          sourceText: text.trim(),
          translatedText: result.translation,
          matchType: result.matchType,
          score,
        }),
      });
      setRatedScore(score);
      toast.success(`Terima kasih! Penilaian ${score}/5 tersimpan.`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setRatingLoading(false);
    }
  }

  function openSuggestModal() {
    setSuggestedText("");
    setSuggestDialect("");
    setSuggestNote("");
    setSuggestOpen(true);
  }

  async function handleSubmitSuggestion(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !text.trim() || !suggestedText.trim()) return;
    setSubmittingSuggest(true);
    try {
      // Skema DB menyimpan `sourceLang` = bahasa daerah, `targetLang` = "id"
      const regionalText = isReverse ? suggestedText.trim() : text.trim();
      const indonesianText = isReverse ? text.trim() : suggestedText.trim();
      const wordCount = indonesianText.split(/\s+/).filter(Boolean).length;
      const unitType = wordCount <= 1 ? "word" : wordCount <= 4 ? "phrase" : "sentence";
      const noteText = suggestNote.trim()
        ? `[Koreksi Penerjemah] ${suggestNote.trim()}`
        : "[Koreksi Penerjemah]";

      await apiFetch("/api/contributions", {
        method: "POST",
        body: JSON.stringify({
          promptId: null,
          sourceLang: regionalLang,
          targetLang: "id",
          sourceText: regionalText,
          targetText: indonesianText,
          unitType,
          dialect: suggestDialect.trim() || null,
          register: "neutral",
          contributorKey: user.id,
          contributorName: user.name,
          contributorNote: noteText,
        }),
      });

      setSuggestOpen(false);
      toast.success("Terima kasih! Usulan terjemahan masuk ke antrean kurasi.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmittingSuggest(false);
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
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    if (!loading && text.trim()) {
                      void runTranslate(text);
                    }
                  }
                }}
                placeholder={`Ketik kata atau kalimat dalam ${fromLabel}...`}
                className="min-h-[110px] text-sm sm:min-h-[150px] sm:text-base"
              />
            </div>
            <div className="space-y-1.5">
              <Button
                type="submit"
                className="h-9 w-full rounded-xl text-xs sm:h-10 sm:text-sm"
                disabled={loading}
              >
                {loading ? "Menerjemahkan..." : "Terjemahkan"}
              </Button>
              <p className="hidden items-center justify-end gap-1 text-[11px] text-muted-foreground sm:flex">
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
                  Ctrl
                </kbd>
                <span>+</span>
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
                  Enter
                </kbd>
                <span>Kirim</span>
              </p>
            </div>
          </form>
        </SurfacePanel>

        {/* Panel Hasil & Rujukan */}
        <SurfacePanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-6 sm:py-3">
            <span className="text-xs font-semibold sm:text-sm">Hasil ({toLabel})</span>
            {result && isTech && (
              <Badge variant="default" className="text-[11px]">
                {TECH_MATCH_LABELS[result.matchType] ?? result.matchType}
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
                {isTech ? (
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Textarea
                        value={inlineEdit}
                        onChange={(e) => setInlineEdit(e.target.value)}
                        rows={Math.min(10, Math.max(4, inlineEdit.split("\n").length + 1))}
                        placeholder="Edit langsung hasil terjemahan di sini lalu simpan sebagai verified..."
                        className="min-h-[110px] resize-y bg-muted/20 pr-11 text-sm font-medium leading-relaxed text-foreground sm:text-base"
                      />
                      {inlineEdit && (
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                          title="Salin hasil"
                          aria-label="Salin hasil"
                        >
                          {copied ? (
                            <Check className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">
                        Edit langsung di kotak atas — baris yang sama jumlahnya otomatis tersimpan per kalimat.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingVerify || !inlineEdit.trim()}
                        onClick={handleVerifyInlineCorrection}
                        className="h-8 gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {savingVerify ? "Menyimpan..." : "Simpan & Verified"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="relative rounded-xl border border-border bg-muted/25 p-4 pr-11 sm:p-5 sm:pr-12">
                    <p className="text-base font-semibold leading-relaxed text-foreground sm:text-lg">
                      {result.translation || result.note || "Belum ada hasil."}
                    </p>
                    {result.translation && (
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        title="Salin hasil"
                        aria-label="Salin hasil"
                      >
                        {copied ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Nilai terjemahan (1-5 bintang) + Usulkan koreksi */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {result.translation ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">
                        {ratedScore ? `Dinilai ${ratedScore}/5` : "Nilai hasil:"}
                      </span>
                      <div className="inline-flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const active = ratedScore !== null && star <= ratedScore;
                          return (
                            <button
                              key={star}
                              type="button"
                              disabled={ratedScore !== null || ratingLoading}
                              onClick={() => handleRateTranslation(star)}
                              title={`Beri nilai ${star} dari 5`}
                              aria-label={`Beri nilai ${star} dari 5`}
                              className={`rounded p-0.5 transition ${
                                ratedScore === null
                                  ? "text-muted-foreground/60 hover:scale-110 hover:text-amber-500"
                                  : active
                                    ? "text-amber-500"
                                    : "text-muted-foreground/30"
                              }`}
                            >
                              <Star
                                className="h-4 w-4"
                                fill={active ? "currentColor" : "none"}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  <button
                    type="button"
                    onClick={openSuggestModal}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>
                      {ratedScore !== null && ratedScore <= 3
                        ? "Bantu perbaiki terjemahan ini"
                        : "Usulkan terjemahan yang lebih tepat"}
                    </span>
                  </button>
                </div>

                {/* Maksud Anda: di mode publik hanya muncul saat terjemahan tidak ditemukan; di mode teknis selalu tampil */}
                {result.typoSuggestions &&
                  result.typoSuggestions.length > 0 &&
                  (isTech || result.matchType === "no_verified_context") && (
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
                            {isTech ? ` (${(sug.similarity * 100).toFixed(0)}%)` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Rujukan Kamus: di mode teknis selalu terbuka + skor %, di mode publik tersembunyi di balik toggle */}
                {result.references.length > 0 &&
                  (isTech ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Detail Rujukan RAG ({result.references.length}) · Confidence:{" "}
                        {(result.confidence * 100).toFixed(0)}%
                      </p>
                      {result.references.map((ref) => (
                        <div key={ref.id} className="space-y-1 rounded-xl border p-3 text-sm">
                          <div className="font-medium">
                            {ref.sourceText} &rarr; {ref.targetText}
                          </div>
                          <div className="text-xs tabular-nums text-muted-foreground">
                            Similarity: {(ref.similarity * 100).toFixed(1)}%
                            {ref.dialect ? ` • Dialek: ${ref.dialect}` : ""}
                          </div>
                          {ref.note && (
                            <p className="rounded-md bg-muted/40 px-2 py-1 text-[11px] leading-relaxed text-muted-foreground">
                              <span className="font-medium text-foreground">Catatan dibaca AI:</span>{" "}
                              {ref.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowRefs((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        <span>Sumber kamus ({result.references.length})</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${showRefs ? "rotate-180" : ""}`}
                        />
                      </button>
                      {showRefs && (
                        <div className="animate-fade-in-up space-y-1.5">
                          {result.references.map((ref) => (
                            <div
                              key={ref.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                            >
                              <span className="font-medium text-foreground">
                                {ref.sourceText}{" "}
                                <span className="text-muted-foreground">&rarr;</span>{" "}
                                {ref.targetText}
                              </span>
                              {ref.dialect && (
                                <span className="text-[11px] text-muted-foreground">
                                  {ref.dialect}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </SurfacePanel>
      </div>

      {/* Modal Usulan Koreksi Terjemahan (masuk Antrean Kurasi) */}
      <Modal
        open={suggestOpen}
        title="Usulkan Terjemahan Lebih Tepat"
        description="Usulan Anda akan masuk ke antrean kurasi untuk diperiksa sebelum memperbarui kamus."
        onClose={() => setSuggestOpen(false)}
      >
        <form onSubmit={handleSubmitSuggestion} className="space-y-4">
          <div className="rounded-xl border bg-muted/30 p-3 text-xs">
            <p className="font-medium text-muted-foreground">
              {fromLabel} &rarr; {toLabel}
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">{text}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="suggest-translation">Terjemahan yang lebih sesuai ({toLabel})</Label>
            <Textarea
              id="suggest-translation"
              required
              rows={2}
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              placeholder={`Tulis padanan dalam ${toLabel}...`}
              className="resize-y text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="suggest-dialect" className="text-xs">
                Dialek / Kampung (Opsional)
              </Label>
              <Input
                id="suggest-dialect"
                value={suggestDialect}
                onChange={(e) => setSuggestDialect(e.target.value)}
                placeholder="Contoh: Tunjung Tengah"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="suggest-note" className="text-xs">
                Catatan Konteks (Opsional)
              </Label>
              <Input
                id="suggest-note"
                value={suggestNote}
                onChange={(e) => setSuggestNote(e.target.value)}
                placeholder="Misal: lebih halus untuk orang tua"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setSuggestOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={submittingSuggest}>
              {submittingSuggest ? "Mengirim..." : "Kirim ke Kurasi"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
