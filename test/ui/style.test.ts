// What a stylesheet may not ask of a browser that is a year old.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** Every sum that divides by something else than a plain number. A length divided by a length is a number only in new browsers: in the others the whole rule falls away. */
function badDivisions(css: string) {
  const bad: string[] = [],
    open: boolean[] = [],
    text = css.replace(/\/\*[\s\S]*?\*\//g, '')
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
  expect(badDivisions(readFileSync(join(import.meta.dirname, '../../src/ui/style.css'), 'utf8'))).toEqual([])
})
