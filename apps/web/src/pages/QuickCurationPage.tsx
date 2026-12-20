import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, Check, CheckCheck, Loader2, Pencil, RotateCcw, Send, X } from "lucide-react";
import type { PaginatedResponse, TranslationEntry } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { formatUnitType } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/ui/filter-bar";
import { Modal } from "@/components/ui/modal";
import { Alert, Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

type Decision = "verified" | "rejected";

/**
 * Halaman Kurasi Cepat (`/dashboard/curation/quick`).
 * Memungkinkan kurator menandai banyak entri pending (Setujui / Tolak) di layar,
 * lalu menyimpannya sekaligus dalam 1 request (`PATCH /api/curation/bulk`).
 */
export function QuickCurationPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [items, setItems] = useState<TranslationEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "az" | "za">("az");
  const [batchSize, setBatchSize] = useState(50);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingItem, setEditingItem] = useState<TranslationEntry | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canAccess = user && (user.role === "sudo" || user.role === "admin" || user.role === "curator");

  async function loadBatch(append = false) {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const offset = append ? items.length : 0;
      const qs = new URLSearchParams({
        status: "pending",
        sort,
        limit: String(batchSize),
        offset: String(offset),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await apiFetch<PaginatedResponse<TranslationEntry>>(`/api/curation?${qs}`);
      if (append) {
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const fresh = res.data.filter((x) => !seen.has(x.id));
          return [...prev, ...fresh];
        });
      } else {
        setItems(res.data);
        setDecisions({});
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
  }, [canAccess, sort, batchSize]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat halaman...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;

  function toggleDecision(id: string, status: Decision) {
    setDecisions((prev) => {
      const next = { ...prev };
      if (next[id] === status) delete next[id];
      else next[id] = status;
      return next;
    });
  }

  function markAll(status: Decision) {
    const next: Record<string, Decision> = {};
    for (const item of items) {
      next[item.id] = status;
    }
    setDecisions(next);
  }

  const markedEntries = Object.entries(decisions).map(([id, status]) => ({ id, status }));
  const verifiedCount = markedEntries.filter((e) => e.status === "verified").length;
  const rejectedCount = markedEntries.filter((e) => e.status === "rejected").length;

  async function handleSaveBatch() {
    if (markedEntries.length === 0) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ data: { updatedCount: number } }>("/api/curation/bulk", {
        method: "PATCH",
        body: JSON.stringify({ items: markedEntries }),
      });
      setNotice(
        `Berhasil menyimpan ${res.data.updatedCount} keputusan (${verifiedCount} disetujui, ${rejectedCount} ditolak).`
      );
      await loadBatch(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/curation/${editingItem.id}/edit`, {
        method: "PATCH",
        body: JSON.stringify({
          sourceText: editingItem.source_text,
          targetText: editingItem.target_text,
          dialect: editingItem.dialect ?? "",
          contributorNote: editingItem.contributor_note ?? "",
        }),
      });
      // Perbarui baris secara lokal tanpa mereset pilihan Setujui/Tolak
      setItems((prev) =>
        prev.map((it) =>
          it.id === editingItem.id
            ? {
                ...it,
                source_text: editingItem.source_text,
                target_text: editingItem.target_text,
                dialect: editingItem.dialect,
                contributor_note: editingItem.contributor_note,
              }
            : it
        )
      );
      setEditingItem(null);
      toast.success("Entri berhasil diperbarui.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingEdit(false);
    }
  }

  saveHandlerRef.current = () => {
    if (!saving && markedEntries.length > 0) {
      void handleSaveBatch();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/dashboard/curation">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Antrean Kurasi
          </Link>
        </Button>
      </div>

      {/* Header & Aksi Simpan */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Kurasi Cepat</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            Tandai beberapa baris lalu simpan sekaligus. Tersisa{" "}
            <strong className="text-foreground">{total}</strong> entri menunggu.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          className="h-9 rounded-lg px-4"
          disabled={saving || markedEntries.length === 0}
          onClick={handleSaveBatch}
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {saving ? "Menyimpan..." : `Simpan ${markedEntries.length} Keputusan`}
        </Button>
      </div>

      {notice && <Alert>{notice}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      {/* Toolbar Filter & Tandai Semua */}
      <div className="space-y-2">
        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          onSearchSubmit={() => loadBatch(false)}
          searchPlaceholder="Cari kata..."
          activeFilterCount={(sort !== "az" ? 1 : 0) + (batchSize !== 50 ? 1 : 0)}
          onResetFilters={() => {
            setSort("az");
            setBatchSize(50);
          }}
        >
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "newest" | "az" | "za")}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="az">Urutkan A - Z</option>
            <option value="za">Urutkan Z - A</option>
            <option value="newest">Terbaru</option>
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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => markAll("verified")}
            disabled={items.length === 0}
          >
            <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
            Tandai Semua Setujui
          </Button>
          {markedEntries.length > 0 && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setDecisions({})}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Pilihan
            </Button>
          )}
        </div>
      </div>

      {/* Tabel Kurasi Cepat */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-xs font-medium text-muted-foreground">
                <th className="w-10 px-3 py-2.5 text-center">#</th>
                <th className="max-w-[340px] px-4 py-2.5">Padanan</th>
                <th className="w-24 px-4 py-2.5">Jenis</th>
                <th className="w-44 px-4 py-2.5 text-right">Keputusan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat antrean...
                    </span>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-muted-foreground">
                    Tidak ada entri menunggu kurasi.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const chosen = decisions[item.id];
                  saveHandlerRef.current = () => {
    if (!saving && markedEntries.length > 0) {
      void handleSaveBatch();
    }
  };

  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        chosen === "verified"
                          ? "bg-emerald-500/5"
                          : chosen === "rejected"
                            ? "bg-rose-500/5"
                            : "hover:bg-muted/20"
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center text-xs tabular-nums text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="max-w-[340px] px-4 py-2.5">
                        <div className="min-w-0 space-y-1 break-words">
                          <p className="font-medium leading-snug text-foreground">
                            {item.source_text}
                          </p>
                          <p className="flex items-start gap-1.5 text-xs leading-snug text-primary">
                            <span className="mt-0.5 inline-flex shrink-0 items-center rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-foreground">
                              ID
                            </span>
                            <span>{item.target_text}</span>
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="outline">{formatUnitType(item.unit_type || "word")}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                            onClick={() => setEditingItem({ ...item })}
                            title="Edit entri"
                            aria-label="Edit entri"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                            <button
                              type="button"
                              onClick={() => toggleDecision(item.id, "verified")}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                chosen === "verified"
                                  ? "bg-emerald-600 text-white shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleDecision(item.id, "rejected")}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                chosen === "rejected"
                                  ? "bg-rose-600 text-white shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <X className="h-3.5 w-3.5" />
                              Tolak
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Load More (tanpa mereset state keputusan yang sudah dipilih) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Menampilkan <strong className="text-foreground">{items.length}</strong> dari{" "}
            <strong className="text-foreground">{total}</strong> entri menunggu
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

      {/* Modal Edit Entri (tidak mengganggu state pilihan Setujui/Tolak) */}
      <Modal
        open={Boolean(editingItem)}
        title="Edit Entri Kurasi"
        onClose={() => setEditingItem(null)}
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="qc-edit-source">Padanan Bahasa Daerah</Label>
              <Input
                id="qc-edit-source"
                required
                value={editingItem.source_text}
                onChange={(e) => setEditingItem({ ...editingItem, source_text: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-edit-target">Arti Bahasa Indonesia</Label>
              <Input
                id="qc-edit-target"
                required
                value={editingItem.target_text}
                onChange={(e) => setEditingItem({ ...editingItem, target_text: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-edit-dialect">Dialek (Opsional)</Label>
              <Input
                id="qc-edit-dialect"
                value={editingItem.dialect ?? ""}
                onChange={(e) => setEditingItem({ ...editingItem, dialect: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-edit-note">Catatan (Opsional)</Label>
              <Textarea
                id="qc-edit-note"
                rows={3}
                value={editingItem.contributor_note ?? ""}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, contributor_note: e.target.value })
                }
                className="resize-y text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingItem(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
