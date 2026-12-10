import js from '@eslint/js';
import { plugin as shadcn } from '@shadcn/lint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist', 'coverage', '.agents', '.claude', '.cursor', 'node_modules']),
  js.configs.recommended,
  tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { shadcn },
    rules: {
      // Strict mode: every @shadcn/lint rule is an error.
      'shadcn/no-restyle': ['error', { allow: ['layout'] }],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': ['error', { allow: ['layout'] }],
      'shadcn/no-inline-styles': 'error',
      'shadcn/no-unknown-classes': 'error',
      'shadcn/require-static-classes': 'error',
    },
  },
  {
    // Generated shadcn primitives own their appearance. `no-raw-colors` and
    // `no-inline-styles` stay enabled here.
    files: ['src/components/ui/**'],
    rules: {
      'shadcn/no-restyle': 'off',
      'shadcn/no-arbitrary-values': 'off',
      'shadcn/require-static-classes': 'off',
      // `cn-*` hooks come from the preset stylesheet; `toaster` is a Sonner hook.
      'shadcn/no-unknown-classes': ['error', { allow: ['cn-*', 'toaster'] }],
    },
  },
]);
