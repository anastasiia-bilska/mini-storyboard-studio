import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist', 'data', 'test-results', 'playwright-report']),
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['client/**/*.{ts,tsx}'], extends: [reactHooks.configs.flat.recommended] },
  {
    // A blank line before return, after declarations and around multi-line blocks, so the
    // steps of a function read apart. Core rule, deprecated in favour of @stylistic but kept
    // until ESLint 11; move to @stylistic/padding-line-between-statements then.
    rules: {
      'padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: ['const', 'let'], next: '*' },
        { blankLine: 'any', prev: ['const', 'let'], next: ['const', 'let'] },
        { blankLine: 'always', prev: '*', next: ['multiline-block-like', 'multiline-expression'] },
        { blankLine: 'always', prev: ['multiline-block-like', 'multiline-expression'], next: '*' },
        { blankLine: 'always', prev: 'multiline-const', next: '*' },
        { blankLine: 'always', prev: '*', next: 'multiline-const' },
      ],
    },
  },
);
