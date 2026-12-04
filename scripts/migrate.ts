// Applique les migrations Drizzle (dossier ./drizzle) sur DATABASE_URL_UNPOOLED ou DATABASE_URL.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { needsSsl } from '../api/_lib/db/client.js';

export async function runMigrations(url: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: needsSsl(url) ? { rejectUnauthorized: true } : undefined });
  try {
    await migrate(drizzle(pool), { migrationsFolder: new URL('../drizzle', import.meta.url).pathname });
  } finally {
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL (ou DATABASE_URL_UNPOOLED) doit être défini');
    process.exit(1);
  }
  runMigrations(url)
    .then(() => console.log('Migrations appliquées'))
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
