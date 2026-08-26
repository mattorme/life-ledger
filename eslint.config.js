const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'node_modules/*',
      'src/design/theme.css',
      // Generated, not authored.
      'src/types/database.ts',
      'supabase/.temp/**',
      'supabase/.branches/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Architectural boundaries from docs/02-architecture.md §1.
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['**/services/supabase*'],
            message: 'Database access belongs in src/services, not in UI.',
          },
        ],
      }],
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-depth': ['warn', 4],
      'max-params': ['warn', 5],
      complexity: ['warn', 12],
    },
  },
  {
    // JSX conditional rendering inflates cyclomatic complexity without adding
    // real branching, so screens get a higher ceiling than pure logic modules.
    files: ['**/*.tsx'],
    rules: { complexity: ['warn', 18] },
  },
  {
    files: ['tailwind.config.ts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // src/analytics must stay pure so it runs in Vitest, on device and in Edge Functions.
    files: ['src/analytics/**/*.ts'],
    ignores: ['src/analytics/**/__tests__/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [
          { name: 'react-native', message: 'src/analytics must stay free of React Native.' },
          { name: 'react', message: 'src/analytics must stay pure TypeScript.' },
        ],
      }],
    },
  },
];
