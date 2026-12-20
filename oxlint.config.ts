import { defineConfig } from 'oxlint'

export default defineConfig({
  $schema: './node_modules/oxlint/configuration_schema.json',
  categories: {
    correctness: 'warn',
    style: 'error'
  },
  ignorePatterns: [
    '**/node_modules/',
    'node_modules',
    '**/dist/',
    '**/quasar.config.*.temporary.compiled*',
    '**/.quasar/',
    '**/database.types.ts',
    'apps/*/src-cordova/',
    'apps/*/src-capacitor/',
    'apps/*/src/router/typed-router.d.ts'
  ],
  options: {
    maxWarnings: 10,
    typeAware: true,
    typeCheck: true
  },

  plugins: ['typescript', 'vue', 'import', 'eslint', 'promise', 'unicorn'],

  rules: {
    'eslint/no-unused-vars': 'error',
    'import/no-named-export': 'off',
    'import/prefer-default-export': 'off',
    'typescript/prefer-function-type': 'off',
    'one-var': 'off',
    'sort-keys': 'off',
    'capitalized-comments': 'off',
    'sort-imports': 'off',
    'import/no-nodejs-modules': 'off',
    'import/exports-last': 'off',
    'import/group-exports': 'off',
    'max-statements': 'off',
    'promise/prefer-await-to-callbacks': 'off',
    'id-length': 'off',
    'no-magic-numbers': 'off',
    'unicorn/no-nested-ternary': 'off',
    'no-nested-ternary': 'off',
    'no-ternary': 'off',
    'typescript/prefer-string-starts-ends-with': 'off',
    'unicorn/filename-case': 'off',
    'unicorn/no-null': 'off',
    'func-style': 'allow'
  }
})
