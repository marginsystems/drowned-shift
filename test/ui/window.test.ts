// The shop window: what the arcade reads about the game, and whether the links in the README lead somewhere.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')

describe('the arcade entry', () => {
  const entry = JSON.parse(readFileSync(join(root, 'openwebarcade.json'), 'utf8')) as Record<string, string>
  it('says everything the arcade asks for', () => {
    expect(Object.keys(entry).sort()).toEqual([
      'controls',
      'cover',
      'description',
      'developer',
      'developer_url',
      'engine',
      'genre',
      'license',
      'license_url',
      'source_url',
      'summary',
      'title',
    ])
    expect(entry).toMatchObject({
      title: 'Drowned Shift',
      engine: 'three-js',
      license: 'mit',
      developer: 'Margin Systems',
      source_url: 'https://github.com/marginsystems/drowned-shift',
    })
    expect(entry.summary.length).toBeGreaterThanOrEqual(20)
    expect(entry.summary.length).toBeLessThanOrEqual(160)
    expect(entry.description.length).toBeGreaterThan(100)
    expect(entry.controls.length).toBeLessThanOrEqual(400) /* the arcade takes no more */
    expect(entry.description).toContain('Built with AI agents')
  })
  it('has a cover that is big enough', () => {
    const jpg = readFileSync(join(root, entry.cover))
    expect(jpg.readUInt16BE(0)).toBe(0xffd8)
    // The size stands in the first frame header.
    let at = 2
    while (![0xc0, 0xc1, 0xc2].includes(jpg[at + 1])) at += 2 + jpg.readUInt16BE(at + 2)
    expect(jpg.readUInt16BE(at + 7)).toBeGreaterThanOrEqual(1280)
    expect(jpg.readUInt16BE(at + 5)).toBeGreaterThanOrEqual(720)
  })
})

it('names in the game whoever has to be named', () => {
  // CC BY asks for the names where the work is used, and a player of the arcade never sees ASSETS.md.
  const rows = readFileSync(join(root, 'ASSETS.md'), 'utf8')
      .split('\n')
      .filter(l => l.startsWith('|') && /CC BY/.test(l)),
    menus = readFileSync(join(root, 'src/ui/menus.ts'), 'utf8')
  expect(rows.length).toBeGreaterThan(0)
  for (const row of rows)
    for (const name of row
      .split('|')[3]!
      .split(',')
      .map(n => n.trim()))
      expect(menus).toContain(name)
  expect(menus).toContain('creativecommons.org/licenses/by/4.0')
})

it('says in the menu who built the game', () => {
  // In the menu itself: the page "Credits" is one that hardly anybody opens.
  const menus = readFileSync(join(root, 'src/ui/menus.ts'), 'utf8')
  expect(menus).toContain("'Built by ', el('b', '', 'Mergestorm')")
  expect(menus).toContain("maker.href = 'https://mergestorm.ai/?utm_source=drowned-shift&")
  const menu = menus.split('const menu = el(')[1].split('\n  const ')[0]
  expect(menu).toContain("'page menu'")
  expect(menu).toMatch(/\bmaker,?\s*\)/)
})

it('has no link in the README that leads nowhere', () => {
  const text = readFileSync(join(root, 'README.md'), 'utf8'),
    links = [...text.matchAll(/\]\(([^)\s]+)\)|(?:src|href|srcset)="([^"]+)"/g)]
      .map(m => m[1] ?? m[2])
      .filter(l => !/^(https?:|#|mailto:)/.test(l))
  expect(links.length).toBeGreaterThan(3)
  expect(links.filter(l => !existsSync(join(root, l.split('#')[0])))).toEqual([])
})
