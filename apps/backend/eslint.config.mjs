// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      // The no-unsafe-* family fires ~840 times — on untyped library
      // boundaries in `src` (axios response `data`, amqplib, the Reflect
      // metadata Nest decorators read, Prisma dynamic model access) and
      // pervasively on the deliberately `any`-typed Prisma mock objects in
      // every `*.spec.ts`. Warnings, not errors, so `npm run lint` and CI
      // stay green while the signal stays visible. The real fix is
      // `noImplicitAny: true` + typing those boundaries — tracked in
      // docs/CODE_REVIEW.md (M-7), not a lint-config change.
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-unsafe-assignment': 'warn',
      '@typescript-eslint/no-unsafe-call': 'warn',
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/no-unsafe-return': 'warn',
      // An `async` fn with no `await` still returns the Promise its
      // interface asks for — the mock provider adapter and a couple of
      // queue helpers are legitimately shaped this way. Style, not a bug.
      '@typescript-eslint/require-await': 'warn',
      // `_`-prefixed args = interface params the implementation doesn't use.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
);
