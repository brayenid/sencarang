const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

/**
 * Helper fetch API dengan `credentials: "include"` agar cookie sesi Better Auth selalu terkirim.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.message || `Request gagal (${res.status})`);
  }
  return payload as T;
}

/**
 * Mengambil atau membuat `contributorKey` persisten di `localStorage`
 * untuk mendukung mekanisme anti-pengulangan soal tanpa mewajibkan login publik.
 */
export function getContributorKey(): string {
  const storageKey = "dayak_contributor_key";
  let key = localStorage.getItem(storageKey);
  if (!key) {
    key = `anon_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    localStorage.setItem(storageKey, key);
  }
  return key;
}
