import { Redis } from "ioredis";
import { env } from "./env.js";

/** Key Redis jangka panjang untuk statistik halaman landing (`GET /api/stats/public`). */
export const PUBLIC_STATS_CACHE_KEY = "sencarang:stats:public";

let redisClient: Redis | null = null;

if (env.REDIS_URL) {
  redisClient = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  });

  redisClient.on("error", () => {
    // Diamkan spam log jika Redis lokal belum dinyalakan; aplikasi tetap fallback ke PostgreSQL.
  });

  redisClient.connect().catch(() => {
    console.warn("[REDIS] Tidak terhubung ke Redis — memakai fallback langsung ke PostgreSQL.");
  });
}

/**
 * Membaca data JSON dari Redis. Mengembalikan `null` jika belum ada di cache atau Redis offline.
 */
export async function getCachedJson<T>(key: string): Promise<T | null> {
  if (!redisClient || redisClient.status !== "ready") return null;
  try {
    const raw = await redisClient.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Menyimpan data JSON ke Redis dengan TTL jangka panjang (default 24 jam via `REDIS_PUBLIC_STATS_TTL`).
 */
export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds = env.REDIS_PUBLIC_STATS_TTL
): Promise<void> {
  if (!redisClient || redisClient.status !== "ready") return;
  try {
    await redisClient.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Abaikan error tulis cache agar request utama tetap sukses.
  }
}

/**
 * Memeriksa status koneksi Redis dan mengukur latensi PING.
 */
export async function pingRedis(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
  detail: string;
}> {
  if (!env.REDIS_URL || !redisClient) {
    return {
      configured: false,
      connected: false,
      latencyMs: null,
      detail: "REDIS_URL belum diisi (memakai fallback langsung ke PostgreSQL).",
    };
  }
  if (redisClient.status !== "ready") {
    return {
      configured: true,
      connected: false,
      latencyMs: null,
      detail: `Status Redis: ${redisClient.status} (memakai fallback langsung ke PostgreSQL).`,
    };
  }
  const start = Date.now();
  try {
    const pong = await redisClient.ping();
    return {
      configured: true,
      connected: pong === "PONG",
      latencyMs: Date.now() - start,
      detail: `PING -> ${pong} (TTL landing: ${env.REDIS_PUBLIC_STATS_TTL} detik)`,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - start,
      detail: (err as Error).message,
    };
  }
}

/**
 * Menghapus cache statistik landing saat ada perubahan data (kontribusi baru, kurasi, hapus, atau soal baru)
 * agar data di landing tetap jangka panjang di Redis namun langsung segar ketika ada mutasi.
 */
export async function invalidatePublicStatsCache(): Promise<void> {
  if (!redisClient || redisClient.status !== "ready") return;
  try {
    await redisClient.del(PUBLIC_STATS_CACHE_KEY);
  } catch {
    // Abaikan jika Redis sedang offline.
  }
}
