import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, Loader2, RotateCcw, Save } from "lucide-react";
import type { LanguageItem, PaginatedResponse, UnitType } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/ui/filter-bar";
import { Alert } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

interface DictionaryEntry {
  id: string;
  source_lang: string;
  target_lang: string;
  unit_type: UnitType;
  dialect: string | null;
  source_text: string;
  target_text: string;
  contributor_note: string | null;
}

interface DraftRow {
  source_text: string;
  target_text: string;
  unit_type: UnitType;
  dialect: string;
  contributor_note: string;
}

const ALPHABETS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/**
 * Halaman Edit Massal Kamus (`/dashboard/dictionary/quick`).
 * Berkonsep sama dengan `/dashboard/curation/quick`: tampilan sheet padat,
 * tombol simpan massal di header, serta Load More yang tidak mengganggu baris yang sedang diubah.
 */
export function QuickDictionaryEditPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [selectedLang, setSelectedLang] = useState("tunjung");
  const [letter, setLetter] = useState("all");
  const [unitType, setUnitType] = useState("all");
  const [search, setSearch] = useState("");
  const [batchSize, setBatchSize] = useState(50);

  const [entries, setEntries] = useState<DictionaryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draftEdits, setDraftEdits] = useState<Record<string, DraftRow>>({});
  const [saving, setSaving] = useState(false);

  const canAccess = user && (user.role === "sudo" || user.role === "admin" || user.role === "curator");

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
        if (def) setSelectedLang(def.code);
      })
      .catch(() => {});
  }, []);

  async function loadBatch(append = false) {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const offset = append ? entries.length : 0;
      const qs = new URLSearchParams({
        lang: selectedLang,
        letter,
        unitType,
        limit: String(batchSize),
        offset: String(offset),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await apiFetch<PaginatedResponse<DictionaryEntry>>(`/api/dictionary?${qs}`);
      if (append) {
        setEntries((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
        });
      } else {
        setEntries(res.data);
      }
      setTotal(res.total);
      setHasMore(res.hasMore);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }

  const saveHandlerRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveHandlerRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (canAccess) {
      loadBatch(false);
    }
  }, [canAccess, selectedLang, letter, unitType, batchSize]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat halaman...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;

  const dirtyCount = Object.keys(draftEdits).length;

  function updateField(entry: DictionaryEntry, field: keyof DraftRow, value: string) {
    setDraftEdits((prev) => {
      const current = prev[entry.id] ?? {
        source_text: entry.source_text,
        target_text: entry.target_text,
        unit_type: entry.unit_type || "word",
        dialect: entry.dialect ?? "",
        contributor_note: entry.contributor_note ?? "",
      };
      return {
        ...prev,
        [entry.id]: { ...current, [field]: value },
      };
    });
  }

  async function handleSaveBatch() {
    const items = Object.entries(draftEdits).map(([id, d]) => ({
      id,
      sourceText: d.source_text,
      targetText: d.target_text,
      unitType: d.unit_type,
      dialect: d.dialect,
      contributorNote: d.contributor_note,
    }));
    if (items.length === 0) return;

    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: { updatedCount: number } }>("/api/dictionary/bulk-edit", {
        method: "PATCH",
        body: JSON.stringify({ items }),
      });
      setEntries((prev) =>
        prev.map((row) => {
          const d = draftEdits[row.id];
          if (!d) return row;
          return {
            ...row,
            source_text: d.source_text.trim(),
            target_text: d.target_text.trim(),
            unit_type: d.unit_type,
            dialect: d.dialect.trim() || null,
            contributor_note: d.contributor_note.trim() || null,
          };
        })
      );
      setDraftEdits({});
      toast.success(`Berhasil menyimpan ${res.data.updatedCount} perubahan kamus.`);
    } catch (err) {
      setError((err as Error).message);
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  saveHandlerRef.current = () => {
    if (!saving && dirtyCount > 0) {
      void handleSaveBatch();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/dashboard/dictionary">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Kamus
          </Link>
        </Button>
      </div>

      {/* Header & Tombol Simpan Massal (sama seperti /dashboard/curation/quick) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Edit Cepat Kamus</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            Ubah langsung beberapa baris seperti spreadsheet lalu simpan sekaligus. Total{" "}
            <strong className="text-foreground">{total}</strong> entri kamus.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirtyCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9"
              onClick={() => setDraftEdits({})}
              disabled={saving}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            className="h-9 rounded-lg px-4"
            disabled={saving || dirtyCount === 0}
            onClick={handleSaveBatch}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {saving ? "Menyimpan..." : `Simpan ${dirtyCount} Perubahan`}
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {/* FilterBar */}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        onSearchSubmit={() => loadBatch(false)}
        searchPlaceholder="Cari padanan, arti Indonesia, atau catatan..."
        activeFilterCount={
          (letter !== "all" ? 1 : 0) + (unitType !== "all" ? 1 : 0) + (batchSize !== 50 ? 1 : 0)
        }
        onResetFilters={() => {
          setLetter("all");
          setUnitType("all");
          setBatchSize(50);
        }}
      >
        {languages.length > 0 && (
          <select
            value={selectedLang}
            onChange={(e) => setSelectedLang(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        <select
          value={letter}
          onChange={(e) => setLetter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="all">Semua Abjad</option>
          {ALPHABETS.map((ch) => (
            <option key={ch} value={ch.toLowerCase()}>
              Huruf {ch}
            </option>
          ))}
        </select>
        <select
          value={unitType}
          onChange={(e) => setUnitType(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="all">Semua Jenis</option>
          <option value="word">Kata</option>
          <option value="phrase">Frasa</option>
          <option value="sentence">Kalimat</option>
        </select>
        <select
          value={batchSize}
          onChange={(e) => setBatchSize(Number(e.target.value))}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value={20}>20 baris</option>
          <option value={50}>50 baris</option>
          <option value={100}>100 baris</option>
        </select>
      </FilterBar>

      {/* Sheet Padat */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b bg-muted/50 text-[11px] font-medium text-muted-foreground">
                <th className="w-10 border-r px-2 py-2.5 text-center">#</th>
                <th className="w-44 border-r px-2.5 py-2.5">Padanan Daerah</th>
                <th className="w-56 border-r px-2.5 py-2.5">Bahasa Indonesia</th>
                <th className="w-28 border-r px-2.5 py-2.5">Jenis</th>
                <th className="w-36 border-r px-2.5 py-2.5">Dialek</th>
                <th className="px-2.5 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat kamus...
                    </span>
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    Tidak ada entri kamus yang sesuai filter.
                  </td>
                </tr>
              ) : (
                entries.map((row, idx) => {
                  const d = draftEdits[row.id];
                  const isDirty = Boolean(d);
                  saveHandlerRef.current = () => {
    if (!saving && dirtyCount > 0) {
      void handleSaveBatch();
    }
  };

  return (
                    <tr
                      key={row.id}
                      className={isDirty ? "bg-secondary/40" : "hover:bg-muted/20"}
                    >
                      <td className="border-r px-2 py-1 text-center tabular-nums text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="border-r p-0">
                        <input
                          type="text"
                          value={d ? d.source_text : row.source_text}
                          onChange={(ev) => updateField(row, "source_text", ev.target.value)}
                          className="h-8 w-full bg-transparent px-2.5 text-xs font-medium text-foreground outline-none focus:bg-background focus:ring-1 focus:ring-inset focus:ring-primary"
                        />
                      </td>
                      <td className="border-r p-0">
                        <input
                          type="text"
                          value={d ? d.target_text : row.target_text}
                          onChange={(ev) => updateField(row, "target_text", ev.target.value)}
                          className="h-8 w-full bg-transparent px-2.5 text-xs text-foreground outline-none focus:bg-background focus:ring-1 focus:ring-inset focus:ring-primary"
                        />
                      </td>
                      <td className="border-r p-0">
                        <select
                          value={d ? d.unit_type : (row.unit_type || "word")}
                          onChange={(ev) => updateField(row, "unit_type", ev.target.value)}
                          className="h-8 w-full bg-transparent px-2 text-xs text-foreground outline-none focus:bg-background focus:ring-1 focus:ring-inset focus:ring-primary"
                        >
                          <option value="word">Kata</option>
                          <option value="phrase">Frasa</option>
                          <option value="sentence">Kalimat</option>
                        </select>
                      </td>
                      <td className="border-r p-0">
                        <input
                          type="text"
                          value={d ? d.dialect : (row.dialect ?? "")}
                          onChange={(ev) => updateField(row, "dialect", ev.target.value)}
                          placeholder="Opsional"
                          className="h-8 w-full bg-transparent px-2.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/50 focus:bg-background focus:ring-1 focus:ring-inset focus:ring-primary"
                        />
                      </td>
                      <td className="p-0">
                        <input
                          type="text"
                          value={d ? d.contributor_note : (row.contributor_note ?? "")}
                          onChange={(ev) => updateField(row, "contributor_note", ev.target.value)}
                          placeholder="Catatan..."
                          className="h-8 w-full bg-transparent px-2.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/50 focus:bg-background focus:ring-1 focus:ring-inset focus:ring-primary"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Load More (tidak mengganggu state baris yang sedang diubah) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Menampilkan <strong className="text-foreground">{entries.length}</strong> dari{" "}
            <strong className="text-foreground">{total}</strong> entri
            {dirtyCount > 0 ? ` • ${dirtyCount} baris diubah` : ""}
          </span>
          {hasMore && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingMore}
              onClick={() => loadBatch(true)}
              className="h-8 rounded-lg px-3 text-xs"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memuat...
                </>
              ) : (
                "Muat Lebih Banyak"
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
