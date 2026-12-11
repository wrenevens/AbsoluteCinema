import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'supabase/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/dist/**',
      'package-lock.json',
      // Design/reference documents are not executable source.
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.node,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // JSX components and props are consumed by the bundler, not lint.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.node,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // Deliberate unused parameters in middleware interfaces are prefixed "_".
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // The web app runs in the browser, not Node.
    files: ['apps/web/**/*.{js,jsx,ts,tsx}', 'supabase/ap-bank/src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // Let Prettier own all formatting rules.
  prettier,
);
