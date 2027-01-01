import type { Rule } from 'eslint'
import tseslint from 'typescript-eslint'

const noEslintDisable: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { banned: 'Do not add an eslint-disable comment. Change the code.' },
  },
  create: context => ({
    Program() {
      for (const comment of context.sourceCode.getAllComments()) {
        if (/eslint-disable/.test(comment.value) && comment.loc)
          context.report({ loc: comment.loc, messageId: 'banned' })
      }
    },
  }),
}

const noPlainJavaScript: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      plain: 'No plain JavaScript in this repository. Write it as strict TypeScript: node runs .ts files directly.',
    },
  },
  create: context => ({
    Program(node) {
      context.report({ node, messageId: 'plain' })
    },
  }),
}

const local = { rules: { 'no-eslint-disable': noEslintDisable, 'no-plain-javascript': noPlainJavaScript } }

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'film/**', '.claude/**', 'shots/**'] },
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    plugins: { local },
    rules: { 'local/no-plain-javascript': 'error' },
  },
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { local },
    rules: {
      'local/no-eslint-disable': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'max-lines': ['error', 1000],
      'no-debugger': 'error',
      'no-eval': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': true },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      '@typescript-eslint/await-thenable': 'off',
      '@typescript-eslint/no-implied-eval': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
    },
  },
)
