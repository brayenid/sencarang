import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import type { PaginatedResponse, TranslationEntry, UserRole } from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { formatStatus } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, Badge, Input } from "@/components/ui/primitives";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { FilterBar } from "@/components/ui/filter-bar";

interface ContributorProfile {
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
 * Halaman Detail Kontributor (`/dashboard/contributors/:id`).
 * Menampilkan profil ringkas dan daftar seluruh kontribusi milik kontributor tersebut
 * dengan filter status, pencarian, dan paginasi Load More.
 */
export function ContributorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useCurrentUser();
  const [profile, setProfile] = useState<ContributorProfile | null>(null);
  const [entries, setEntries] = useState<TranslationEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canAccess = user && (user.role === "sudo" || user.role === "admin" || user.role === "curator");

  useEffect(() => {
    if (!id || !canAccess) return;
    apiFetch<{ data: ContributorProfile }>(`/api/contributors/${id}`)
      .then((res) => setProfile(res.data))
      .catch((e) => setError((e as Error).message));
  }, [id, canAccess]);

  async function loadEntries(append = false) {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const offset = append ? entries.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        status: statusFilter,
        ...(search ? { search } : {}),
      });
      const res = await apiFetch<PaginatedResponse<TranslationEntry>>(
        `/api/contributors/${id}/contributions?${qs}`
      );
      setEntries((prev) => (append ? [...prev, ...res.data] : res.data));
      setTotal(res.total);
      setHasMore(res.hasMore);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id && canAccess) {
      loadEntries(false);
    }
  }, [id, canAccess, statusFilter]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat detail...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;

  const columns: DataTableColumn<TranslationEntry>[] = [
    {
      key: "pair",
      header: "Padanan",
      render: (e) => (
        <div>
          <p className="font-medium">
            {e.source_text} &rarr; {e.target_text}
          </p>
          {e.dialect && <p className="text-xs text-muted-foreground">Dialek: {e.dialect}</p>}
          {e.contributor_note && (
            <p className="text-xs text-muted-foreground">Catatan: {e.contributor_note}</p>
          )}
        </div>
      ),
    },
    {
      key: "lang",
      header: "Bahasa",
      render: (e) => <Badge variant="outline">{e.source_lang}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      render: (e) => (
        <Badge variant={e.status === "verified" ? "default" : "secondary"}>
          {formatStatus(e.status)}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/dashboard/contributors">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar Kontributor
          </Link>
        </Button>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {profile && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{profile.name}</h1>
            <p className="text-sm text-muted-foreground">{profile.email}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Total Kontribusi</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{profile.total_contributions}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Disetujui</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
                {profile.verified_contributions}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Menunggu</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
                {profile.pending_contributions}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Ditolak</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
                {profile.rejected_contributions}
              </p>
            </Card>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        data={entries}
        rowKey={(e) => e.id}
        total={total}
        hasMore={hasMore}
        loading={loading && entries.length === 0}
        loadingMore={loading && entries.length > 0}
        onLoadMore={() => loadEntries(true)}
        emptyMessage="Kontributor ini belum memiliki kiriman."
        toolbar={
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            onSearchSubmit={() => loadEntries(false)}
            searchPlaceholder="Cari kata atau kalimat..."
            activeFilterCount={statusFilter !== "all" ? 1 : 0}
            onResetFilters={() => setStatusFilter("all")}
          >
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu</option>
              <option value="verified">Terverifikasi</option>
              <option value="rejected">Ditolak</option>
            </select>
          </FilterBar>
        }
      />
    </div>
  );
}
