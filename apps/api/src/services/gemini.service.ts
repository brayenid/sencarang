import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { getAiSettings } from "./settings.service.js";

/**
 * Helper pemanggil API OpenAI-compatible (`/chat/completions` & `/embeddings`)
 * untuk OpenRouter, DeepSeek, Groq, Ollama, atau endpoint custom lainnya.
 */
async function callOpenAiCompatible<T>(params: {
  baseUrl: string;
  path: string;
  apiKey: string;
  body: Record<string, unknown>;
}): Promise<T> {
  const url = `${params.baseUrl.replace(/\/+$/, "")}${params.path}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(params.body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

/**
 * Membuat vektor embedding teks secara abstrak sesuai provider aktif (`gemini` atau `openai_compatible`).
 */
export async function generateEmbedding(text: string): Promise<number[] | null> {
  const settings = await getAiSettings();
  if (!settings.embeddingApiKey) return null;

  if (settings.embeddingProvider === "gemini") {
    const ai = new GoogleGenAI({ apiKey: settings.embeddingApiKey });
    const response = await ai.models.embedContent({
      model: settings.embeddingModel,
      contents: text,
      config: { outputDimensionality: env.EMBEDDING_DIMENSIONS },
    });
    return response.embeddings?.[0]?.values ?? null;
  }

  const data = await callOpenAiCompatible<{ data?: Array<{ embedding?: number[] }> }>({
    baseUrl: settings.embeddingBaseUrl,
    path: "/embeddings",
    apiKey: settings.embeddingApiKey,
    body: {
      model: settings.embeddingModel,
      input: text,
      dimensions: env.EMBEDDING_DIMENSIONS,
    },
  });
  return data.data?.[0]?.embedding ?? null;
}

/**
 * Menjalankan permintaan teks ke provider generatif aktif (`gemini`, `openrouter`, `deepseek`, `openai_compatible`).
 */
async function runGeneration(prompt: string): Promise<string | null> {
  const settings = await getAiSettings();
  if (!settings.generationApiKey) return null;

  if (settings.generationProvider === "gemini") {
    const ai = new GoogleGenAI({ apiKey: settings.generationApiKey });
    const response = await ai.models.generateContent({
      model: settings.generationModel,
      contents: prompt,
    });
    return response.text?.trim() || null;
  }

  const data = await callOpenAiCompatible<{
    choices?: Array<{ message?: { content?: string } }>;
  }>({
    baseUrl: settings.generationBaseUrl,
    path: "/chat/completions",
    apiKey: settings.generationApiKey,
    body: {
      model: settings.generationModel,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
    },
  });
  return data.choices?.[0]?.message?.content?.trim() || null;
}

/**
 * Menghasilkan terjemahan dengan grounding ketat pada konteks RAG.
 */
export async function generateGroundedTranslation(params: {
  text: string;
  sourceLangName: string;
  targetLangName: string;
  grammarNotes?: string | null;
  lessons?: Array<{
    topic: string;
    title: string;
    content: string;
    examples: string | null;
  }>;
  references: Array<{
    sourceText: string;
    targetText: string;
    dialect: string | null;
    note?: string | null;
    similarity: number;
  }>;
}): Promise<string> {
  const contextLines = params.references
    .map(
      (r, idx) =>
        `${idx + 1}. "${r.sourceText}" => "${r.targetText}"${r.dialect ? ` (dialek: ${r.dialect})` : ""}${r.note ? ` | catatan: ${r.note}` : ""} [kemiripan: ${(r.similarity * 100).toFixed(1)}%]`
    )
    .join("\n");

  const grammarSection = params.grammarNotes?.trim()
    ? ["", "ATURAN INTI TATA BAHASA:", params.grammarNotes.trim()]
    : [];

  const lessonsSection =
    params.lessons && params.lessons.length > 0
      ? [
          "",
          "MATERI RUANG SEKOLAH BAHASA:",
          ...params.lessons.map(
            (l, i) =>
              `${i + 1}. [${l.topic}] ${l.title}: ${l.content}${l.examples ? ` (Contoh: ${l.examples})` : ""}`
          ),
        ]
      : [];

  const prompt = [
    `Anda adalah penerjemah pelestarian bahasa daerah (${params.sourceLangName} -> ${params.targetLangName}).`,
    "ATURAN KETAT:",
    "1. Gunakan HANYA rujukan kamus terverifikasi di bawah ini sebagai dasar kosakata bahasa daerah.",
    "2. Jangan mengarang kosakata bahasa daerah yang tidak didukung oleh rujukan.",
    "3. Nama orang, nama kampung/tempat, merek, atau angka — MESKIPUN ditulis dengan huruf kecil (misal \"rumah rido\", \"rumah sandi\", \"ke barong tongkok\") — WAJIB dikenali dari konteks kalimat dan dipertahankan apa adanya. JANGAN PERNAH melaporkan nama orang/tempat sebagai bagian yang belum tersedia.",
    "4. Rapikan huruf kapital dan tanda baca sesuai tujuan kalimat: awali kalimat dan nama orang/tempat dengan huruf kapital; gunakan tanda tanya (?) untuk kalimat tanya, tanda seru (!) untuk perintah/seruan, dan titik (.) untuk kalimat pernyataan utuh (kata tunggal atau frasa pendek tidak perlu diakhiri titik).",
    "5. Jawab HANYA dengan teks hasil terjemahannya saja secara langsung — TANPA kata pengantar, TANPA penjelasan, TANPA tanda kutip.",
    "6. Hanya jika ada kata umum (bukan nama orang/tempat) yang benar-benar tidak ada rujukannya, tuliskan singkat bagian mana yang belum tersedia.",
    ...grammarSection,
    ...lessonsSection,
    "",
    "RUJUKAN TERVERIFIKASI:",
    contextLines,
    "",
    `TEKS (${params.sourceLangName}):`,
    params.text,
    "",
    `Terjemahan (${params.targetLangName}):`,
  ].join("\n");

  const reply = await runGeneration(prompt);
  return (
    reply ??
    "[Layanan AI belum dikonfigurasi — menampilkan rujukan terdekat dari kamus saja.]"
  );
}

/**
 * Uji singkat koneksi model generatif aktif (khusus diagnostik Super Admin).
 */
export async function pingGeminiGeneration(): Promise<string | null> {
  return runGeneration("Balas tepat satu kata: OK");
}

/**
 * Membakukan kalimat Bahasa Indonesia (typo, singkatan, bahasa gaul -> bentuk baku KBBI)
 * sebelum pencarian kamus agar padanan seperti "cowo" -> "laki-laki" atau "gak" -> "tidak"
 * ikut ditemukan di database tanpa perlu hardcode.
 */
export async function normalizeIndonesianForLookup(text: string): Promise<string | null> {
  const prompt = [
    "Ubah teks Bahasa Indonesia berikut menjadi bentuk Bahasa Indonesia baku dan ejaan standar untuk pencarian kamus.",
    "Aturan:",
    "1. Perbaiki typo, singkatan, dan bahasa gaul ke kata baku yang paling umum di kamus (misal: cowo/cowok -> laki-laki, cewe/cewek -> perempuan, gak/ga/nggak -> tidak, yg -> yang, udh -> sudah, blm -> belum).",
    "2. Pertahankan nama orang, nama tempat, dan makna asli kalimat.",
    "3. Balas HANYA hasil kalimat bakunya saja tanpa penjelasan atau tanda kutip.",
    "",
    `Teks: ${text}`,
  ].join("\n");

  const reply = await runGeneration(prompt);
  if (!reply) return null;
  const cleaned = reply.replace(/^["'`]+|["'`]+$/g, "").trim();
  return cleaned || null;
}
