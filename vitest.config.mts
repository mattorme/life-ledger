import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

/**
 * Pure logic only: src/analytics and src/lib import nothing from React Native,
 * which is what keeps this suite out of the Metro transform pipeline and fast.
 */
export default defineConfig({
  resolve: { alias: { '@': resolve(import.meta.dirname, './src') } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/analytics/**', 'src/lib/**', 'src/services/integrations/**', 'src/features/command/fuzzy.ts', 'src/features/reminders/schedule.ts'],
      thresholds: { branches: 80, functions: 85, lines: 85, statements: 85 },
    },
  },
});
