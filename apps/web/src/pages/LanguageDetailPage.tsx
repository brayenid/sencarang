import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  GraduationCap,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type { LanguageItem } from "@dayak/shared";
import { apiFetch } from "@/lib/api";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

interface LanguageLesson {
  id: string;
  lang_code: string;
  topic: string;
  title: string;
  content: string;
  examples: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

const TOPICS = [
  { value: "tata_bahasa", label: "Tata Bahasa" },
  { value: "imbuhan", label: "Imbuhan & Bentuk Kata" },
  { value: "sapaan", label: "Sapaan & Kesopanan" },
  { value: "dialek", label: "Dialek Kampung" },
  { value: "ungkapan", label: "Ungkapan & Budaya" },
  { value: "lainnya", label: "Catatan Lainnya" },
] as const;

const TOPIC_LABEL: Record<string, string> = Object.fromEntries(
  TOPICS.map((t) => [t.value, t.label])
);

/**
 * Halaman Detail Bahasa & Ruang Sekolah AI (`/dashboard/languages/:code`).
 * Mengelola informasi bahasa, aturan inti tata bahasa, serta bab-bab materi
 * "Ruang Sekolah" yang dibaca otomatis oleh AI penerjemah.
 */
export function LanguageDetailPage() {
  const { code = "" } = useParams();
  const { user, loading: authLoading } = useCurrentUser();

  const [lang, setLang] = useState<LanguageItem | null>(null);
  const [stats, setStats] = useState({ verified_count: 0, sentence_count: 0 });
  const [lessons, setLessons] = useState<LanguageLesson[]>([]);
  const [loading, setLoading] = useState(true);

  // Form Pengaturan & Aturan Inti
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [grammarNotes, setGrammarNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [savingLang, setSavingLang] = useState(false);

  // Modal Tambah / Edit Materi Ruang Sekolah
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonTopic, setLessonTopic] = useState("tata_bahasa");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonExamples, setLessonExamples] = useState("");
  const [lessonActive, setLessonActive] = useState(true);
  const [savingLesson, setSavingLesson] = useState(false);

  const [deleteLessonId, setDeleteLessonId] = useState<string | null>(null);
  const [deletingLesson, setDeletingLesson] = useState(false);

  const isAdmin = user?.role === "sudo" || user?.role === "admin";

  async function loadDetail() {
    setLoading(true);
    try {
      const res = await apiFetch<{
        data: {
          language: LanguageItem;
          stats: { verified_count: number; sentence_count: number };
          lessons: LanguageLesson[];
        };
      }>(`/api/languages/${code}`);
      const l = res.data.language;
      setLang(l);
      setStats(res.data.stats);
      setLessons(res.data.lessons);
      setName(l.name);
      setDescription(l.description ?? "");
      setGrammarNotes(l.grammar_notes ?? "");
      setIsActive(l.is_active);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin && code) loadDetail();
  }, [isAdmin, code]);

  if (authLoading || loading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat detail bahasa...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  if (!lang) return <Navigate to="/dashboard/languages" replace />;

  async function handleSaveLanguage(e: React.FormEvent) {
    e.preventDefault();
    setSavingLang(true);
    try {
      await apiFetch(`/api/languages/${lang!.code}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          grammarNotes: grammarNotes.trim() || null,
          isActive,
        }),
      });
      toast.success("Pengaturan bahasa & aturan inti tersimpan.");
      await loadDetail();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingLang(false);
    }
  }

  function openNewLesson() {
    setEditingLessonId(null);
    setLessonTopic("tata_bahasa");
    setLessonTitle("");
    setLessonContent("");
    setLessonExamples("");
    setLessonActive(true);
    setLessonModalOpen(true);
  }

  function openEditLesson(l: LanguageLesson) {
    setEditingLessonId(l.id);
    setLessonTopic(l.topic);
    setLessonTitle(l.title);
    setLessonContent(l.content);
    setLessonExamples(l.examples ?? "");
    setLessonActive(l.is_active);
    setLessonModalOpen(true);
  }

  async function handleSaveLesson(e: React.FormEvent) {
    e.preventDefault();
    setSavingLesson(true);
    try {
      if (editingLessonId) {
        await apiFetch(`/api/languages/${lang!.code}/lessons/${editingLessonId}`, {
          method: "PATCH",
          body: JSON.stringify({
            topic: lessonTopic,
            title: lessonTitle,
            content: lessonContent,
            examples: lessonExamples,
            isActive: lessonActive,
          }),
        });
        toast.success("Materi Ruang Sekolah diperbarui.");
      } else {
        await apiFetch(`/api/languages/${lang!.code}/lessons`, {
          method: "POST",
          body: JSON.stringify({
            topic: lessonTopic,
            title: lessonTitle,
            content: lessonContent,
            examples: lessonExamples,
            isActive: lessonActive,
          }),
        });
        toast.success("Materi baru ditambahkan ke Ruang Sekolah.");
      }
      setLessonModalOpen(false);
      await loadDetail();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleConfirmDeleteLesson() {
    if (!deleteLessonId) return;
    setDeletingLesson(true);
    try {
      await apiFetch(`/api/languages/${lang!.code}/lessons/${deleteLessonId}`, {
        method: "DELETE",
      });
      setDeleteLessonId(null);
      toast.success("Materi dihapus.");
      await loadDetail();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeletingLesson(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/dashboard/languages">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Master Bahasa
          </Link>
        </Button>
      </div>

      {/* Header Bahasa */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-normal tracking-tight">{lang.name}</h1>
            <Badge variant="outline" className="font-mono">
              {lang.code}
            </Badge>
            <Badge variant={lang.is_active ? "default" : "secondary"}>
              {lang.is_active ? "Aktif" : "Nonaktif"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            Kamus terverifikasi: <strong className="text-foreground">{stats.verified_count}</strong>{" "}
            • Kalimat utuh: <strong className="text-foreground">{stats.sentence_count}</strong> •
            Materi Ruang Sekolah: <strong className="text-foreground">{lessons.length}</strong>
          </p>
        </div>
      </div>

      {/* 1. Ruang Sekolah AI (Materi & Catatan per Topik) */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 font-medium">
              <GraduationCap className="h-4 w-4 text-primary" />
              <span>Ruang Sekolah AI</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Kumpulan materi &amp; catatan bahasa per topik (tata bahasa, imbuhan, sapaan, dialek)
              yang dibaca AI saat menerjemahkan {lang.name}.
            </p>
          </div>
          <Button type="button" size="sm" className="h-8 rounded-lg px-3 text-xs" onClick={openNewLesson}>
            <Plus className="h-3.5 w-3.5" />
            Tambah Materi
          </Button>
        </div>

        {lessons.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
            Belum ada materi di Ruang Sekolah untuk {lang.name}. Klik <strong>Tambah Materi</strong>{" "}
            untuk mulai mencatat pola bahasa, imbuhan, atau catatan dialek.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {lessons.map((l) => (
              <div
                key={l.id}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-4 ${
                  l.is_active ? "bg-card" : "bg-muted/30 opacity-70"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[11px]">
                        {TOPIC_LABEL[l.topic] ?? l.topic}
                      </Badge>
                      {!l.is_active && (
                        <Badge variant="secondary" className="text-[10px]">
                          Nonaktif
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        onClick={() => openEditLesson(l)}
                        title="Edit materi"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeleteLessonId(l.id)}
                        title="Hapus materi"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-foreground">{l.title}</p>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                    {l.content}
                  </p>
                  {l.examples && (
                    <div className="rounded-lg bg-muted/40 px-2.5 py-2 text-xs text-foreground">
                      <span className="font-semibold text-primary">Contoh:</span>{" "}
                      <span className="whitespace-pre-wrap">{l.examples}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 2. Pengaturan Umum & Aturan Inti */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-medium">
          <BookOpen className="h-4 w-4 text-primary" />
          <span>Pengaturan &amp; Aturan Inti Bahasa</span>
        </div>

        <form onSubmit={handleSaveLanguage} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lang-detail-name">Nama Tampilan</Label>
              <Input
                id="lang-detail-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lang-detail-desc">Deskripsi Singkat (Opsional)</Label>
              <Input
                id="lang-detail-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Misal: Bahasa daerah wilayah Kutai Barat"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lang-detail-grammar">Aturan Inti Tata Bahasa (Selalu Dibaca AI)</Label>
            <Textarea
              id="lang-detail-grammar"
              rows={4}
              value={grammarNotes}
              onChange={(e) => setGrammarNotes(e.target.value)}
              placeholder="Ringkasan singkat struktur utama bahasa ini..."
              className="resize-y text-xs leading-relaxed"
            />
          </div>

          {lang.code !== "id" && (
            <div className="flex items-center gap-2">
              <input
                id="lang-detail-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <Label htmlFor="lang-detail-active">Aktif untuk kontribusi publik</Label>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" className="rounded-lg px-4" disabled={savingLang}>
              <Save className="h-3.5 w-3.5" />
              {savingLang ? "Menyimpan..." : "Simpan Pengaturan"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Modal Tambah / Edit Materi Ruang Sekolah */}
      <Modal
        open={lessonModalOpen}
        title={editingLessonId ? "Edit Materi Ruang Sekolah" : "Tambah Materi Ruang Sekolah"}
        description="Catat aturan, pola kalimat, imbuhan, atau catatan dialek agar AI makin akurat."
        onClose={() => setLessonModalOpen(false)}
      >
        <form onSubmit={handleSaveLesson} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lesson-topic">Topik / Bab</Label>
              <select
                id="lesson-topic"
                value={lessonTopic}
                onChange={(e) => setLessonTopic(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lesson-title">Judul Materi</Label>
              <Input
                id="lesson-title"
                required
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Misal: Pola Kalimat Negasi"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lesson-content">Isi Materi / Aturan</Label>
            <Textarea
              id="lesson-content"
              required
              rows={4}
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
              placeholder="Jelaskan aturan atau polanya secara singkat dan jelas..."
              className="resize-y text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lesson-examples">Contoh Kalimat (Opsional)</Label>
            <Textarea
              id="lesson-examples"
              rows={2}
              value={lessonExamples}
              onChange={(e) => setLessonExamples(e.target.value)}
              placeholder='Misal: "aku suka dengan kamu" -> "ap ehau dang koi"'
              className="resize-y text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="lesson-active"
              type="checkbox"
              checked={lessonActive}
              onChange={(e) => setLessonActive(e.target.checked)}
            />
            <Label htmlFor="lesson-active">Aktif (dibaca AI saat menerjemahkan)</Label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setLessonModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={savingLesson}>
              {savingLesson ? "Menyimpan..." : "Simpan Materi"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteLessonId)}
        title="Hapus Materi"
        message="Apakah Anda yakin ingin menghapus materi ini dari Ruang Sekolah?"
        loading={deletingLesson}
        onCancel={() => setDeleteLessonId(null)}
        onConfirm={handleConfirmDeleteLesson}
      />
    </div>
  );
}
