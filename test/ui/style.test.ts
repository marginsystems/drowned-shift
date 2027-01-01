import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const ui = join(import.meta.dirname, '../../src/ui'),
  parts = readdirSync(join(ui, 'style')).map(name => ({ name, css: readFileSync(join(ui, 'style', name), 'utf8') }))

function badDivisions(text: string) {
  const bad: string[] = [],
    open: boolean[] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') {
      const name = /[\w-]*$/.exec(text.slice(Math.max(0, i - 40), i))![0]
      open.push(/^(calc|min|max|clamp)$/.test(name) || (name === '' && !!open.at(-1)))
    } else if (text[i] === ')') open.pop()
    else if (text[i] === '/' && open.at(-1) && !/^\/\s*[\d.]+(?![\w.%])/.test(text.slice(i, i + 20)))
      bad.push(text.slice(Math.max(0, i - 24), i + 12))
  }
  return bad
}

it('divides by plain numbers only', () => {
  expect(badDivisions('.a{width:calc(100vh/440px)}.b{--t:clamp(1px,(2em + 1px)/var(--u),3px)}')).toHaveLength(2)
  expect(
    badDivisions(
      '.a{width:calc(100vh/440);font:700 1em/1.2em x;background:url(a/b.png) 0 0/.5em 100%;height:calc((1em + 2px)/3)}',
    ),
  ).toEqual([])
  for (const { name, css } of parts) expect(badDivisions(css), name).toEqual([])
})

it('puts every part in once', () => {
  const whole = readFileSync(join(ui, 'style.css'), 'utf8')
  expect([...whole.matchAll(/^@import '\.\/style\/(.+)';$/gm)].map(m => m[1]).sort()).toEqual(
    parts.map(p => p.name).sort(),
  )
})
