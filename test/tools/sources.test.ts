import { stripTypeScriptTypes } from 'node:module'
import { describe, expect, it } from 'vitest'
import { circles, comments, longFiles, lostTests, plainScripts, shaderComments } from '../../tools/sources.ts'

describe('sources', () => {
  it('finds plain JavaScript in every folder, also where the other rules do not look', () => {
    expect(plainScripts(['src/a.ts', '.claude/skills/motion/gait.js', 'public/b.mjs', 'docs/notes/a.json'])).toEqual([
      '.claude/skills/motion/gait.js is plain JavaScript. Write it as strict TypeScript: node runs .ts files directly.',
      'public/b.mjs is plain JavaScript. Write it as strict TypeScript: node runs .ts files directly.',
    ])
  })

  it('names a test that vitest would never run', () => {
    expect(
      lostTests(['test/fx/light.test.ts', 'src/fx/light.test.ts', 'test/fx/light.spec.ts', 'src/fx/light.ts']),
    ).toEqual([
      'src/fx/light.test.ts never runs. Tests are test/<folder>/<name>.test.ts.',
      'test/fx/light.spec.ts never runs. Tests are test/<folder>/<name>.test.ts.',
    ])
  })

  it('knows that vitest passes over every *.config.* file', () => {
    expect(lostTests(['test/vite.config.test.ts'])).toHaveLength(1)
  })

  it('finds a file that is too long in every language, and counts no empty end', () => {
    const lines = (n: number): string => 'x\n'.repeat(n)
    const sources = new Map([
      ['src/ui/style.css', lines(1001)],
      ['tools/world/cannery.py', lines(1655)],
      ['src/fx/light.ts', lines(1000) + '\n'],
    ])
    expect(longFiles(sources)).toEqual([
      'src/ui/style.css has 1001 lines. Split it by what its parts do, 1000 is the most.',
      'tools/world/cannery.py has 1655 lines. Split it by what its parts do, 1000 is the most.',
    ])
  })

  it('finds a comment in a style sheet, a page and a script, and leaves strings and licences alone', () => {
    const sources = new Map([
      ['src/ui/style.css', "/* red */\na { color: #fff; content: '/* no */' }\n/* SIL Open Font License 1.1 */"],
      ['index.html', '<!doctype html>\n<!-- the page -->\n<title>#1</title>'],
      [
        'tools/a.py',
        "#!/usr/bin/env python3\nc = '#fff' + \"it's # one\"\nd = '''\n# text\n'''\ne = 1  # one\n# CC0 by its maker",
      ],
      ['tools/b.py', '# needs the CC0 asset packs, and no licence'],
      ['src/fx/rain.glsl', '// SPDX-License-Identifier: MIT\nfloat a; // the fall\n/* and the wind */'],
      [
        'tools/all.sh',
        "#!/bin/sh\n# every gun\necho \"${#1} # no\" ${#2}\nprintf x # why\ncd /;# there\nprintf a' # no' don\\'t\n#! nor this\n",
      ],
      ['.github/workflows/ci.yml', "name: \"CI # 1\"\n# once a push\nrun: don't # and here\nkey: a;#b\nsay: a-'b # c'"],
      ['src/a.ts', '// ESLint finds this one'],
    ])
    expect(comments(sources).map(problem => problem.split(' ')[0])).toEqual([
      'src/ui/style.css:1',
      'index.html:2',
      'tools/a.py:6',
      'tools/b.py:1',
      'src/fx/rain.glsl:2',
      'src/fx/rain.glsl:3',
      'tools/all.sh:2',
      'tools/all.sh:4',
      'tools/all.sh:5',
      'tools/all.sh:7',
      '.github/workflows/ci.yml:2',
      '.github/workflows/ci.yml:3',
      '.github/workflows/ci.yml:5',
    ])
  })

  it('finds a comment inside a shader, and leaves addresses and the tests alone', () => {
    const sources = new Map([
      ['src/a.ts', 'const a = `\nfloat b = 1.; // one\n${c}\n/* two */ float d;`'],
      ['src/b.ts', "const b = 'https://openwebarcade.com', c = `https://${b}/a`, d = 'x; // three'"],
      ['test/c.test.ts', "const e = '// four'"],
    ])
    expect(shaderComments(sources).map(problem => problem.split(' ')[0])).toEqual([
      'src/a.ts:2',
      'src/a.ts:4',
      'src/b.ts:1',
    ])
  })

  it('finds files that import each other, also over a third one and through an export', () => {
    const sources = new Map([
      ['src/a.ts', "import { b } from './deep/b.ts'"],
      ['src/deep/b.ts', "export { c } from '../c.ts'"],
      ['src/c.ts', "import './a.ts'"],
      ['src/d.ts', "import { a } from './a.ts'"],
    ])
    expect(circles(sources)).toEqual([
      'These files import each other: src/a.ts -> src/deep/b.ts -> src/c.ts -> src/a.ts',
    ])
  })

  it.each(['./b', './b.js', './b.ts'])('follows an import however it is spelled: %s', spelled => {
    const sources = new Map([
      ['src/a.ts', `import { b } from '${spelled}'`],
      ['src/b.ts', "export * from './a.ts'"],
    ])
    expect(circles(sources)).toEqual(['These files import each other: src/a.ts -> src/b.ts -> src/a.ts'])
  })

  it('follows an import that waits until it is needed', () => {
    const sources = new Map([
      ['src/a.ts', "export const open = async () => (await import('./b.ts')).b"],
      ['src/b.ts', "import { open } from './a.ts'"],
    ])
    expect(circles(sources)).toHaveLength(1)
  })

  it('follows an import that names a folder', () => {
    const sources = new Map([
      ['src/a.ts', "import { b } from './deep'"],
      ['src/deep/index.ts', "export { a } from '../a'"],
    ])
    expect(circles(sources)).toEqual(['These files import each other: src/a.ts -> src/deep/index.ts -> src/a.ts'])
  })

  it('lets a type come back the other way', () => {
    const sources = new Map([
      ['src/a.ts', "import { b } from './b.ts'"],
      ['src/b.ts', "import type { A } from './a.ts'"],
    ])
    expect(circles(sources)).toEqual([])
  })

  it('counts a type named inside the braces, because verbatimModuleSyntax still loads that file', () => {
    const sources = new Map([
      ['src/a.ts', "import { b } from './b.ts'"],
      ['src/b.ts', "import { type A } from './a.ts'"],
    ])
    expect(stripTypeScriptTypes(sources.get('src/b.ts')!)).toContain("from './a.ts'")
    expect(circles(sources)).toHaveLength(1)
  })
})
