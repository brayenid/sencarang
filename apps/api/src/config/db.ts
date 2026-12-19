import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { env } from "./env.js";

/**
 * Connection pool PostgreSQL utama.
 * Konfigurasi sepenuhnya berbasis environment variable (`DATABASE_URL`, `DB_SSL`, `DB_POOL_MAX`)
 * sehingga dapat berpindah mulus antara PostgreSQL Docker lokal dan Cloud (Supabase/Neon).
 */
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (err) => {
  console.error("[DB] Unexpected idle client error:", err);
});

/**
 * Menjalankan query SQL terparameterisasi pada pool PostgreSQL.
 *
 * @param text - Query SQL dengan placeholder `$1, $2, ...`
 * @param params - Nilai parameter untuk mencegah SQL injection
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

/**
 * Mengubah array angka embedding menjadi format literal vektor `pgvector` (`[0.1,0.2,...]`).
 *
 * @param values - Array float hasil embedding
 */
export function toPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
