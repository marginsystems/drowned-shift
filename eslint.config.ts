import js from '@eslint/js'
import type { Rule } from 'eslint'
import tseslint from 'typescript-eslint'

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

const KEPT = /^(?:\/\s*<reference|[\s*!]*(?:@?licen[cs]e|(?:©\s*)?copyright|SPDX|@vitest|@vite-ignore|[@#]__PURE__))/i

const noComments: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      comment:
        'No comments in the code. Say it with a name, a type or a test. A reason or a measured number goes into docs/notes/.',
    },
  },
  create: context => ({
    Program() {
      for (const comment of context.sourceCode.getAllComments()) {
        if (!KEPT.test(comment.value) && comment.loc) context.report({ loc: comment.loc, messageId: 'comment' })
      }
    },
  }),
}

const local = {
  rules: { 'no-comments': noComments, 'no-plain-javascript': noPlainJavaScript },
}

const shapes = [
  {
    selector:
      'TSTypeLiteral[members.length>3]:not(TSTypeAliasDeclaration > TSTypeLiteral, TSTypeAliasDeclaration > :matches(TSUnionType, TSIntersectionType) > TSTypeLiteral)',
    message: 'Give this shape a name in the file that owns it and import the type.',
  },
  {
    selector:
      'MemberExpression[property.name=/^(?:only|skip|todo|fails)$/]:matches([object.name=/^(?:test|it|describe)$/], [object.object.name=/^(?:test|it|describe)$/])',
    message: 'Every test runs every time.',
  },
]

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'film/**', '.claude/**', 'shots/**'] },
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    plugins: { local },
    rules: { 'local/no-plain-javascript': 'error' },
  },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { noInlineConfig: true },
    plugins: { local },
    rules: {
      'local/no-comments': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'max-lines': ['error', 1000],
      'no-debugger': 'error',
      'no-undef': 'off',
      'no-restricted-syntax': ['error', ...shapes],
      'no-eval': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': true },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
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
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true, allowBoolean: true }],
    },
  },
)
