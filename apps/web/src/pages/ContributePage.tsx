import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Globe2,
  ListPlus,
  Plus,
  Send,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { LanguageItem, PromptItem } from "@dayak/shared";
import { apiFetch } from "@/lib/api";
import { formatCategory, formatUnitType } from "@/lib/labels";
import { useCurrentUser } from "@/lib/use-current-user";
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
import { Modal } from "@/components/ui/modal";
import { Alert, Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { isTurnstileEnabled, TurnstileWidget } from "@/components/ui/turnstile";
import { toast } from "@/components/ui/toast";

interface PadananDraft {
  id: string;
  sourceText: string;
  dialect: string;
  note: string;
}

function createEmptyDraft(): PadananDraft {
  return {
    id: crypto.randomUUID(),
    sourceText: "",
    dialect: "",
    note: "",
  };
}

/**
 * Halaman Kontribusi (`/contribute`, wajib login):
 * Mendukung pengisian **multi-padanan sekali kirim** untuk satu soal (atau usulan bebas),
 * sehingga variasi sinonim dan dialek kampung dapat dicatat bersamaan.
 */
export function ContributePage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [selectedLang, setSelectedLang] = useState<string>("tunjung");
  const [prompt, setPrompt] = useState<PromptItem | null>(null);
  const [isFreeProposal, setIsFreeProposal] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [tsVerifiedSession, setTsVerifiedSession] = useState<boolean>(
    () => !isTurnstileEnabled || sessionStorage.getItem("sencarang-ts-verified") === "1"
  );

  const [freeTargetText, setFreeTargetText] = useState("");
  const [freeUnitType, setFreeUnitType] = useState<"word" | "phrase" | "sentence">("word");
  const [drafts, setDrafts] = useState<PadananDraft[]>([createEmptyDraft()]);
  const [sessionCount, setSessionCount] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const contributorKey = user?.id ?? "";

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
        if (def) setSelectedLang(def.code);
      })
      .catch((err) => setError(err.message));
  }, []);

  async function loadNextPrompt(langCode: string) {
    setError(null);
    try {
      const res = await apiFetch<{ data: PromptItem | null }>(
        `/api/prompts/next?langCode=${encodeURIComponent(langCode)}&contributorKey=${encodeURIComponent(contributorKey)}`
      );
      setPrompt(res.data);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (user && selectedLang && !isFreeProposal) {
      loadNextPrompt(selectedLang);
    }
  }, [user, selectedLang, isFreeProposal]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memeriksa sesi login...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  function updateDraft(id: string, field: keyof Omit<PadananDraft, "id">, value: string) {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
  }

  function addDraftRow() {
    setDrafts((prev) => [...prev, createEmptyDraft()]);
  }

  function removeDraftRow(id: string) {
    setDrafts((prev) => (prev.length > 1 ? prev.filter((d) => d.id !== id) : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    const validDrafts = drafts.filter((d) => d.sourceText.trim().length > 0);
    if (validDrafts.length === 0) {
      setError("Minimal isi satu padanan bahasa daerah.");
      return;
    }

    setLoading(true);
    setError(null);
    setFeedback(null);

    // Verifikasi Cloudflare Turnstile cukup 1x per sesi agar tidak mengganggu relawan
    if (isTurnstileEnabled && !tsVerifiedSession) {
      if (!turnstileToken) {
        setLoading(false);
        toast.error("Tunggu verifikasi keamanan selesai sebentar.");
        return;
      }
      try {
        await apiFetch("/api/turnstile/verify", {
          method: "POST",
          body: JSON.stringify({ token: turnstileToken }),
        });
        sessionStorage.setItem("sencarang-ts-verified", "1");
        setTsVerifiedSession(true);
      } catch (err) {
        setLoading(false);
        toast.error((err as Error).message);
        return;
      }
    }

    try {
      const targetText = isFreeProposal ? freeTargetText : (prompt?.source_text ?? "");
      await Promise.all(
        validDrafts.map((d) =>
          apiFetch("/api/contributions", {
            method: "POST",
            body: JSON.stringify({
              promptId: isFreeProposal ? null : (prompt?.id ?? null),
              sourceLang: selectedLang,
              targetLang: "id",
              sourceText: d.sourceText.trim(),
              targetText,
              unitType: isFreeProposal ? freeUnitType : prompt?.unit_type,
              dialect: d.dialect.trim() || null,
              register: "neutral",
              contributorKey: user.id,
              contributorName: user.name,
              contributorNote: d.note.trim() || null,
            }),
          })
        )
      );

      setSessionCount((c) => c + validDrafts.length);
      toast.success(
        validDrafts.length > 1
          ? `Terima kasih! ${validDrafts.length} padanan berhasil dikirim.`
          : "Terima kasih! Padanan berhasil dikirim."
      );
      setDrafts([createEmptyDraft()]);
      setFreeTargetText("");
      if (!isFreeProposal) {
        await loadNextPrompt(selectedLang);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSkip() {
    if (!prompt) return;
    setLoading(true);
    try {
      await apiFetch("/api/prompts/skip", {
        method: "POST",
        body: JSON.stringify({
          promptId: prompt.id,
          contributorKey,
          langCode: selectedLang,
          skipReason: "dilewati_relawan",
        }),
      });
      setDrafts([createEmptyDraft()]);
      await loadNextPrompt(selectedLang);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const activeLangObj = languages.find((l) => l.code === selectedLang);

  const isMultiDraft = drafts.length > 1;
  const singleDraft = drafts[0];

  return (
    <div
      className={`space-y-4 sm:space-y-5 sm:pb-0 ${isMultiDraft ? "pb-20" : "pb-44"}`}
    >
      {/* Baris Header Fungsional & Ringkas (Responsif Mobile) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
            Kontribusi Padanan Bahasa
          </h1>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground sm:text-sm">
            <span>{activeLangObj?.name ?? selectedLang}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <span>Bahasa Indonesia</span>
          </p>

          {/* Mobile/Tablet pill triggers: Progres Sesi & Panduan di bawah bahasa > bahasa */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={() => setShowProgressModal(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-primary/20 bg-secondary/70 px-2.5 text-xs font-semibold tabular-nums text-primary transition hover:bg-secondary"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{sessionCount} terkirim</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
            >
              <Compass className="h-3.5 w-3.5 text-primary" />
              <span>Panduan</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {languages.length > 0 && (
            <div className="hidden h-10 items-center gap-2 rounded-xl border border-border/80 bg-card px-3.5 text-xs sm:inline-flex">
              <Globe2 className="h-4 w-4 shrink-0 text-primary" />
              <label htmlFor="contribute-lang-select" className="font-medium text-muted-foreground">
                Bahasa:
              </label>
              <select
                id="contribute-lang-select"
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value);
                  setDrafts([createEmptyDraft()]);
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

          <div className="hidden h-10 items-center rounded-xl border border-border/80 bg-card p-1 sm:inline-flex">
            <button
              type="button"
              onClick={() => setIsFreeProposal(false)}
              className={`h-full rounded-lg px-3.5 text-xs font-semibold transition ${
                !isFreeProposal
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Dari Daftar
            </button>
            <button
              type="button"
              onClick={() => setIsFreeProposal(true)}
              className={`h-full rounded-lg px-3.5 text-xs font-semibold transition ${
                isFreeProposal
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Usulkan Sendiri
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <Alert className="animate-fade-in-up flex items-center gap-2 border-primary/25 bg-secondary/70 text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{feedback}</span>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}

      {/* Full-Width 12-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Contribution Form (8 cols): di mobile mode tunggal, tanpa bingkai putih ganda */}
        <SurfacePanel
          className={`lg:col-span-8 ${
            !isMultiDraft && !isFreeProposal
              ? "overflow-visible rounded-none border-0 bg-transparent shadow-none sm:overflow-hidden sm:rounded-2xl sm:border sm:bg-card"
              : "overflow-hidden"
          }`}
        >
          <form
            onSubmit={handleSubmit}
            className={`space-y-4 sm:space-y-5 sm:p-6 ${
              !isMultiDraft && !isFreeProposal ? "p-0" : "p-4"
            }`}
          >
            {!isFreeProposal ? (
              <div
                key={prompt?.id ?? "empty"}
                className="animate-fade-in-up rounded-xl border border-primary/15 bg-secondary/45 p-3.5 sm:p-5"
              >
                <p className="text-xs font-medium text-primary">
                  {prompt
                    ? `Artikan ${formatUnitType(prompt.unit_type).toLowerCase()} ini`
                    : "Daftar soal selesai"}
                </p>
                <p className="mt-1 text-lg font-bold leading-snug tracking-tight text-foreground sm:mt-1.5 sm:text-2xl">
                  {prompt ? prompt.source_text : "Semua soal aktif telah selesai untuk sesi ini."}
                </p>
                {prompt && (
                  <div className="mt-3 flex flex-wrap justify-end gap-1.5">
                    <Badge variant="outline" className="bg-background/70">
                      {formatCategory(prompt.category)}
                    </Badge>
                    <Badge variant="secondary">{formatUnitType(prompt.unit_type)}</Badge>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="freeTarget">Arti dalam Bahasa Indonesia</Label>
                  <Input
                    id="freeTarget"
                    required
                    value={freeTargetText}
                    onChange={(e) => setFreeTargetText(e.target.value)}
                    placeholder="Contoh: Pergi ke sungai"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="freeUnitType">Jenis</Label>
                  <select
                    id="freeUnitType"
                    value={freeUnitType}
                    onChange={(e) =>
                      setFreeUnitType(e.target.value as "word" | "phrase" | "sentence")
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="word">Kata</option>
                    <option value="phrase">Frasa</option>
                    <option value="sentence">Kalimat</option>
                  </select>
                </div>
              </div>
            )}

            {/* Mode banyak padanan (> 1): tampilkan kartu bernomor di dalam form */}
            {isMultiDraft && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Label>Padanan ({drafts.length})</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 rounded-lg px-3 text-xs"
                    onClick={addDraftRow}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </Button>
                </div>

                {drafts.map((draft, idx) => (
                  <div
                    key={draft.id}
                    className="animate-fade-in-up space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Padanan #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDraftRow(draft.id)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Hapus baris padanan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`dialect-${draft.id}`} className="text-xs">
                          Dialek / Kampung (Opsional)
                        </Label>
                        <Input
                          id={`dialect-${draft.id}`}
                          value={draft.dialect}
                          onChange={(e) => updateDraft(draft.id, "dialect", e.target.value)}
                          placeholder="Contoh: Tunjung Tengah"
                          className="bg-card text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`note-${draft.id}`} className="text-xs">
                          Catatan Konteks (Opsional)
                        </Label>
                        <Input
                          id={`note-${draft.id}`}
                          value={draft.note}
                          onChange={(e) => updateDraft(draft.id, "note", e.target.value)}
                          placeholder="Misal: dipakai saat berbicara kepada orang tua"
                          className="bg-card text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`padanan-${draft.id}`} className="text-xs">
                        Padanan Bahasa Daerah
                      </Label>
                      <Textarea
                        id={`padanan-${draft.id}`}
                        required
                        rows={3}
                        value={draft.sourceText}
                        onChange={(e) => updateDraft(draft.id, "sourceText", e.target.value)}
                        placeholder="Ketik padanan bahasa daerah di sini..."
                        className="min-h-[76px] resize-y bg-card text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Area Bawah Sticky (mobile): di mode tunggal, semua input (opsional tersembunyi + padanan) nempel bersama tombol */}
            <div className="fixed inset-x-0 bottom-0 z-30 space-y-2.5 border-t bg-background/95 px-4 py-3 shadow-[0_-6px_20px_-8px_rgba(0,0,0,0.18)] backdrop-blur sm:static sm:inset-auto sm:z-auto sm:space-y-3.5 sm:border-t sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-4 sm:shadow-none sm:backdrop-blur-none">
              {!isMultiDraft && singleDraft && (
                <>
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      showOptional
                        ? "grid-rows-[1fr] translate-y-0 opacity-100"
                        : "pointer-events-none grid-rows-[0fr] translate-y-2 opacity-0"
                    }`}
                    aria-hidden={!showOptional}
                  >
                    <div className="overflow-hidden">
                      <div className="grid gap-2.5 pb-1 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor={`dialect-${singleDraft.id}`} className="text-xs">
                            Dialek / Kampung
                          </Label>
                          <Input
                            id={`dialect-${singleDraft.id}`}
                            value={singleDraft.dialect}
                            onChange={(e) => updateDraft(singleDraft.id, "dialect", e.target.value)}
                            placeholder="Contoh: Tunjung Tengah"
                            className="h-8 bg-card text-xs sm:h-9"
                            tabIndex={showOptional ? 0 : -1}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`note-${singleDraft.id}`} className="text-xs">
                            Catatan Konteks
                          </Label>
                          <Input
                            id={`note-${singleDraft.id}`}
                            value={singleDraft.note}
                            onChange={(e) => updateDraft(singleDraft.id, "note", e.target.value)}
                            placeholder="Misal: dipakai kepada orang tua"
                            className="h-8 bg-card text-xs sm:h-9"
                            tabIndex={showOptional ? 0 : -1}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={`padanan-${singleDraft.id}`} className="text-xs">
                        Padanan
                      </Label>
                      <div className="flex items-center gap-1.5">
                        {/* Mobile-only toggle mode teks (Dari Daftar / Usulkan) dibatasi | di kiri pemilih bahasa */}
                        <div className="flex items-center gap-1.5 sm:hidden">
                          <button
                            type="button"
                            onClick={() => setIsFreeProposal((v) => !v)}
                            className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                            title="Ganti mode kontribusi"
                          >
                            {isFreeProposal ? "Dari daftar" : "Usul"}
                          </button>
                          <span className="text-xs text-border" aria-hidden="true">
                            |
                          </span>
                        </div>
                        {languages.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:text-foreground sm:hidden"
                                aria-label="Pilih bahasa daerah"
                                title="Pilih bahasa daerah"
                              >
                                <Globe2 className="h-3.5 w-3.5 text-primary" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" side="top" className="w-48">
                              <DropdownMenuLabel className="text-xs text-muted-foreground">
                                Pilih Bahasa
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              {languages.map((l) => (
                                <DropdownMenuItem
                                  key={l.code}
                                  onClick={() => {
                                    setSelectedLang(l.code);
                                    setDrafts([createEmptyDraft()]);
                                  }}
                                  className="flex items-center justify-between"
                                >
                                  <span
                                    className={
                                      l.code === selectedLang ? "font-semibold text-primary" : ""
                                    }
                                  >
                                    {l.name}
                                  </span>
                                  {l.code === selectedLang && (
                                    <Check className="h-3.5 w-3.5 text-primary" />
                                  )}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowOptional((v) => !v)}
                          title={showOptional ? "Sembunyikan dialek & catatan" : "Tambah dialek & catatan"}
                          aria-label={showOptional ? "Sembunyikan dialek & catatan" : "Tambah dialek & catatan"}
                          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition ${
                            showOptional
                              ? "border-primary/30 bg-secondary text-primary"
                              : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Opsional</span>
                        </button>
                        <button
                          type="button"
                          onClick={addDraftRow}
                          title="Tambah banyak padanan"
                          aria-label="Tambah banyak padanan"
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2 text-xs font-medium text-primary transition hover:bg-secondary"
                        >
                          <ListPlus className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Banyak</span>
                        </button>
                      </div>
                    </div>
                    <Textarea
                      id={`padanan-${singleDraft.id}`}
                      required
                      rows={2}
                      value={singleDraft.sourceText}
                      onChange={(e) => updateDraft(singleDraft.id, "sourceText", e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.form?.requestSubmit();
                        }
                      }}
                      placeholder="Ketik padanan bahasa daerah di sini..."
                      className="min-h-[60px] resize-none bg-card text-sm sm:min-h-[76px] sm:resize-y"
                    />
                  </div>
                </>
              )}

              {!tsVerifiedSession && (
                <TurnstileWidget onToken={setTurnstileToken} className="pt-1" />
              )}

              <div className="flex items-center gap-2 sm:justify-between">
                {!isFreeProposal && prompt ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 flex-1 rounded-xl px-3 text-xs sm:h-10 sm:flex-initial sm:px-4 sm:text-sm"
                    onClick={handleSkip}
                    disabled={loading}
                  >
                    <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span>
                      Lewati<span className="hidden sm:inline"> Soal</span>
                    </span>
                  </Button>
                ) : (
                  <div className="hidden sm:block" />
                )}
                <Button
                  type="submit"
                  className="h-9 flex-1 rounded-xl px-3 text-xs sm:h-10 sm:flex-initial sm:px-6 sm:text-sm"
                  disabled={loading || (!isFreeProposal && !prompt)}
                >
                  <Send className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>
                    {loading ? (
                      "Mengirim..."
                    ) : isMultiDraft ? (
                      `Kirim ${drafts.length}`
                    ) : (
                      <>
                        Kirim<span className="hidden sm:inline"> Kontribusi</span>
                      </>
                    )}
                  </span>
                </Button>
              </div>
            </div>
          </form>
        </SurfacePanel>

        {/* Right Side Info & Progress Panels (4 cols, tampil di desktop) */}
        <div className="hidden space-y-5 lg:col-span-4 lg:block">
          <SurfacePanel className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Progres Sesi Ini
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-4xl font-bold tabular-nums text-primary">{sessionCount}</span>
              <span className="text-sm text-muted-foreground">padanan terkirim</span>
            </div>
            <div className="mt-4 border-t pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  Akun: <strong className="text-foreground">{user.name}</strong>
                </span>
                <Link
                  to="/dashboard/history"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Riwayat <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </SurfacePanel>

          <SurfacePanel className="space-y-3.5 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Compass className="h-4 w-4 text-primary" />
              Panduan Singkat Relawan
            </div>
            <ul className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Punya lebih dari satu padanan? Klik <strong>Banyak</strong> untuk mengirim
                  beberapa padanan sekaligus.
                </span>
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Ingin menambahkan dialek kampung atau catatan konteks? Klik{" "}
                  <strong>Opsional</strong> di atas kolom padanan.
                </span>
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Ragu dengan soal yang tampil? Tekan <strong>Lewati</strong> untuk lanjut ke soal
                  berikutnya.
                </span>
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>Semua kiriman akan diperiksa terlebih dahulu agar kamus bahasa tetap akurat.</span>
              </li>
            </ul>
          </SurfacePanel>
        </div>
      </div>
      {/* Modal Progres Sesi (Mobile / Tablet) */}
      <Modal
        open={showProgressModal}
        title="Progres Sesi Ini"
        onClose={() => setShowProgressModal(false)}
      >
        <div className="space-y-4">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tabular-nums text-primary">{sessionCount}</span>
            <span className="text-sm text-muted-foreground">padanan terkirim</span>
          </div>
          <div className="flex items-center justify-between border-t pt-3 text-xs">
            <span className="text-muted-foreground">
              Akun: <strong className="text-foreground">{user.name}</strong>
            </span>
            <Link
              to="/dashboard/history"
              onClick={() => setShowProgressModal(false)}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              Riwayat Saya <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </Modal>
      {/* Modal Panduan Singkat (Mobile / Tablet) */}
      <Modal
        open={showGuideModal}
        title="Panduan Singkat Relawan"
        onClose={() => setShowGuideModal(false)}
      >
        <ul className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Punya lebih dari satu padanan? Klik ikon <strong>Banyak</strong> untuk mengirim
              beberapa padanan sekaligus.
            </span>
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Ingin menambahkan dialek atau catatan konteks? Klik ikon <strong>Opsional</strong> di
              atas kolom padanan.
            </span>
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Ragu dengan soal yang tampil? Tekan <strong>Lewati</strong> untuk lanjut ke soal
              berikutnya.
            </span>
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>Semua kiriman akan diperiksa terlebih dahulu agar kamus bahasa tetap akurat.</span>
          </li>
        </ul>
      </Modal>
    </div>
  );
}
