import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // firestore.rules.test.ts in the repo root is a list of scenarios, not a Vitest suite
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
