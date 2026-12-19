import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ClipboardPaste, Globe2, Plus, Send, Trash2 } from "lucide-react";
import type { LanguageItem, UnitType } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/primitives";

interface SheetRow {
  id: string;
  sourceText: string;
  targetText: string;
  unitType: UnitType;
  dialect: string;
  note: string;
}

function makeEmptyRow(): SheetRow {
  return {
    id: crypto.randomUUID(),
    sourceText: "",
    targetText: "",
    unitType: "word",
    dialect: "",
    note: "",
  };
}

function inferUnitType(text: string): UnitType {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 1) return "word";
  if (words <= 4) return "phrase";
  return "sentence";
}

/**
 * Halaman Input Massal bergaya Sheet Excel (`/dashboard/bulk-contribute`).
 * Dapat diakses oleh semua role yang login (`contributor`, `curator`, `admin`, `sudo`).
 * Mendukung copy-paste langsung dari Excel / Google Sheets (Tab-separated).
 */
export function BulkContributePage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [sourceLang, setSourceLang] = useState("tunjung");
  const [rows, setRows] = useState<SheetRow[]>(() => Array.from({ length: 5 }, makeEmptyRow));
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
        if (def) setSourceLang(def.code);
      })
      .catch(() => {});
  }, []);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat halaman...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;

  function updateRow(id: string, field: keyof Omit<SheetRow, "id">, value: string) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, [field]: value };
        if (field === "sourceText") {
          next.unitType = inferUnitType(value);
        }
        return next;
      })
    );
  }

  function addRows(count: number) {
    setRows((prev) => [...prev, ...Array.from({ length: count }, makeEmptyRow)]);
  }

  function removeRow(id: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  }

  /**
   * Menangani paste multi-baris dari Excel / Google Sheets (format TSV: kolom dipisah Tab).
   * Urutan kolom yang didukung: Padanan Daerah | Bahasa Indonesia | Dialek | Catatan
   */
  function handlePasteFromExcel(e: React.ClipboardEvent<HTMLInputElement>, rowIndex: number) {
    const pasted = e.clipboardData.getData("text");
    if (!pasted.includes("\t") && !pasted.includes("\n")) return;

    e.preventDefault();
    const lines = pasted
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setRows((prev) => {
      const next = [...prev];
      lines.forEach((line, i) => {
        const cols = line.split("\t").map((c) => c.trim());
        const targetIdx = rowIndex + i;
        const newRow: SheetRow = {
          id: next[targetIdx]?.id ?? crypto.randomUUID(),
          sourceText: cols[0] ?? "",
          targetText: cols[1] ?? "",
          unitType: inferUnitType(cols[0] ?? ""),
          dialect: cols[2] ?? "",
          note: cols[3] ?? "",
        };
        if (targetIdx < next.length) next[targetIdx] = newRow;
        else next.push(newRow);
      });
      return next;
    });
  }

  const filledRows = rows.filter((r) => r.sourceText.trim() && r.targetText.trim());

  async function handleSubmitAll() {
    if (filledRows.length === 0) {
      setError("Isi minimal satu baris (Padanan Daerah & Bahasa Indonesia).");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ data: { insertedCount: number } }>("/api/contributions/bulk", {
        method: "POST",
        body: JSON.stringify({
          sourceLang,
          targetLang: "id",
          rows: filledRows.map((r) => ({
            sourceText: r.sourceText,
            targetText: r.targetText,
            unitType: r.unitType,
            dialect: r.dialect || null,
            note: r.note || null,
          })),
        }),
      });
      setNotice(
        `Berhasil! ${res.data.insertedCount} baris kontribusi masuk ke antrean pemeriksaan.`
      );
      setRows(Array.from({ length: 5 }, makeEmptyRow));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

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

      {/* Header & Kontrol */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Tambah Banyak Sekaligus</h1>
          <p className="text-sm text-muted-foreground">
            Ketik langsung di tabel di bawah, atau salin beberapa baris dari Excel lalu tempel
            (Ctrl+V).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {languages.length > 0 && (
            <div className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-xs">
              <Globe2 className="h-3.5 w-3.5 text-primary" />
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                className="bg-transparent font-medium text-foreground outline-none"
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
            size="sm"
            className="h-9 rounded-lg"
            disabled={submitting || filledRows.length === 0}
            onClick={handleSubmitAll}
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Mengirim..." : `Kirim ${filledRows.length} Baris`}
          </Button>
        </div>
      </div>

      {notice && (
        <Alert className="flex items-center gap-2 border-primary/25 bg-secondary/60 text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{notice}</span>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}

      {/* Hint Paste Excel */}
      <div className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/30 px-3.5 py-2 text-xs text-muted-foreground">
        <ClipboardPaste className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span>
          Tips: Salin kolom dari Excel dengan urutan{" "}
          <strong className="text-foreground">
            Padanan Daerah &rarr; Bahasa Indonesia &rarr; Dialek &rarr; Catatan
          </strong>{" "}
          lalu tempel (Ctrl+V) di kolom pertama.
        </span>
      </div>

      {/* Spreadsheet Table */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-xs font-medium text-muted-foreground">
                <th className="w-10 border-r px-2 py-2.5 text-center">#</th>
                <th className="min-w-[180px] border-r px-3 py-2.5">Padanan Daerah *</th>
                <th className="min-w-[180px] border-r px-3 py-2.5">Bahasa Indonesia *</th>
                <th className="w-28 border-r px-3 py-2.5">Jenis</th>
                <th className="min-w-[140px] border-r px-3 py-2.5">Dialek</th>
                <th className="min-w-[160px] border-r px-3 py-2.5">Catatan</th>
                <th className="w-10 px-2 py-2.5 text-center" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-muted/20">
                  <td className="border-r bg-muted/20 px-2 py-1 text-center text-xs tabular-nums text-muted-foreground">
                    {idx + 1}
                  </td>
                  <td className="border-r p-0">
                    <input
                      type="text"
                      value={row.sourceText}
                      onChange={(e) => updateRow(row.id, "sourceText", e.target.value)}
                      onPaste={(e) => handlePasteFromExcel(e, idx)}
                      placeholder="Contoh: kuman"
                      className="h-9 w-full bg-transparent px-3 text-sm outline-none focus:bg-primary/5"
                    />
                  </td>
                  <td className="border-r p-0">
                    <input
                      type="text"
                      value={row.targetText}
                      onChange={(e) => updateRow(row.id, "targetText", e.target.value)}
                      placeholder="Contoh: makan"
                      className="h-9 w-full bg-transparent px-3 text-sm outline-none focus:bg-primary/5"
                    />
                  </td>
                  <td className="border-r p-0">
                    <select
                      value={row.unitType}
                      onChange={(e) => updateRow(row.id, "unitType", e.target.value)}
                      className="h-9 w-full bg-transparent px-2 text-xs outline-none focus:bg-primary/5"
                    >
                      <option value="word">Kata</option>
                      <option value="phrase">Frasa</option>
                      <option value="sentence">Kalimat</option>
                    </select>
                  </td>
                  <td className="border-r p-0">
                    <input
                      type="text"
                      value={row.dialect}
                      onChange={(e) => updateRow(row.id, "dialect", e.target.value)}
                      placeholder="Opsional"
                      className="h-9 w-full bg-transparent px-3 text-xs outline-none focus:bg-primary/5"
                    />
                  </td>
                  <td className="border-r p-0">
                    <input
                      type="text"
                      value={row.note}
                      onChange={(e) => updateRow(row.id, "note", e.target.value)}
                      placeholder="Opsional"
                      className="h-9 w-full bg-transparent px-3 text-xs outline-none focus:bg-primary/5"
                    />
                  </td>
                  <td className="px-1 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Hapus baris"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Sheet */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-3 py-2.5">
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => addRows(1)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah 1 Baris
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => addRows(5)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah 5 Baris
            </Button>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {filledRows.length} dari {rows.length} baris siap dikirim
          </span>
        </div>
      </div>
    </div>
  );
}
