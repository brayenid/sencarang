import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Activity, CheckCircle2, Cpu, Save, Sparkles } from "lucide-react";
import { useCurrentUser } from "@/lib/use-current-user";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, Badge, Input, Label } from "@/components/ui/primitives";

type GenerationProvider = "gemini" | "openrouter" | "deepseek" | "openai_compatible";
type EmbeddingProvider = "gemini" | "openai_compatible";

const GEN_PRESETS: Record<GenerationProvider, { label: string; baseUrl: string; sampleModel: string }> = {
  gemini: {
    label: "Google AI Studio (Gemini)",
    baseUrl: "https://generativelanguage.googleapis.com",
    sampleModel: "gemini-3.5-flash-lite",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    sampleModel: "google/gemini-2.5-flash-lite",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    sampleModel: "deepseek-chat",
  },
  openai_compatible: {
    label: "Custom (OpenAI-Compatible: Groq, Ollama, dll.)",
    baseUrl: "https://api.openai.com/v1",
    sampleModel: "gpt-4o-mini",
  },
};

/**
 * Halaman Pengaturan AI Multi-Provider (`/dashboard/ai-settings`, khusus Super Admin `sudo`).
 * Mendukung konfigurasi abstrak untuk Google AI Studio, OpenRouter, DeepSeek, dan layanan OpenAI-compatible lainnya.
 */
export function AiSettingsPage() {
  const { user, loading: authLoading } = useCurrentUser();

  const [generationProvider, setGenerationProvider] = useState<GenerationProvider>("gemini");
  const [generationBaseUrl, setGenerationBaseUrl] = useState(GEN_PRESETS.gemini.baseUrl);
  const [generationApiKey, setGenerationApiKey] = useState("");
  const [hasGenKey, setHasGenKey] = useState(false);
  const [generationModel, setGenerationModel] = useState("gemini-3.5-flash-lite");

  const [embeddingProvider, setEmbeddingProvider] = useState<EmbeddingProvider>("gemini");
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState("https://generativelanguage.googleapis.com");
  const [embeddingApiKey, setEmbeddingApiKey] = useState("");
  const [hasEmbKey, setHasEmbKey] = useState(false);
  const [embeddingModel, setEmbeddingModel] = useState("gemini-embedding-001");

  const [ragThreshold, setRagThreshold] = useState("0.72");
  const [ragTopK, setRagTopK] = useState("5");

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== "sudo") return;
    apiFetch<{
      data: {
        generationProvider: GenerationProvider;
        generationBaseUrl: string;
        generationModel: string;
        hasGenerationApiKey: boolean;
        embeddingProvider: EmbeddingProvider;
        embeddingBaseUrl: string;
        embeddingModel: string;
        hasEmbeddingApiKey: boolean;
        ragSimilarityThreshold: number;
        ragTopK: number;
      };
    }>("/api/system/ai-settings")
      .then((res) => {
        const d = res.data;
        setGenerationProvider(d.generationProvider);
        setGenerationBaseUrl(d.generationBaseUrl);
        setGenerationModel(d.generationModel);
        setHasGenKey(d.hasGenerationApiKey);
        setEmbeddingProvider(d.embeddingProvider);
        setEmbeddingBaseUrl(d.embeddingBaseUrl);
        setEmbeddingModel(d.embeddingModel);
        setHasEmbKey(d.hasEmbeddingApiKey);
        setRagThreshold(String(d.ragSimilarityThreshold));
        setRagTopK(String(d.ragTopK));
      })
      .catch((e) => setError((e as Error).message));
  }, [user?.role]);

  if (authLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Memuat pengaturan...</p>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "sudo") return <Navigate to="/dashboard" replace />;

  function handleGenProviderChange(next: GenerationProvider) {
    setGenerationProvider(next);
    setGenerationBaseUrl(GEN_PRESETS[next].baseUrl);
    setGenerationModel(GEN_PRESETS[next].sampleModel);
  }

  function handleEmbProviderChange(next: EmbeddingProvider) {
    setEmbeddingProvider(next);
    setEmbeddingBaseUrl(
      next === "gemini"
        ? "https://generativelanguage.googleapis.com"
        : "https://api.openai.com/v1"
    );
    setEmbeddingModel(next === "gemini" ? "gemini-embedding-001" : "text-embedding-3-small");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        data: { hasGenerationApiKey: boolean; hasEmbeddingApiKey: boolean };
      }>("/api/system/ai-settings", {
        method: "PATCH",
        body: JSON.stringify({
          generationProvider,
          generationBaseUrl,
          ...(generationApiKey.trim() ? { generationApiKey: generationApiKey.trim() } : {}),
          generationModel,
          embeddingProvider,
          embeddingBaseUrl,
          ...(embeddingApiKey.trim() ? { embeddingApiKey: embeddingApiKey.trim() } : {}),
          embeddingModel,
          ragSimilarityThreshold: Number(ragThreshold),
          ragTopK: Number(ragTopK),
        }),
      });
      setHasGenKey(res.data.hasGenerationApiKey);
      setHasEmbKey(res.data.hasEmbeddingApiKey);
      setGenerationApiKey("");
      setEmbeddingApiKey("");
      setNotice("Pengaturan layanan AI berhasil disimpan dan langsung aktif.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-normal tracking-tight">Pengaturan AI</h1>
          <p className="text-sm text-muted-foreground">
            Atur layanan AI secara fleksibel (Google AI Studio, OpenRouter, DeepSeek, atau
            OpenAI-compatible lainnya) tanpa restart server.
          </p>
        </div>

        <Button asChild size="sm" variant="outline" className="h-9 rounded-lg px-3.5">
          <Link to="/dashboard/system-status">
            <Activity className="h-3.5 w-3.5" />
            Uji di Status Sistem
          </Link>
        </Button>
      </div>

      {notice && (
        <Alert className="flex items-center gap-2 border-primary/25 bg-secondary/60 text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{notice}</span>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}

      <form onSubmit={handleSave} className="space-y-5">
        {/* 1. Layanan Generatif */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Layanan Generatif (Penerjemah)</span>
            </div>
            <Badge variant={hasGenKey ? "default" : "secondary"}>
              {hasGenKey ? "API Key Tersimpan" : "API Key Kosong"}
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="gen-provider">Penyedia Layanan</Label>
              <select
                id="gen-provider"
                value={generationProvider}
                onChange={(e) => handleGenProviderChange(e.target.value as GenerationProvider)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {Object.entries(GEN_PRESETS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gen-model">Nama Model</Label>
              <Input
                id="gen-model"
                required
                value={generationModel}
                onChange={(e) => setGenerationModel(e.target.value)}
                placeholder={GEN_PRESETS[generationProvider].sampleModel}
              />
            </div>

            {generationProvider !== "gemini" && (
              <div className="space-y-1.5">
                <Label htmlFor="gen-url">Base URL Endpoint</Label>
                <Input
                  id="gen-url"
                  required
                  value={generationBaseUrl}
                  onChange={(e) => setGenerationBaseUrl(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="gen-key">
                API Key {hasGenKey ? "(kosongkan jika tidak ingin mengganti)" : ""}
              </Label>
              <Input
                id="gen-key"
                type="password"
                value={generationApiKey}
                onChange={(e) => setGenerationApiKey(e.target.value)}
                placeholder={hasGenKey ? "••••••••••••••••" : "Masukkan API key..."}
              />
            </div>
          </div>
        </Card>

        {/* 2. Layanan Embedding */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              <Cpu className="h-4 w-4 text-primary" />
              <span>Layanan Embedding (Pencarian Vektor)</span>
            </div>
            <Badge variant={hasEmbKey ? "default" : "secondary"}>
              {hasEmbKey ? "API Key Tersimpan" : "API Key Kosong"}
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emb-provider">Penyedia Layanan</Label>
              <select
                id="emb-provider"
                value={embeddingProvider}
                onChange={(e) => handleEmbProviderChange(e.target.value as EmbeddingProvider)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="gemini">Google AI Studio (Gemini)</option>
                <option value="openai_compatible">OpenAI-Compatible (OpenAI / OpenRouter / Ollama)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emb-model">Nama Model Embedding</Label>
              <Input
                id="emb-model"
                required
                value={embeddingModel}
                onChange={(e) => setEmbeddingModel(e.target.value)}
              />
            </div>

            {embeddingProvider !== "gemini" && (
              <div className="space-y-1.5">
                <Label htmlFor="emb-url">Base URL Endpoint</Label>
                <Input
                  id="emb-url"
                  required
                  value={embeddingBaseUrl}
                  onChange={(e) => setEmbeddingBaseUrl(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="emb-key">
                API Key {hasEmbKey ? "(kosongkan jika tidak ingin mengganti)" : ""}
              </Label>
              <Input
                id="emb-key"
                type="password"
                value={embeddingApiKey}
                onChange={(e) => setEmbeddingApiKey(e.target.value)}
                placeholder={hasEmbKey ? "••••••••••••••••" : "Masukkan API key..."}
              />
            </div>
          </div>
        </Card>

        {/* 3. Parameter Pencarian Rujukan */}
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-medium">Parameter Pencarian Rujukan</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rag-th">Ambang Kemiripan (0.0 - 1.0)</Label>
              <Input
                id="rag-th"
                type="number"
                step="0.01"
                min="0"
                max="1"
                required
                value={ragThreshold}
                onChange={(e) => setRagThreshold(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rag-topk">Jumlah Rujukan Maksimal (Top K)</Label>
              <Input
                id="rag-topk"
                type="number"
                min="1"
                max="20"
                required
                value={ragTopK}
                onChange={(e) => setRagTopK(e.target.value)}
              />
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" className="h-10 rounded-xl px-6" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Menyimpan..." : "Simpan Pengaturan AI"}
          </Button>
        </div>
      </form>
    </div>
  );
}
