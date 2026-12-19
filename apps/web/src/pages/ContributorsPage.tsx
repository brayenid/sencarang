import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import type { LanguageItem, PaginatedResponse, UnitType, UserRole } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Input, Label } from "@/components/ui/primitives";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";

interface ContributorSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  total_contributions: number;
  verified_contributions: number;
  pending_contributions: number;
  rejected_contributions: number;
}

const PAGE_SIZE = 20;

/**
 * Halaman Daftar Kontributor (`/dashboard/contributors`).
 * Diurutkan dari kontributor terbanyak, dilengkapi Modal Kontribusi Cepat dari header dashboard.
 */
export function ContributorsPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [items, setItems] = useState<ContributorSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // State Modal Kontribusi Cepat
  const [quickOpen, setQuickOpen] = useState(false);
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [sourceLang, setSourceLang] = useState("tunjung");
  const [sourceText, setSourceText] = useState("");
  const [targetText, setTargetText] = useState("");
  const [unitType, setUnitType] = useState<UnitType>("word");
  const [dialect, setDialect] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const canAccess = user && (user.role === "sudo" || user.role === "admin" || user.role === "curator");

  useEffect(() => {
    const handler = () => setQuickOpen(true);
    window.addEventListener("sencarang:open-quick-contribute", handler);
    return () => window.removeEventListener("sencarang:open-quick-contribute", handler);
  }, []);

  useEffect(() => {
    apiFetch<{ data: LanguageItem[] }>("/api/languages?active=true")
      .then((res) => {
        setLanguages(res.data);
        const def = res.data.find((l) => l.is_default_contribute) ?? res.data[0];
        if (def) setSourceLang(def.code);
      })
      .catch(() => {});
  }, []);

  async function loadContributors(append = false) {
    setLoading(true);
    setError(null);
    try {
      const offset = append ? items.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        ...(search ? { search } : {}),
      });
      const res = await apiFetch<PaginatedResponse<ContributorSummary>>(`/api/contributors?${qs}`);
      setItems((prev) => (append ? [...prev, ...res.data] : res.data));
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
      loadContributors(false);
    }
  }, [canAccess]);

  async function handleQuickContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/contributions", {
        method: "POST",
        body: JSON.stringify({
          promptId: null,
          sourceLang,
          targetLang: "id",
          sourceText: sourceText.trim(),
          targetText: targetText.trim(),
          unitType,
          dialect: dialect.trim() || null,
          register: "neutral",
          contributorKey: user.id,
          contributorName: user.name,
          contributorNote: note.trim() || null,
        }),
      });
      setSourceText("");
      setTargetText("");
      setDialect("");
      setNote("");
      setQuickOpen(false);
      setNotice("Kontribusi cepat berhasil dikirim ke antrean kurasi.");
      await loadContributors(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat kontributor...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;

  const columns: DataTableColumn<ContributorSummary>[] = [
    {
      key: "name",
      header: "Kontributor",
      render: (c) => (
        <div>
          <p className="font-semibold text-foreground">{c.name}</p>
          <p className="text-xs text-muted-foreground">{c.email}</p>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total Kontribusi",
      align: "center",
      render: (c) => (
        <span className="text-base font-bold tabular-nums text-primary">
          {c.total_contributions}
        </span>
      ),
    },
    {
      key: "verified",
      header: "Disetujui",
      align: "center",
      render: (c) => (
        <Badge variant="default" className="tabular-nums">
          {c.verified_contributions}
        </Badge>
      ),
    },
    {
      key: "pending",
      header: "Menunggu",
      align: "center",
      render: (c) => (
        <Badge variant="secondary" className="tabular-nums">
          {c.pending_contributions}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Detail",
      align: "right",
      render: (c) => (
        <Button asChild size="sm" variant="outline" className="rounded-lg">
          <Link to={`/dashboard/contributors/${c.id}`}>
            Lihat Kontribusi
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-normal tracking-tight">Kontributor</h1>
        <p className="text-sm text-muted-foreground">
          Diurutkan berdasarkan jumlah kontribusi terbanyak.
        </p>
      </div>

      {notice && <Alert>{notice}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <DataTable
        columns={columns}
        data={items}
        rowKey={(c) => c.id}
        total={total}
        hasMore={hasMore}
        loading={loading && items.length === 0}
        loadingMore={loading && items.length > 0}
        onLoadMore={() => loadContributors(true)}
        toolbar={
          <>
            <Input
              placeholder="Cari nama atau email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-60"
            />
            <Button size="sm" variant="outline" onClick={() => loadContributors(false)}>
              <Search className="h-4 w-4" />
            </Button>
          </>
        }
      />

      {/* MODAL KONTRIBUSI CEPAT */}
      <Modal
        open={quickOpen}
        title="Kontribusi Cepat"
        description="Catat padanan bahasa daerah langsung dari dashboard; entri masuk antrean kurasi."
        onClose={() => setQuickOpen(false)}
      >
        <form onSubmit={handleQuickContribute} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qc-lang">Bahasa Daerah</Label>
              <select
                id="qc-lang"
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-type">Jenis</Label>
              <select
                id="qc-type"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as UnitType)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="word">Kata</option>
                <option value="phrase">Frasa</option>
                <option value="sentence">Kalimat</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qc-source">Padanan Bahasa Daerah</Label>
            <Input
              id="qc-source"
              required
              placeholder="Contoh: kuman"
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qc-target">Arti Bahasa Indonesia</Label>
            <Input
              id="qc-target"
              required
              placeholder="Contoh: makan"
              value={targetText}
              onChange={(e) => setTargetText(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qc-dialect">Dialek (Opsional)</Label>
              <Input
                id="qc-dialect"
                placeholder="Contoh: Tunjung Tengah"
                value={dialect}
                onChange={(e) => setDialect(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-note">Catatan (Opsional)</Label>
              <Input
                id="qc-note"
                placeholder="Konteks penggunaan"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Mengirim..." : "Kirim Kontribusi"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
