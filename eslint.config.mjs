import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

const scoped = (files, cfg) => compat.config(cfg).map((c) => ({ ...c, files }));

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/*.config.{js,mjs,cjs}',
      '**/next-env.d.ts',
    ],
  },
  // Base TS rules for the whole monorepo (no React/Next — apps/api and
  // packages/shared are plain Node, not a Next.js app).
  ...scoped(['**/*.{ts,tsx}'], {
    parser: '@typescript-eslint/parser',
    parserOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      ecmaFeatures: { jsx: true },
    },
    env: { browser: true, node: true, es2022: true },
    extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended', 'prettier'],
    plugins: ['@typescript-eslint'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  }),
  // React/Next-specific overlay, apps/web only.
  ...scoped(['apps/web/**/*.{ts,tsx}'], {
    extends: ['plugin:react/recommended', 'plugin:react-hooks/recommended', 'next/core-web-vitals'],
    plugins: ['react', 'react-hooks'],
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
    },
    settings: { react: { version: 'detect' }, next: { rootDir: 'apps/web/' } },
  }),
];
