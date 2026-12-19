import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Archive, Check, Inbox, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmModal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

interface FeedbackItem {
  id: string;
  name: string | null;
  contact: string | null;
  category: "saran" | "bug" | "bahasa" | "lainnya";
  message: string;
  status: "new" | "read" | "archived";
  created_at: string;
  user_name: string | null;
  user_email: string | null;
}

const CATEGORY_LABEL: Record<string, string> = {
  saran: "Saran & Ide",
  bahasa: "Usulan Bahasa",
  bug: "Kendala Teknis",
  lainnya: "Lainnya",
};

const STATUS_LABEL: Record<string, string> = {
  new: "Baru",
  read: "Dibaca",
  archived: "Arsip",
};

/**
 * Halaman Dashboard Saran & Masukan (`/dashboard/feedback`).
 * Menampilkan masukan 1 arah dari publik untuk kurator, admin, dan sudo.
 */
export function FeedbackDashboardPage() {
  const { user, loading: authLoading } = useCurrentUser();
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [total, setTotal] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "read" | "archived">("all");
  const [loading, setLoading] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isAdmin = user?.role === "sudo" || user?.role === "admin";
  const isCurator = isAdmin || user?.role === "curator";

  async function loadFeedback(filter = statusFilter) {
    setLoading(true);
    try {
      const res = await apiFetch<{
        data: FeedbackItem[];
        total: number;
        newCount: number;
      }>(`/api/feedback?status=${filter}&limit=50`);
      setItems(res.data);
      setTotal(res.total);
      setNewCount(res.newCount);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isCurator) loadFeedback(statusFilter);
  }, [isCurator, statusFilter]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat masukan...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isCurator) return <Navigate to="/dashboard" replace />;

  async function handleSetStatus(id: string, status: "new" | "read" | "archived") {
    try {
      await apiFetch(`/api/feedback/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadFeedback(statusFilter);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/feedback/${deleteId}`, { method: "DELETE" });
      setDeleteId(null);
      toast.success("Masukan dihapus.");
      await loadFeedback(statusFilter);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Saran &amp; Masukan</h1>
          <p className="text-xs text-muted-foreground">
            Total {total} masukan ({newCount} baru belum dibaca).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "new", "read", "archived"] as const).map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              className="h-8 rounded-lg px-3 text-xs"
              onClick={() => setStatusFilter(st)}
            >
              {st === "all" ? "Semua" : STATUS_LABEL[st]}
              {st === "new" && newCount > 0 ? ` (${newCount})` : ""}
            </Button>
          ))}
        </div>
      </div>

      {loading && items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Memuat daftar masukan...</p>
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <Inbox className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">Belum ada saran atau masukan di kategori ini.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="space-y-2.5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={item.status === "new" ? "default" : "secondary"}>
                    {STATUS_LABEL[item.status] ?? item.status}
                  </Badge>
                  <Badge variant="outline">{CATEGORY_LABEL[item.category] ?? item.category}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.created_at).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {item.status !== "read" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleSetStatus(item.id, "read")}
                      title="Tandai sudah dibaca"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Dibaca
                    </Button>
                  )}
                  {item.status !== "archived" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-muted-foreground"
                      onClick={() => handleSetStatus(item.id, "archived")}
                      title="Arsipkan"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Arsip
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleteId(item.id)}
                      title="Hapus permanen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {item.message}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
                <span>
                  Pengirim:{" "}
                  <strong className="text-foreground">
                    {item.name || item.user_name || "Anonim"}
                  </strong>
                </span>
                {(item.contact || item.user_email) && (
                  <span>Kontak: {item.contact || item.user_email}</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteId)}
        title="Hapus Masukan"
        message="Apakah Anda yakin ingin menghapus masukan ini secara permanen?"
        loading={deleting}
        onCancel={() => setDeleteId(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
