import tseslint from 'typescript-eslint'
import globals from 'globals'

// G2: lint sem erro e sem warning em api/src e web/src. Pega variável/import
// sem uso e `any` explícito. Escopo restrito às pastas da regra (nunca kit-gates).
const unusedVars = [
  'error',
  { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true },
]

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'kit-gates/**',
      'blackbox/**',
      'scripts/**',
      '**/*.config.*',
      '**/*.d.ts',
    ],
  },
  {
    files: ['api/src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
      globals: { ...globals.node },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': unusedVars,
      'no-unused-vars': 'off',
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': unusedVars,
      'no-unused-vars': 'off',
    },
  },
]
