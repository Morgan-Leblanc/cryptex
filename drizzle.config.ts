import { defineConfig } from 'drizzle-kit';

// Les migrations utilisent de préférence la connexion directe (non poolée) de Neon si elle est fournie.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export default defineConfig({
  schema: './api/_lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: url ?? '' },
  strict: true,
  verbose: true,
});
