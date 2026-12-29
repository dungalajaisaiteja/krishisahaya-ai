import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type DbClient = NodePgDatabase<typeof schema>;

let pool: Pool | null = null;
let dbInstance: DbClient | null = null;
let lastPgCheck: { ok: boolean; checkedAt: number; error?: string } | null = null;

export function isLocalStoreForced(): boolean {
  return (
    process.env.USE_LOCAL_STORE === "true" ||
    !process.env.DATABASE_URL?.trim()
  );
}

export function getPgPool(): Pool | null {
  if (isLocalStoreForced()) return null;
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;
  if (!pool) {
    const isSupabase =
      connectionString.includes("supabase.co") ||
      connectionString.includes("supabase.com") ||
      connectionString.includes("sslmode=require");
    pool = new Pool({
      connectionString,
      max: Number.parseInt(process.env.PG_POOL_MAX ?? "10", 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 4_000,
      ...(isSupabase ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }
  return pool;
}

export function getDb(): DbClient | null {
  const p = getPgPool();
  if (!p) return null;
  if (!dbInstance) {
    dbInstance = drizzle(p, { schema });
  }
  return dbInstance;
}

export async function checkPostgresConnectivity(force = false): Promise<{
  mode: "postgres" | "local-fallback";
  connected: boolean;
  pgvectorReady: boolean;
  error?: string;
}> {
  if (isLocalStoreForced()) {
    return { mode: "local-fallback", connected: true, pgvectorReady: false };
  }
  if (!force && lastPgCheck && Date.now() - lastPgCheck.checkedAt < 10_000) {
    return {
      mode: lastPgCheck.ok ? "postgres" : "local-fallback",
      connected: true,
      pgvectorReady: lastPgCheck.ok,
      ...(lastPgCheck.error ? { error: lastPgCheck.error } : {}),
    };
  }
  const p = getPgPool();
  if (!p) {
    return { mode: "local-fallback", connected: true, pgvectorReady: false };
  }
  try {
    await p.query("SELECT 1");
    const ext = await p.query("SELECT 1 FROM pg_extension WHERE extname = 'vector'");
    const pgvectorReady = (ext.rowCount ?? 0) > 0;
    lastPgCheck = { ok: true, checkedAt: Date.now() };
    return { mode: "postgres", connected: true, pgvectorReady };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database connection failed";
    lastPgCheck = { ok: false, checkedAt: Date.now(), error: message };
    return {
      mode: "local-fallback",
      connected: true,
      pgvectorReady: false,
      error: message,
    };
  }
}
