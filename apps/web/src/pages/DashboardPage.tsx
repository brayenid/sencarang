import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  GitBranch,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  DashboardSummary,
  LanguageItem,
  PaginatedResponse,
  PromptItem,
  TranslationEntry,
  UserRecord,
  UserRole,
} from "@dayak/shared";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { formatCategory, formatStatus, formatUnitType } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { FilterBar } from "@/components/ui/filter-bar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmModal, Modal } from "@/components/ui/modal";

export type DashboardSection =
  | "overview"
  | "my-history"
  | "curation"
  | "prompts"
  | "languages"
  | "users";

const PAGE_SIZE = 20;

function StatusChip({ status }: { status: "pending" | "verified" | "rejected" }) {
  const map = {
    pending: "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30",
    verified: "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30",
    rejected: "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${map[status]}`}
    >
      {formatStatus(status)}
    </span>
  );
}

/**
 * Dashboard Terpadu dengan Reusable DataTable, Paginasi Load More, Filter,
 * Modal Edit, dan Modal Konfirmasi Hapus.
 */
export function DashboardPage({ section = "overview" }: { section?: DashboardSection }) {
  const { user, loading } = useCurrentUser();
  const activeTab = section;
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- State: Riwayat Kontribusi Saya ---
  const [myEntries, setMyEntries] = useState<TranslationEntry[]>([]);
  const [myTotal, setMyTotal] = useState(0);
  const [myHasMore, setMyHasMore] = useState(false);
  const [myStatusFilter, setMyStatusFilter] = useState("all");
  const [mySearch, setMySearch] = useState("");
  const [myLoading, setMyLoading] = useState(false);

  // --- State: Kurasi ---
  const [curationItems, setCurationItems] = useState<TranslationEntry[]>([]);
  const [curationTotal, setCurationTotal] = useState(0);
  const [curationHasMore, setCurationHasMore] = useState(false);
  const [curationStatus, setCurationStatus] = useState<"all" | "pending" | "verified" | "rejected">("pending");
  const [curationUnitType, setCurationUnitType] = useState("all");
  const [curationSort, setCurationSort] = useState<"newest" | "az" | "za">("newest");
  const [curationSearch, setCurationSearch] = useState("");
  const [curationLoading, setCurationLoading] = useState(false);

  // --- State: Bank Soal ---
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [promptsTotal, setPromptsTotal] = useState(0);
  const [promptsHasMore, setPromptsHasMore] = useState(false);
  const [promptSearch, setPromptSearch] = useState("");
  const [promptCategoryFilter, setPromptCategoryFilter] = useState("all");
  const [promptTypeFilter, setPromptTypeFilter] = useState("all");
  const [promptsLoading, setPromptsLoading] = useState(false);

  const [newPromptText, setNewPromptText] = useState("");
  const [newPromptCategory, setNewPromptCategory] = useState("budaya_sosial");
  const [newPromptType, setNewPromptType] = useState<"word" | "phrase" | "sentence">("word");
  const [createPromptModalOpen, setCreatePromptModalOpen] = useState(false);

  // --- State: Master Bahasa ---
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [newLangCode, setNewLangCode] = useState("");
  const [newLangName, setNewLangName] = useState("");
  const [createLangModalOpen, setCreateLangModalOpen] = useState(false);

  // --- State: Modal Kontribusi Cepat (di /dashboard/curation) ---
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickLang, setQuickLang] = useState("tunjung");
  const [quickSource, setQuickSource] = useState("");
  const [quickTarget, setQuickTarget] = useState("");
  const [quickUnitType, setQuickUnitType] = useState<"word" | "phrase" | "sentence">("word");
  const [quickDialect, setQuickDialect] = useState("");
  const [quickNote, setQuickNote] = useState("");

  // --- State: Pengguna & Role ---
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersHasMore, setUsersHasMore] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [usersLoading, setUsersLoading] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("contributor");
  const [createUserModalOpen, setCreateUserModalOpen] = useState(false);

  // --- State: Modal Edit & Modal Konfirmasi Hapus ---
  const [editingPrompt, setEditingPrompt] = useState<PromptItem | null>(null);
  const [editingEntry, setEditingEntry] = useState<TranslationEntry | null>(null);
  const [editingLang, setEditingLang] = useState<LanguageItem | null>(null);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "prompt" | "entry" | "own-entry" | "language" | "user";
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isSudo = user?.role === "sudo";
  const isAdmin = user?.role === "admin" || isSudo;
  const isCurator = user?.role === "curator" || isAdmin;

  async function loadSummary() {
    const res = await apiFetch<{ data: DashboardSummary }>("/api/dashboard/summary");
    setSummary(res.data);
  }

  async function loadMyHistory(append = false) {
    setMyLoading(true);
    try {
      const offset = append ? myEntries.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        status: myStatusFilter,
        ...(mySearch ? { search: mySearch } : {}),
      });
      const res = await apiFetch<PaginatedResponse<TranslationEntry>>(`/api/contributions/mine?${qs}`);
      setMyEntries((prev) => (append ? [...prev, ...res.data] : res.data));
      setMyTotal(res.total);
      setMyHasMore(res.hasMore);
    } finally {
      setMyLoading(false);
    }
  }

  async function loadCuration(append = false) {
    setCurationLoading(true);
    try {
      const offset = append ? curationItems.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        status: curationStatus,
        unitType: curationUnitType,
        sort: curationSort,
        ...(curationSearch ? { search: curationSearch } : {}),
      });
      const res = await apiFetch<PaginatedResponse<TranslationEntry>>(`/api/curation?${qs}`);
      setCurationItems((prev) => (append ? [...prev, ...res.data] : res.data));
      setCurationTotal(res.total);
      setCurationHasMore(res.hasMore);
    } finally {
      setCurationLoading(false);
    }
  }

  async function loadPrompts(append = false) {
    setPromptsLoading(true);
    try {
      const offset = append ? prompts.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        category: promptCategoryFilter,
        unitType: promptTypeFilter,
        ...(promptSearch ? { search: promptSearch } : {}),
      });
      const res = await apiFetch<PaginatedResponse<PromptItem>>(`/api/prompts?${qs}`);
      setPrompts((prev) => (append ? [...prev, ...res.data] : res.data));
      setPromptsTotal(res.total);
      setPromptsHasMore(res.hasMore);
    } finally {
      setPromptsLoading(false);
    }
  }

  async function loadLanguages() {
    const res = await apiFetch<{ data: LanguageItem[] }>("/api/languages");
    setLanguages(res.data);
  }

  async function loadUsers(append = false) {
    setUsersLoading(true);
    try {
      const offset = append ? users.length : 0;
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        role: userRoleFilter,
        ...(userSearch ? { search: userSearch } : {}),
      });
      const res = await apiFetch<PaginatedResponse<UserRecord>>(`/api/users?${qs}`);
      setUsers((prev) => (append ? [...prev, ...res.data] : res.data));
      setUsersTotal(res.total);
      setUsersHasMore(res.hasMore);
    } finally {
      setUsersLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    loadSummary().catch((e) => setError(e.message));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (activeTab === "my-history") loadMyHistory(false).catch((e) => setError(e.message));
  }, [user, activeTab, myStatusFilter]);

  useEffect(() => {
    if (!user || !isCurator) return;
    if (activeTab === "curation") loadCuration(false).catch((e) => setError(e.message));
  }, [user, activeTab, curationStatus, curationUnitType, curationSort]);

  useEffect(() => {
    if (!user || !isCurator) return;
    if (activeTab === "prompts") loadPrompts(false).catch((e) => setError(e.message));
  }, [user, activeTab, promptCategoryFilter, promptTypeFilter]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    if (activeTab === "languages") loadLanguages().catch((e) => setError(e.message));
    if (activeTab === "users") loadUsers(false).catch((e) => setError(e.message));
  }, [user, activeTab, userRoleFilter]);

  useEffect(() => {
    const openUser = () => setCreateUserModalOpen(true);
    const openLang = () => setCreateLangModalOpen(true);
    const openPrompt = () => setCreatePromptModalOpen(true);
    const openQuick = () => setQuickOpen(true);
    window.addEventListener("sencarang:open-create-user", openUser);
    window.addEventListener("sencarang:open-create-language", openLang);
    window.addEventListener("sencarang:open-create-prompt", openPrompt);
    window.addEventListener("sencarang:open-quick-contribute", openQuick);
    return () => {
      window.removeEventListener("sencarang:open-create-user", openUser);
      window.removeEventListener("sencarang:open-create-language", openLang);
      window.removeEventListener("sencarang:open-create-prompt", openPrompt);
      window.removeEventListener("sencarang:open-quick-contribute", openQuick);
    };
  }, []);

  if (loading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat dashboard...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // --- Handlers: CRUD ---
  async function handleCurate(entryId: string, status: "verified" | "rejected") {
    setError(null);
    try {
      await apiFetch(`/api/curation/${entryId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`Entri ditetapkan sebagai ${status}.`);
      await Promise.all([loadCuration(false), loadSummary()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleQuickContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/contributions", {
        method: "POST",
        body: JSON.stringify({
          promptId: null,
          sourceLang: quickLang,
          targetLang: "id",
          sourceText: quickSource.trim(),
          targetText: quickTarget.trim(),
          unitType: quickUnitType,
          dialect: quickDialect.trim() || null,
          register: "neutral",
          contributorKey: user.id,
          contributorName: user.name,
          contributorNote: quickNote.trim() || null,
        }),
      });
      setQuickSource("");
      setQuickTarget("");
      setQuickDialect("");
      setQuickNote("");
      setQuickOpen(false);
      setNotice("Kontribusi cepat berhasil ditambahkan ke antrean kurasi.");
      await Promise.all([loadCuration(false), loadSummary()]);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleAddPrompt(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/prompts", {
        method: "POST",
        body: JSON.stringify({
          sourceText: newPromptText,
          category: newPromptCategory,
          unitType: newPromptType,
          difficulty: "basic",
          priority: 80,
          maxResponsesPerLang: 5,
        }),
      });
      setNewPromptText("");
      setCreatePromptModalOpen(false);
      setNotice("Soal baru berhasil ditambahkan.");
      await Promise.all([loadPrompts(false), loadSummary()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleSavePromptEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPrompt) return;
    setError(null);
    try {
      await apiFetch(`/api/prompts/${editingPrompt.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          sourceText: editingPrompt.source_text,
          category: editingPrompt.category,
          unitType: editingPrompt.unit_type,
          priority: Number(editingPrompt.priority),
          isActive: editingPrompt.is_active,
        }),
      });
      setEditingPrompt(null);
      setNotice("Soal berhasil diperbarui.");
      await loadPrompts(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleSaveEntryEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    setError(null);
    try {
      const endpoint =
        activeTab === "my-history"
          ? `/api/contributions/mine/${editingEntry.id}`
          : `/api/curation/${editingEntry.id}/edit`;
      await apiFetch(endpoint, {
        method: "PATCH",
        body: JSON.stringify({
          sourceText: editingEntry.source_text,
          targetText: editingEntry.target_text,
          unitType: editingEntry.unit_type,
          dialect: editingEntry.dialect,
          contributorNote: editingEntry.contributor_note,
        }),
      });
      setEditingEntry(null);
      setNotice("Entri terjemahan berhasil diperbarui.");
      if (activeTab === "my-history") await loadMyHistory(false);
      else await loadCuration(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleAddLanguage(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/languages", {
        method: "POST",
        body: JSON.stringify({
          code: newLangCode.trim().toLowerCase(),
          name: newLangName.trim(),
          isActive: false,
          sortOrder: 30,
        }),
      });
      setNewLangCode("");
      setNewLangName("");
      setCreateLangModalOpen(false);
      setNotice("Bahasa baru berhasil ditambahkan.");
      await loadLanguages();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleSaveLanguageEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLang) return;
    setError(null);
    try {
      await apiFetch(`/api/languages/${editingLang.code}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editingLang.name,
          isActive: editingLang.is_active,
          sortOrder: Number(editingLang.sort_order),
          grammarNotes: editingLang.grammar_notes ?? "",
        }),
      });
      setEditingLang(null);
      setNotice("Master bahasa berhasil diperbarui.");
      await Promise.all([loadLanguages(), loadSummary()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      if (deleteTarget.type === "prompt") {
        await apiFetch(`/api/prompts/${deleteTarget.id}`, { method: "DELETE" });
        await Promise.all([loadPrompts(false), loadSummary()]);
      } else if (deleteTarget.type === "entry") {
        await apiFetch(`/api/curation/${deleteTarget.id}`, { method: "DELETE" });
        await Promise.all([loadCuration(false), loadSummary()]);
      } else if (deleteTarget.type === "own-entry") {
        await apiFetch(`/api/contributions/mine/${deleteTarget.id}`, { method: "DELETE" });
        await Promise.all([loadMyHistory(false), loadSummary()]);
      } else if (deleteTarget.type === "language") {
        await apiFetch(`/api/languages/${deleteTarget.id}`, { method: "DELETE" });
        await Promise.all([loadLanguages(), loadSummary()]);
      } else if (deleteTarget.type === "user") {
        await apiFetch(`/api/users/${deleteTarget.id}`, { method: "DELETE" });
        await Promise.all([loadUsers(false), loadSummary()]);
      }
      setNotice(`Data "${deleteTarget.label}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({
          name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserRole("contributor");
      setCreateUserModalOpen(false);
      setNotice("Akun pengguna baru berhasil dibuat.");
      await Promise.all([loadUsers(false), loadSummary()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleChangeRole(targetUserId: string, role: UserRole) {
    setError(null);
    try {
      await apiFetch(`/api/users/${targetUserId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setNotice("Role pengguna berhasil diperbarui.");
      await loadUsers(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // --- Definisi Kolom Tabel Reusable ---
  const promptColumns: DataTableColumn<PromptItem>[] = [
    {
      key: "source_text",
      header: "Teks Soal (ID)",
      render: (p) => <span className="font-medium">{p.source_text}</span>,
    },
    {
      key: "category",
      header: "Kategori",
      render: (p) => <Badge variant="outline">{formatCategory(p.category)}</Badge>,
    },
    {
      key: "unit_type",
      header: "Satuan",
      render: (p) => <span className="text-muted-foreground">{formatUnitType(p.unit_type)}</span>,
    },
    {
      key: "priority",
      header: "Prioritas",
      align: "center",
      render: (p) => <span className="tabular-nums">{p.priority}</span>,
    },
    {
      key: "padanan",
      header: "Padanan (V/P)",
      align: "center",
      render: (p) => (
        <span className="tabular-nums text-xs">
          <strong className="text-emerald-700">{p.verified_count ?? 0}</strong> /{" "}
          <span className="text-amber-700">{p.pending_count ?? 0}</span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge variant={p.is_active ? "default" : "secondary"}>
          {p.is_active ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (p) => (
        <div className="inline-flex gap-1">
          <Button asChild size="sm" variant="ghost" title="Lihat Keterkaitan & Padanan">
            <Link to={`/dashboard/prompts/${p.id}`}>
              <GitBranch className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditingPrompt({ ...p })}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteTarget({ type: "prompt", id: p.id, label: p.source_text })}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const curationColumns: DataTableColumn<TranslationEntry>[] = [
    {
      key: "pair",
      header: "Padanan",
      className: "max-w-[260px] sm:max-w-[340px]",
      render: (item) => (
        <div className="min-w-0 space-y-1 break-words">
          <p className="font-medium leading-snug text-foreground">{item.source_text}</p>
          <p className="flex items-start gap-1.5 text-xs leading-snug text-primary">
            <span className="mt-0.5 inline-flex shrink-0 items-center rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-foreground">
              ID
            </span>
            <span>{item.target_text}</span>
          </p>
          <p className="truncate pt-0.5 text-[11px] text-muted-foreground">
            {item.source_lang}
            {item.dialect ? ` • ${item.dialect}` : ""} • {item.contributor_name || item.contributor_key}
          </p>
        </div>
      ),
    },
    {
      key: "unit_type",
      header: "Jenis",
      render: (item) => (
        <Badge variant="outline">{formatUnitType(item.unit_type || "word")}</Badge>
      ),
    },
    {
      key: "status",
      header: "Status & Audit",
      render: (item) => (
        <div className="space-y-1">
          <StatusChip status={item.status} />
          {item.reviewer_name && (
            <p className="text-[11px] text-muted-foreground">Kurator: {item.reviewer_name}</p>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (item) => (
        <div className="inline-flex items-center justify-end gap-1">
          {item.status === "pending" && (
            <>
              <Button
                size="sm"
                variant="secondary"
                title="Setujui"
                onClick={() => handleCurate(item.id, "verified")}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="destructive"
                title="Tolak"
                onClick={() => handleCurate(item.id, "rejected")}
              >
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Menu aksi">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setEditingEntry({ ...item })}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() =>
                  setDeleteTarget({
                    type: "entry",
                    id: item.id,
                    label: `${item.source_text} → ${item.target_text}`,
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const myHistoryColumns: DataTableColumn<TranslationEntry>[] = [
    {
      key: "pair",
      header: "Padanan",
      render: (e) => (
        <div>
          <p className="font-medium">
            {e.source_text} &rarr; {e.target_text}
          </p>
          {e.review_note && (
            <p className="text-xs text-muted-foreground">Catatan: {e.review_note}</p>
          )}
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: "contributor",
            header: "Kontributor",
            render: (e: TranslationEntry) => (
              <span className="text-xs text-muted-foreground">
                {e.contributor_name || e.contributor_key}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "lang",
      header: "Bahasa",
      render: (e) => <Badge variant="outline">{e.source_lang}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      render: (e) => <StatusChip status={e.status} />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (e) =>
        isSudo || e.status === "pending" ? (
          <div className="inline-flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditingEntry({ ...e })}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() =>
                setDeleteTarget({
                  type: "own-entry",
                  id: e.id,
                  label: `${e.source_text} → ${e.target_text}`,
                })
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Terkunci</span>
        ),
    },
  ];

  const languageColumns: DataTableColumn<LanguageItem>[] = [
    {
      key: "code",
      header: "Kode",
      render: (l) => <Badge variant="outline" className="font-mono">{l.code}</Badge>,
    },
    {
      key: "name",
      header: "Nama Tampilan",
      render: (l) => (
        <Link
          to={`/dashboard/languages/${l.code}`}
          className="font-medium text-foreground underline-offset-2 hover:text-primary hover:underline"
        >
          {l.name}
        </Link>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (l) => (
        <Badge variant={l.is_active ? "default" : "secondary"}>
          {l.is_active ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (l) => (
        <div className="inline-flex items-center gap-1">
          <Button asChild size="sm" variant="outline" className="h-8 rounded-lg px-2.5 text-xs">
            <Link to={`/dashboard/languages/${l.code}`}>Ruang Sekolah</Link>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditingLang({ ...l })}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          {l.code !== "id" && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteTarget({ type: "language", id: l.code, label: l.name })}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const userColumns: DataTableColumn<UserRecord>[] = [
    {
      key: "name",
      header: "Pengguna",
      render: (u) => (
        <div>
          <p className="font-medium">{u.name}</p>
          <p className="text-xs text-muted-foreground">{u.email}</p>
        </div>
      ),
    },
    {
      key: "contrib",
      header: "Kontribusi",
      align: "center",
      render: (u) => <span className="tabular-nums font-medium">{u.contributionCount ?? 0}</span>,
    },
    {
      key: "role",
      header: "Role & Aksi",
      align: "right",
      render: (u) => {
        const protectedSudo = !isSudo && u.role === "sudo";
        if (protectedSudo) {
          return <Badge variant="secondary">Super Admin (Terproteksi)</Badge>;
        }
        return (
          <div className="inline-flex items-center gap-2">
            <select
              value={u.role}
              disabled={u.id === user.id}
              onChange={(e) => handleChangeRole(u.id, e.target.value as UserRole)}
              className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium"
            >
              <option value="contributor">contributor</option>
              <option value="curator">curator</option>
              <option value="admin">admin</option>
              {isSudo && <option value="sudo">sudo</option>}
            </select>
            <Button
              size="sm"
              variant="ghost"
              title="Ubah nama atau email"
              onClick={() => setEditingUser({ ...u })}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            {u.id !== user.id && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteTarget({ type: "user", id: u.id, label: u.email })}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <section className="min-w-0 space-y-5">
        {notice && <Alert>{notice}</Alert>}
        {error && <Alert variant="destructive">{error}</Alert>}

        {activeTab === "overview" && summary && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Ringkasan Dashboard</h1>
                <p className="text-sm text-muted-foreground">
                  Pantau progres pelestarian bahasa daerah dan status kontribusi secara real-time.
                </p>
              </div>
              {isAdmin && (
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="sm" className="rounded-lg">
                    <a
                      href={`${import.meta.env.VITE_API_URL || "http://localhost:4000"}/api/export/corpus?format=json`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="rounded-lg">
                    <a
                      href={`${import.meta.env.VITE_API_URL || "http://localhost:4000"}/api/export/corpus?format=csv`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </a>
                  </Button>
                </div>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {isCurator ? (
                <>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Antrean Pending</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700">
                      {summary.pendingContributions}
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Korpus Terverifikasi</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-700">
                      {summary.verifiedContributions}
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Bank Soal Aktif</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums">{summary.totalPrompts}</p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">
                      {isAdmin ? "Total Pengguna" : "Bahasa Aktif"}
                    </p>
                    <p className="mt-2 text-3xl font-bold tabular-nums">
                      {isAdmin ? summary.totalUsers : summary.activeLanguages}
                    </p>
                  </Card>
                </>
              ) : (
                <>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Total Kontribusi</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums">{summary.myContributions.total}</p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Pending</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700">
                      {summary.myContributions.pending}
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Terverifikasi</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-700">
                      {summary.myContributions.verified}
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs font-medium text-muted-foreground">Ditolak</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-rose-700">
                      {summary.myContributions.rejected}
                    </p>
                  </Card>
                </>
              )}
            </div>

            {/* Progres Pengumpulan, Reliabilitas Data & Akurasi Penerjemah */}
            {isCurator && summary.promptProgress && summary.dataReliability && summary.translationAccuracy && (
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Progres Pengumpulan Soal
                    </p>
                    <span className="text-sm font-bold tabular-nums text-primary">
                      {summary.promptProgress.coveragePct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, summary.promptProgress.coveragePct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    <strong className="text-foreground">
                      {summary.promptProgress.coveredPrompts}
                    </strong>{" "}
                    dari <strong className="text-foreground">{summary.promptProgress.totalPrompts}</strong>{" "}
                    soal aktif sudah memiliki padanan terverifikasi.
                  </p>
                </Card>

                <Card className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Reliabilitas Data</p>
                    <Badge
                      variant={
                        summary.dataReliability.scorePct >= 60 ? "default" : "secondary"
                      }
                    >
                      {summary.dataReliability.statusLabel} ({summary.dataReliability.scorePct}%)
                    </Badge>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.min(100, summary.dataReliability.scorePct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Kata: <strong className="text-foreground">{summary.dataReliability.verifiedWords}</strong>{" "}
                    • Frasa: <strong className="text-foreground">{summary.dataReliability.verifiedPhrases}</strong>{" "}
                    • Kalimat:{" "}
                    <strong className="text-foreground">{summary.dataReliability.verifiedSentences}</strong>{" "}
                    • Vektor: {summary.dataReliability.embeddingCoveragePct}%
                  </p>
                </Card>

                <Card className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Akurasi Penerjemah</p>
                    <span className="text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400">
                      {summary.translationAccuracy.totalRatings > 0
                        ? `${summary.translationAccuracy.accuracyPct}%`
                        : "Belum dinilai"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${summary.translationAccuracy.accuracyPct}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {summary.translationAccuracy.totalRatings > 0 ? (
                      <>
                        Skala rata-rata{" "}
                        <strong className="text-foreground">
                          {summary.translationAccuracy.avgScore.toFixed(1)} / 5.0
                        </strong>{" "}
                        dari{" "}
                        <strong className="text-foreground">
                          {summary.translationAccuracy.totalRatings}
                        </strong>{" "}
                        penilaian ({summary.translationAccuracy.positivePct}% akurat).
                      </>
                    ) : (
                      "Beri penilaian bintang di halaman Penerjemah untuk mengukur akurasi."
                    )}
                  </p>
                </Card>
              </div>
            )}
          </div>
        )}

        {activeTab === "my-history" && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold tracking-tight">
              {isAdmin ? "Semua Riwayat Kontribusi" : "Riwayat Kontribusi Saya"}
            </h1>
            <DataTable
              columns={myHistoryColumns}
              data={myEntries}
              rowKey={(e) => e.id}
              total={myTotal}
              hasMore={myHasMore}
              loading={myLoading && myEntries.length === 0}
              loadingMore={myLoading && myEntries.length > 0}
              onLoadMore={() => loadMyHistory(true)}
              toolbar={
                <FilterBar
                  searchValue={mySearch}
                  onSearchChange={setMySearch}
                  onSearchSubmit={() => loadMyHistory(false)}
                  searchPlaceholder="Cari kata/kalimat..."
                  activeFilterCount={myStatusFilter !== "all" ? 1 : 0}
                  onResetFilters={() => setMyStatusFilter("all")}
                >
                  <select
                    value={myStatusFilter}
                    onChange={(e) => setMyStatusFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="all">Semua Status</option>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </FilterBar>
              }
            />
          </div>
        )}

        {activeTab === "curation" && isCurator && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold tracking-tight">Antrean Kurasi</h1>
            <DataTable
              columns={curationColumns}
              data={curationItems}
              rowKey={(i) => i.id}
              total={curationTotal}
              hasMore={curationHasMore}
              loading={curationLoading && curationItems.length === 0}
              loadingMore={curationLoading && curationItems.length > 0}
              onLoadMore={() => loadCuration(true)}
              toolbar={
                <FilterBar
                  searchValue={curationSearch}
                  onSearchChange={setCurationSearch}
                  onSearchSubmit={() => loadCuration(false)}
                  searchPlaceholder="Cari teks padanan..."
                  activeFilterCount={
                    (curationStatus !== "pending" ? 1 : 0) +
                    (curationUnitType !== "all" ? 1 : 0) +
                    (curationSort !== "newest" ? 1 : 0)
                  }
                  onResetFilters={() => {
                    setCurationStatus("pending");
                    setCurationUnitType("all");
                    setCurationSort("newest");
                  }}
                >
                  <select
                    value={curationStatus}
                    onChange={(e) =>
                      setCurationStatus(e.target.value as "all" | "pending" | "verified" | "rejected")
                    }
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                    <option value="all">Semua Status</option>
                  </select>
                  <select
                    value={curationUnitType}
                    onChange={(e) => setCurationUnitType(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="all">Semua Jenis</option>
                    <option value="word">Kata</option>
                    <option value="phrase">Frasa</option>
                    <option value="sentence">Kalimat</option>
                  </select>
                  <select
                    value={curationSort}
                    onChange={(e) => setCurationSort(e.target.value as "newest" | "az" | "za")}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="az">Urutkan A - Z</option>
                    <option value="za">Urutkan Z - A</option>
                  </select>
                </FilterBar>
              }
            />
          </div>
        )}

        {activeTab === "prompts" && isCurator && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold tracking-tight">Bank Soal</h1>

            <DataTable
              columns={promptColumns}
              data={prompts}
              rowKey={(p) => p.id}
              total={promptsTotal}
              hasMore={promptsHasMore}
              loading={promptsLoading && prompts.length === 0}
              loadingMore={promptsLoading && prompts.length > 0}
              onLoadMore={() => loadPrompts(true)}
              toolbar={
                <FilterBar
                  searchValue={promptSearch}
                  onSearchChange={setPromptSearch}
                  onSearchSubmit={() => loadPrompts(false)}
                  searchPlaceholder="Cari soal..."
                  activeFilterCount={
                    (promptCategoryFilter !== "all" ? 1 : 0) + (promptTypeFilter !== "all" ? 1 : 0)
                  }
                  onResetFilters={() => {
                    setPromptCategoryFilter("all");
                    setPromptTypeFilter("all");
                  }}
                >
                  <select
                    value={promptCategoryFilter}
                    onChange={(e) => setPromptCategoryFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="all">Semua Kategori</option>
                    <option value="sapaan">sapaan</option>
                    <option value="keluarga">keluarga</option>
                    <option value="alam">alam</option>
                    <option value="tubuh">tubuh</option>
                    <option value="makanan">makanan</option>
                    <option value="aktivitas">aktivitas</option>
                    <option value="emosi_sifat">emosi_sifat</option>
                    <option value="waktu_angka">waktu_angka</option>
                    <option value="rumah_benda">rumah_benda</option>
                    <option value="budaya_sosial">budaya_sosial</option>
                  </select>
                  <select
                    value={promptTypeFilter}
                    onChange={(e) => setPromptTypeFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="all">Semua Satuan</option>
                    <option value="word">Word</option>
                    <option value="phrase">Phrase</option>
                    <option value="sentence">Sentence</option>
                  </select>
                </FilterBar>
              }
            />
          </div>
        )}

        {activeTab === "languages" && isAdmin && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold tracking-tight">Master Bahasa</h1>
            <DataTable
              columns={languageColumns}
              data={languages}
              rowKey={(l) => l.code}
              total={languages.length}
            />
          </div>
        )}

        {activeTab === "users" && isAdmin && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold tracking-tight">Pengguna &amp; Role</h1>

            <DataTable
              columns={userColumns}
              data={users}
              rowKey={(u) => u.id}
              total={usersTotal}
              hasMore={usersHasMore}
              loading={usersLoading && users.length === 0}
              loadingMore={usersLoading && users.length > 0}
              onLoadMore={() => loadUsers(true)}
              toolbar={
                <FilterBar
                  searchValue={userSearch}
                  onSearchChange={setUserSearch}
                  onSearchSubmit={() => loadUsers(false)}
                  searchPlaceholder="Cari nama/email..."
                  activeFilterCount={userRoleFilter !== "all" ? 1 : 0}
                  onResetFilters={() => setUserRoleFilter("all")}
                >
                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="all">Semua Role</option>
                    <option value="sudo">sudo</option>
                    <option value="admin">admin</option>
                    <option value="curator">curator</option>
                    <option value="contributor">contributor</option>
                  </select>
                </FilterBar>
              }
            />
          </div>
        )}
      </section>

      {/* MODAL EDIT SOAL */}
      <Modal
        open={Boolean(editingPrompt)}
        title="Edit Soal Bank Soal"
        onClose={() => setEditingPrompt(null)}
      >
        {editingPrompt && (
          <form onSubmit={handleSavePromptEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Teks Soal (Bahasa Indonesia)</Label>
              <Input
                required
                value={editingPrompt.source_text}
                onChange={(e) => setEditingPrompt({ ...editingPrompt, source_text: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Input
                  value={editingPrompt.category}
                  onChange={(e) => setEditingPrompt({ ...editingPrompt, category: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Prioritas (1-100)</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={editingPrompt.priority}
                  onChange={(e) =>
                    setEditingPrompt({ ...editingPrompt, priority: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="edit-prompt-active"
                type="checkbox"
                checked={editingPrompt.is_active}
                onChange={(e) => setEditingPrompt({ ...editingPrompt, is_active: e.target.checked })}
              />
              <Label htmlFor="edit-prompt-active">Aktif ditampilkan ke relawan</Label>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingPrompt(null)}>
                Batal
              </Button>
              <Button type="submit">Simpan Perubahan</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL EDIT ENTRI KURASI */}
      <Modal
        open={Boolean(editingEntry)}
        title="Edit Entri Terjemahan"
        onClose={() => setEditingEntry(null)}
      >
        {editingEntry && (
          <form onSubmit={handleSaveEntryEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Padanan Bahasa Daerah</Label>
              <Textarea
                required
                value={editingEntry.source_text}
                onChange={(e) => setEditingEntry({ ...editingEntry, source_text: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Arti Bahasa Indonesia</Label>
              <Textarea
                required
                value={editingEntry.target_text}
                onChange={(e) => setEditingEntry({ ...editingEntry, target_text: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Jenis</Label>
                <select
                  value={editingEntry.unit_type || "word"}
                  onChange={(e) =>
                    setEditingEntry({
                      ...editingEntry,
                      unit_type: e.target.value as "word" | "phrase" | "sentence",
                    })
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="word">Kata</option>
                  <option value="phrase">Frasa</option>
                  <option value="sentence">Kalimat</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Dialek (Opsional)</Label>
                <Input
                  value={editingEntry.dialect ?? ""}
                  onChange={(e) => setEditingEntry({ ...editingEntry, dialect: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingEntry(null)}>
                Batal
              </Button>
              <Button type="submit">Simpan Perubahan</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL EDIT BAHASA */}
      <Modal
        open={Boolean(editingLang)}
        title={`Edit Bahasa (${editingLang?.code})`}
        onClose={() => setEditingLang(null)}
      >
        {editingLang && (
          <form onSubmit={handleSaveLanguageEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Tampilan</Label>
              <Input
                required
                value={editingLang.name}
                onChange={(e) => setEditingLang({ ...editingLang, name: e.target.value })}
              />
            </div>
            {editingLang.code !== "id" && (
              <div className="flex items-center gap-2">
                <input
                  id="edit-lang-active"
                  type="checkbox"
                  checked={editingLang.is_active}
                  onChange={(e) => setEditingLang({ ...editingLang, is_active: e.target.checked })}
                />
                <Label htmlFor="edit-lang-active">Aktif untuk kontribusi publik</Label>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingLang(null)}>
                Batal
              </Button>
              <Button type="submit">Simpan Perubahan</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL KONTRIBUSI CEPAT DI KURASI */}
      <Modal
        open={quickOpen}
        title="Kontribusi Cepat"
        description="Tambahkan kata, frasa, atau kalimat baru langsung ke antrean kurasi."
        onClose={() => setQuickOpen(false)}
      >
        <form onSubmit={handleQuickContribute} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="curation-qc-lang">Bahasa Daerah</Label>
              <Input
                id="curation-qc-lang"
                required
                value={quickLang}
                onChange={(e) => setQuickLang(e.target.value)}
                placeholder="tunjung"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="curation-qc-type">Jenis</Label>
              <select
                id="curation-qc-type"
                value={quickUnitType}
                onChange={(e) => setQuickUnitType(e.target.value as "word" | "phrase" | "sentence")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="word">Kata</option>
                <option value="phrase">Frasa</option>
                <option value="sentence">Kalimat</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="curation-qc-source">Padanan Bahasa Daerah</Label>
            <Input
              id="curation-qc-source"
              required
              placeholder="Contoh: kuman"
              value={quickSource}
              onChange={(e) => setQuickSource(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="curation-qc-target">Arti Bahasa Indonesia</Label>
            <Input
              id="curation-qc-target"
              required
              placeholder="Contoh: makan"
              value={quickTarget}
              onChange={(e) => setQuickTarget(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="curation-qc-dialect">Dialek (Opsional)</Label>
              <Input
                id="curation-qc-dialect"
                placeholder="Contoh: Tunjung Tengah"
                value={quickDialect}
                onChange={(e) => setQuickDialect(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="curation-qc-note">Catatan (Opsional)</Label>
              <Input
                id="curation-qc-note"
                placeholder="Konteks penggunaan"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Kirim Kontribusi</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL TAMBAH SOAL BARU */}
      <Modal
        open={createPromptModalOpen}
        title="Tambah Soal Baru"
        description="Otomatis memeriksa duplikasi teks sebelum dimasukkan ke Bank Soal."
        onClose={() => setCreatePromptModalOpen(false)}
      >
        <form onSubmit={handleAddPrompt} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-prompt-text">Teks Bahasa Indonesia</Label>
            <Input
              id="new-prompt-text"
              required
              placeholder="Contoh: Pergi ke sungai"
              value={newPromptText}
              onChange={(e) => setNewPromptText(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-prompt-category">Kategori</Label>
              <Input
                id="new-prompt-category"
                required
                placeholder="Contoh: alam"
                value={newPromptCategory}
                onChange={(e) => setNewPromptCategory(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-prompt-type">Jenis</Label>
              <select
                id="new-prompt-type"
                value={newPromptType}
                onChange={(e) => setNewPromptType(e.target.value as "word" | "phrase" | "sentence")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="word">Kata</option>
                <option value="phrase">Frasa</option>
                <option value="sentence">Kalimat</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreatePromptModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit">Tambah Soal</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL TAMBAH BAHASA BARU */}
      <Modal
        open={createLangModalOpen}
        title="Tambah Bahasa Daerah Baru"
        description="Kode bahasa bersifat stabil untuk relasi data; nama tampilan dapat diubah kapan saja."
        onClose={() => setCreateLangModalOpen(false)}
      >
        <form onSubmit={handleAddLanguage} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-lang-code">Kode Unik</Label>
            <Input
              id="new-lang-code"
              required
              placeholder="Contoh: kenyah"
              value={newLangCode}
              onChange={(e) => setNewLangCode(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-lang-name">Nama Tampilan</Label>
            <Input
              id="new-lang-name"
              required
              placeholder="Contoh: Dayak Kenyah"
              value={newLangName}
              onChange={(e) => setNewLangName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateLangModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit">Tambah Bahasa</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL BUAT AKUN BARU */}
      <Modal
        open={createUserModalOpen}
        title="Buat Akun Pengguna Baru"
        description="Tambahkan akun kontributor, kurator, atau admin baru."
        onClose={() => setCreateUserModalOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-user-name">Nama Lengkap</Label>
            <Input
              id="new-user-name"
              required
              placeholder="Contoh: Budi Santoso"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-user-email">Email</Label>
            <Input
              id="new-user-email"
              required
              type="email"
              placeholder="nama@email.com"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-user-password">Kata Sandi</Label>
            <Input
              id="new-user-password"
              required
              type="password"
              minLength={8}
              placeholder="Minimal 8 karakter"
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-user-role">Role</Label>
            <select
              id="new-user-role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="contributor">contributor</option>
              <option value="curator">curator</option>
              <option value="admin">admin</option>
              {isSudo && <option value="sudo">sudo</option>}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateUserModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit">Buat Akun</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL EDIT PENGGUNA (NAMA & EMAIL, TERMASUK SUDO) */}
      <Modal
        open={Boolean(editingUser)}
        title="Ubah Data Pengguna"
        description="Perbarui nama lengkap atau alamat email akun pengguna ini."
        onClose={() => setEditingUser(null)}
      >
        {editingUser && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingUserEdit(true);
              setError(null);
              setNotice(null);
              try {
                await apiFetch(`/api/users/${editingUser.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    name: editingUser.name,
                    email: editingUser.email,
                  }),
                });
                setEditingUser(null);
                setNotice("Data pengguna berhasil diperbarui.");
                await loadUsers(false);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setSavingUserEdit(false);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-user-name">Nama Lengkap</Label>
              <Input
                id="edit-user-name"
                required
                value={editingUser.name}
                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-user-email">Email</Label>
              <Input
                id="edit-user-email"
                type="email"
                required
                value={editingUser.email}
                onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingUserEdit}>
                {savingUserEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL KONFIRMASI HAPUS */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Data"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.label}" secara permanen? Aksi ini tidak dapat dibatalkan.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
