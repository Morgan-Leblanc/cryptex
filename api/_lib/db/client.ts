import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

/** SSL requis pour Neon (et toute URL qui le demande explicitement), pas pour le Postgres local. */
export function needsSsl(url: string): boolean {
  return /sslmode=require/.test(url) || /\.neon\.tech/.test(url);
}

let pool: pg.Pool | null = null;
let db: Database | null = null;

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL environment variable not set');
  return url;
}

/**
 * Pool réutilisé entre invocations d'une même instance serverless.
 * `max` reste bas : sur Vercel chaque instance ouvre son propre pool (utiliser l'URL poolée de Neon).
 */
export function getDb(): Database {
  if (db) return db;
  const url = getDatabaseUrl();
  pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 10_000,
    ssl: needsSsl(url) ? { rejectUnauthorized: true } : undefined,
  });
  db = drizzle(pool, { schema });
  return db;
}

export async function closeDb(): Promise<void> {
  if (pool) await pool.end();
  pool = null;
  db = null;
}
