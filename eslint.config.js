import js from '@eslint/js';
import importX from 'eslint-plugin-import-x';
import tseslint from 'typescript-eslint';

const restrict = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }],
});

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'eslint.config.js',
      'commitlint.config.js',
      // Not part of the application workspaces.
      'instructions/**',
      'tools/**',
      'work/**',
      'echo-mcp/**',
      'hello-genai/**',
      'project-jira-automation/**',
      'spec/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommendedTypeChecked],
    plugins: { 'import-x': importX },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          pathGroups: [
            { pattern: '@jca/**', group: 'external', position: 'after' },
            { pattern: '*.css', group: 'sibling', position: 'after' },
            { pattern: '*.module.css', group: 'sibling', position: 'after' },
          ],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'never',
        },
      ],
    },
  },
  // Layering (specification §9.2): routes -> services -> clients / repositories -> db.
  {
    files: ['apps/api/src/routes/**/*.ts'],
    rules: restrict(
      ['**/repositories/**', '**/clients/**'],
      'Routes may only call services (spec §9.2).',
    ),
  },
  {
    files: ['apps/api/src/services/**/*.ts'],
    rules: restrict(['**/routes/**'], 'Services must not import from routes (spec §9.2).'),
  },
  {
    files: ['apps/api/src/repositories/**/*.ts', 'apps/api/src/clients/**/*.ts'],
    rules: restrict(
      ['**/routes/**', '**/services/**', '**/jobs/**'],
      'Repositories and clients must not import from higher layers (spec §9.2).',
    ),
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      ...restrict(
        ['@jca/api', '@jca/api/*'],
        'The web app must not import from the API (spec §9.2).',
      ),
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Render Jira and Confluence text as plain text (spec §7.2).',
        },
      ],
    },
  },
  // Test helpers deal with loosely typed HTTP responses.
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
