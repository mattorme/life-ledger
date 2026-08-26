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
      'supabase/functions/**',
      'supabase/.branches/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Architectural boundaries from docs/02-architecture.md §1.
      // src/services is exempted below — that is where the client belongs.
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['**/services/supabase/client', '@supabase/supabase-js'],
            message: 'Construct or use the Supabase client only inside src/services.',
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
    // The service layer is the one place allowed to hold the database client.
    files: ['src/services/**', 'scripts/**'],
    rules: { 'no-restricted-imports': 'off' },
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
