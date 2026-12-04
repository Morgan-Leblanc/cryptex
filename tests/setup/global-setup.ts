import { runMigrations } from '../../scripts/migrate.js';

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://morganleblanc@localhost:5432/cryptex_test';
  await runMigrations(url);
}
