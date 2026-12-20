import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Loader2, MoreHorizontal, Pencil, RotateCcw, Save, Trash2 } from "lucide-react";
import type { LanguageItem, PaginatedResponse, UnitType } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { formatUnitType } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FilterBar } from "@/components/ui/filter-bar";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { Alert, Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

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

const ALPHABETS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const PAGE_SIZE = 20;

/**
 * Halaman Kamus Leksikal Dashboard (`/dashboard/dictionary`).
 * Menampilkan entri terverifikasi (`verified`) dalam bentuk tabel reusable dengan filter & Load More.
 */
export function DictionaryPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [selectedLang, setSelectedLang] = useState<string>("tunjung");
  const [letter, setLetter] = useState<string>("all");
  const [unitType, setUnitType] = useState<string>("all");
  const [search, setSearch] = useState<string>("");

  const [entries, setEntries] = useState<DictionaryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<DictionaryEntry | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DictionaryEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Mode Edit Massal (inline) — state `draftEdits` tetap terjaga saat Load More
  const [bulkMode, setBulkMode] = useState(false);
  const [draftEdits, setDraftEdits] = useState<
    Record<string, { source_text: string; target_text: string; dialect: string }>
  >({});
  const [savingBulk, setSavingBulk] = useState(false);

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

  async function loadDictionary(append = false) {
    setLoading(true);
    setError(null);
    try {
      const offset = append ? entries.length : 0;
      const qs = new URLSearchParams({
        lang: selectedLang,
        letter,
        unitType,
        limit: String(PAGE_SIZE),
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
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canAccess) {
      loadDictionary(false);
    }
  }, [canAccess, selectedLang, letter, unitType]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat kamus...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/curation/${editingEntry.id}/edit`, {
        method: "PATCH",
        body: JSON.stringify({
          sourceText: editingEntry.source_text,
          targetText: editingEntry.target_text,
          dialect: editingEntry.dialect ?? "",
          contributorNote: editingEntry.contributor_note ?? "",
        }),
      });
      setEditingEntry(null);
      toast.success("Entri kamus berhasil diperbarui.");
      await loadDictionary(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/curation/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      toast.success("Entri kamus berhasil dihapus.");
      await loadDictionary(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  const dirtyCount = Object.keys(draftEdits).length;

  function updateBulkField(
    entry: DictionaryEntry,
    field: "source_text" | "target_text" | "dialect",
    value: string
  ) {
    setDraftEdits((prev) => {
      const current = prev[entry.id] ?? {
        source_text: entry.source_text,
        target_text: entry.target_text,
        dialect: entry.dialect ?? "",
      };
      return {
        ...prev,
        [entry.id]: { ...current, [field]: value },
      };
    });
  }

  async function handleSaveBulkEdits() {
    const items = Object.entries(draftEdits).map(([id, d]) => ({
      id,
      sourceText: d.source_text,
      targetText: d.target_text,
      dialect: d.dialect,
    }));
    if (items.length === 0) return;

    setSavingBulk(true);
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
            dialect: d.dialect.trim() || null,
          };
        })
      );
      setDraftEdits({});
      toast.success(`Berhasil menyimpan ${res.data.updatedCount} perubahan kamus.`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingBulk(false);
    }
  }

  const columns: DataTableColumn<DictionaryEntry>[] = [
    {
      key: "source_text",
      header: "Kata / Padanan Daerah",
      render: (e) => {
        if (bulkMode) {
          const d = draftEdits[e.id];
          return (
            <div className="space-y-1">
              <Input
                value={d ? d.source_text : e.source_text}
                onChange={(ev) => updateBulkField(e, "source_text", ev.target.value)}
                className={`h-8 text-xs ${d ? "border-primary/60 bg-secondary/40" : ""}`}
              />
              <Input
                value={d ? d.dialect : (e.dialect ?? "")}
                onChange={(ev) => updateBulkField(e, "dialect", ev.target.value)}
                placeholder="Dialek (opsional)"
                className="h-7 text-[11px]"
              />
            </div>
          );
        }
        return (
          <div>
            <p className="font-medium text-foreground">{e.source_text}</p>
            {e.dialect && <p className="text-xs text-muted-foreground">Dialek: {e.dialect}</p>}
          </div>
        );
      },
    },
    {
      key: "target_text",
      header: "Bahasa Indonesia",
      render: (e) => {
        if (bulkMode) {
          const d = draftEdits[e.id];
          return (
            <Input
              value={d ? d.target_text : e.target_text}
              onChange={(ev) => updateBulkField(e, "target_text", ev.target.value)}
              className={`h-8 text-xs ${d ? "border-primary/60 bg-secondary/40" : ""}`}
            />
          );
        }
        return (
          <div>
            <p className="text-foreground">{e.target_text}</p>
            {e.contributor_note && (
              <p className="line-clamp-1 text-xs text-muted-foreground">{e.contributor_note}</p>
            )}
          </div>
        );
      },
    },
    {
      key: "unit_type",
      header: "Jenis",
      render: (e) => <Badge variant="outline">{formatUnitType(e.unit_type || "word")}</Badge>,
    },
    {
      key: "lang",
      header: "Bahasa",
      render: (e) => <Badge variant="secondary">{e.source_lang}</Badge>,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (e) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Aksi entri">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditingEntry({ ...e })}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setDeleteTarget(e)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Kamus</h1>
          <p className="text-sm text-muted-foreground">
            Daftar kosakata dan padanan bahasa yang siap digunakan, diurutkan A - Z.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {bulkMode && dirtyCount > 0 && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => setDraftEdits({})}
                disabled={savingBulk}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-lg px-3 text-xs"
                onClick={handleSaveBulkEdits}
                disabled={savingBulk}
              >
                {savingBulk ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {savingBulk ? "Menyimpan..." : `Simpan ${dirtyCount} Perubahan`}
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant={bulkMode ? "secondary" : "outline"}
            className="h-8 rounded-lg px-3 text-xs"
            onClick={() => setBulkMode((v) => !v)}
          >
            <Pencil className="h-3.5 w-3.5" />
            {bulkMode ? "Selesai Edit Massal" : "Edit Massal"}
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <DataTable
        columns={columns}
        data={entries}
        rowKey={(e) => e.id}
        total={total}
        hasMore={hasMore}
        loading={loading && entries.length === 0}
        loadingMore={loading && entries.length > 0}
        onLoadMore={() => loadDictionary(true)}
        emptyMessage="Belum ada entri terverifikasi yang sesuai filter."
        toolbar={
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            onSearchSubmit={() => loadDictionary(false)}
            searchPlaceholder="Cari kata daerah / Indonesia..."
            activeFilterCount={(letter !== "all" ? 1 : 0) + (unitType !== "all" ? 1 : 0)}
            onResetFilters={() => {
              setLetter("all");
              setUnitType("all");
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
          </FilterBar>
        }
      />

      {/* Modal Edit Entri Kamus */}
      <Modal
        open={Boolean(editingEntry)}
        title="Edit Entri Kamus"
        onClose={() => setEditingEntry(null)}
      >
        {editingEntry && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dict-edit-source">Padanan Bahasa Daerah</Label>
              <Input
                id="dict-edit-source"
                required
                value={editingEntry.source_text}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, source_text: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dict-edit-target">Arti Bahasa Indonesia</Label>
              <Input
                id="dict-edit-target"
                required
                value={editingEntry.target_text}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, target_text: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dict-edit-dialect">Dialek (Opsional)</Label>
              <Input
                id="dict-edit-dialect"
                value={editingEntry.dialect ?? ""}
                onChange={(e) => setEditingEntry({ ...editingEntry, dialect: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dict-edit-note">Catatan (Opsional)</Label>
              <Textarea
                id="dict-edit-note"
                rows={3}
                value={editingEntry.contributor_note ?? ""}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, contributor_note: e.target.value })
                }
                className="resize-y text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingEntry(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Entri Kamus"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.source_text} → ${deleteTarget?.target_text}" secara permanen?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
