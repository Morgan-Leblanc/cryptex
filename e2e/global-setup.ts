import pg from 'pg';
import { runMigrations } from '../scripts/migrate.js';

export default async function globalSetup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://morganleblanc@localhost:5432/cryptex_test';
  await runMigrations(url);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query('TRUNCATE game_state, players, admin_users');
  await client.end();
}
