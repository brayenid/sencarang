import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Globe2,
  Plus,
  Send,
  ShieldCheck,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { LanguageItem, PromptItem } from "@dayak/shared";
import { apiFetch } from "@/lib/api";
import { formatCategory, formatUnitType } from "@/lib/labels";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { SurfacePanel } from "@/components/ui/page-container";
import { Alert, Badge, Input, Label } from "@/components/ui/primitives";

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
      setFeedback(
        `Terima kasih! ${validDrafts.length} padanan berhasil dikirim dan menunggu pemeriksaan.`
      );
      setDrafts([createEmptyDraft()]);
      setFreeTargetText("");
      if (!isFreeProposal) {
        await loadNextPrompt(selectedLang);
      }
    } catch (err) {
      setError((err as Error).message);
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

  return (
    <div className="space-y-5">
      {/* Baris Header Fungsional & Ringkas (Responsif Mobile) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Kontribusi Padanan Bahasa
          </h1>
          <p className="text-sm text-muted-foreground">
            {activeLangObj?.name ?? selectedLang} &rarr; Bahasa Indonesia
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {languages.length > 0 && (
            <div className="inline-flex h-10 w-full items-center gap-2 rounded-xl border border-border/80 bg-card px-3.5 text-xs shadow-sm sm:w-auto">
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

          <div className="grid h-10 w-full grid-cols-2 items-center rounded-xl border border-border/80 bg-card p-1 shadow-sm sm:inline-flex sm:w-auto">
            <button
              type="button"
              onClick={() => setIsFreeProposal(false)}
              className={`h-full rounded-lg px-3.5 text-xs font-semibold transition ${
                !isFreeProposal
                  ? "bg-primary text-primary-foreground shadow-sm"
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
                  ? "bg-primary text-primary-foreground shadow-sm"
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
        {/* Main Contribution Form (8 cols) */}
        <SurfacePanel className="overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-6 py-4">
            <div className="flex items-center gap-2 font-semibold">
              <BookOpen className="h-4 w-4 text-primary" />
              <span>{activeLangObj?.name ?? selectedLang} &rarr; Bahasa Indonesia</span>
            </div>
            {prompt && !isFreeProposal && (
              <div className="flex gap-1.5">
                <Badge variant="outline">{formatCategory(prompt.category)}</Badge>
                <Badge variant="secondary">{formatUnitType(prompt.unit_type)}</Badge>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 p-4 sm:p-6">
            {!isFreeProposal ? (
              <div
                key={prompt?.id ?? "empty"}
                className="animate-fade-in-up rounded-xl border border-primary/15 bg-secondary/45 p-5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Teks Bahasa Indonesia
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {prompt ? prompt.source_text : "Semua soal aktif telah selesai untuk sesi ini."}
                </p>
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
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="word">Kata</option>
                    <option value="phrase">Frasa</option>
                    <option value="sentence">Kalimat</option>
                  </select>
                </div>
              </div>
            )}

            {/* Daftar Multi-Padanan */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>
                  Padanan dalam {activeLangObj?.name ?? selectedLang} ({drafts.length})
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg text-xs"
                  onClick={addDraftRow}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Padanan Lain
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
                    {drafts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDraftRow(draft.id)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Hapus baris padanan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`padanan-${draft.id}`} className="text-xs">
                      Padanan Bahasa Daerah
                    </Label>
                    <Input
                      id={`padanan-${draft.id}`}
                      required
                      value={draft.sourceText}
                      onChange={(e) => updateDraft(draft.id, "sourceText", e.target.value)}
                      placeholder="Ketik padanan bahasa daerah di sini..."
                      className="bg-card"
                    />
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
                </div>
              ))}
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
              {!isFreeProposal && prompt ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full rounded-xl sm:w-auto"
                  onClick={handleSkip}
                  disabled={loading}
                >
                  <SkipForward className="h-4 w-4" />
                  Lewati Soal
                </Button>
              ) : (
                <div className="hidden sm:block" />
              )}
              <Button
                type="submit"
                size="lg"
                className="h-11 w-full rounded-xl px-6 sm:h-10 sm:w-auto"
                disabled={loading || (!isFreeProposal && !prompt)}
              >
                <Send className="h-4 w-4" />
                {loading
                  ? "Mengirim..."
                  : drafts.length > 1
                    ? `Kirim ${drafts.length} Padanan`
                    : "Kirim Kontribusi"}
              </Button>
            </div>
          </form>
        </SurfacePanel>

        {/* Right Side Info & Progress Panels (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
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
                  Punya lebih dari satu padanan atau variasi dialek? Klik{" "}
                  <strong>Tambah Padanan Lain</strong> untuk mengirim semuanya sekaligus.
                </span>
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Ragu dengan sebuah soal? Tekan <strong>Lewati Soal</strong> agar tidak jenuh.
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
    </div>
  );
}
