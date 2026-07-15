import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Pinned so coverage include/exclude globs are always relative to this
  // project's own directory, regardless of whether vitest is invoked from
  // the monorepo root (workspace mode), via --project, or from here
  // directly — without this, coverage.root silently resolves to whatever
  // cwd vitest was launched from, and exclude patterns stop matching.
  root: import.meta.dirname,
  test: {
    name: 'api',
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: [
        '**/*.d.ts',
        'src/server.ts',
        'src/db/migrations/**',
        'src/db/migrate.ts',
        'src/db/seed.ts',
        'src/db/types.ts',
      ],
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100,
      },
    },
  },
});
