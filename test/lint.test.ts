import { ESLint } from 'eslint'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const eslint = new ESLint({ cwd: root })
const rulesIn = async (code: string, file = 'src/main.ts') => {
  const [result] = await eslint.lintText(code, { filePath: resolve(root, file) })
  return new Set(result.messages.map(message => message.ruleId))
}

it.each([
  ['any', 'export const a: any = 1\n', '@typescript-eslint/no-explicit-any'],
  ['any hidden in an array', 'export const a: any[] = []\n', '@typescript-eslint/no-explicit-any'],
  [
    'any that comes out of JSON',
    "export const a: string = JSON.parse('1')\n",
    '@typescript-eslint/no-unsafe-assignment',
  ],
  ['a switched off type error', '// @ts-ignore\nexport const a = 1\n', '@typescript-eslint/ban-ts-comment'],
  ['a file without types', '// @ts-nocheck\nexport const a = 1\n', '@typescript-eslint/ban-ts-comment'],
  ['a switched off rule', '/* eslint-disable */\nexport const a: any = 1\n', '@typescript-eslint/no-explicit-any'],
  ['a comment', '// what this is\nexport const a = 1\n', 'local/no-comments'],
  [
    'an export without a return type',
    'export function a() {\n  return 1\n}\n',
    '@typescript-eslint/explicit-module-boundary-types',
  ],
  [
    'a shape without a name',
    'export const a: { b: 1; c: 1; d: 1; e: 1 } = { b: 1, c: 1, d: 1, e: 1 }\n',
    'no-restricted-syntax',
  ],
  [
    'a shape without a name inside another type',
    'export const a = new Map<string, { b: 1; c: 1; d: 1; e: 1 }>()\n',
    'no-restricted-syntax',
  ],
  ['a comment that speaks of a licence', '// the licence check is wrong\nexport const a = 1\n', 'local/no-comments'],
  ['a forgotten promise', 'Promise.resolve(1)\n', '@typescript-eslint/no-floating-promises'],
  ['an unused name', 'const a = 1\n', '@typescript-eslint/no-unused-vars'],
  ['a loose comparison', 'export const a = (b: number): boolean => b == 1\n', 'eqeqeq'],
  [
    'a missing case',
    "export const a = (b: 'c' | 'd'): void => {\n  switch (b) {\n    case 'c':\n  }\n}\n",
    '@typescript-eslint/switch-exhaustiveness-check',
  ],
  ['a test that is left out', 'export const a = 1\nit.skip()\n', 'no-restricted-syntax'],
  ['a table of tests of which one runs', 'export const a = 1\nit.only.each([1])()\n', 'no-restricted-syntax'],
  ['a test that runs beside others and alone', 'export const a = 1\nit.concurrent.only()\n', 'no-restricted-syntax'],
  ['a file that is too long', 'export {}\n'.repeat(1001), 'max-lines'],
])('the lint refuses %s', async (_, code, rule) => {
  expect(await rulesIn(code)).toContain(rule)
})

it('refuses plain JavaScript', async () => {
  expect(await rulesIn('export const a = 1\n', 'tools/plain.mjs')).toContain('local/no-plain-javascript')
})

it.each([
  ['a licence line', '// SPDX-License-Identifier: MIT\nexport const a = 1\n'],
  ['a licence block', '/*!\n * @license MIT\n * Copyright somebody\n */\nexport const a = 1\n'],
  ['a shape with a name of its own', 'export type A = { b: 1; c: 1; d: 1; e: 1 } | { f: 1; g: 1; h: 1; i: 1 }\n'],
])('the lint lets %s be', async (_, code) => {
  expect(await rulesIn(code)).toEqual(new Set())
})

it('has nothing against clean code', async () => {
  expect(await rulesIn('export function twice(n: number): number {\n  return n * 2\n}\n')).toEqual(new Set())
})
