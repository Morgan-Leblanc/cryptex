import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://morganleblanc@localhost:5432/cryptex_test';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'api',
          environment: 'node',
          include: ['tests/api/**/*.test.ts'],
          globalSetup: ['tests/setup/global-setup.ts'],
          env: { DATABASE_URL: TEST_DATABASE_URL, JWT_SECRET: 'test-secret' },
          // Tous les tests API partagent la même base : exécution séquentielle.
          fileParallelism: false,
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: ['src/test/setup.ts'],
        },
      },
    ],
  },
});
