import { existsSync, readFileSync, readdirSync, statSync, type Stats } from 'node:fs'

export const PARTS: [string, RegExp][] = [
  ['World', /^world\//],
  ['Zombies', /^zombies\//],
  ['Stations', /^stations\//],
  ['Sound recordings', /^sound\//],
  ['Hands', /^weapons\/(hands|arms)/],
  ['Eight guns', /^weapons\/(sidearm|smg|carbine|lever|pump|lmg|flare|harpoon)/],
  ['Knife and the rest of the weapons', /^weapons\//],
  ['Code and interface', /^(assets\/|ui\/|index\.html$)/],
]
export function budgets(text: string): Map<string, number> {
  const part = text.split(/^## /m).find(p => p.startsWith('Size')) ?? ''
  return new Map(
    [...part.matchAll(/^\| ([^|]+?) +\| *([\d.]+) *\|/gm)].map(([, name, mb]): [string, number] => [name, +mb]),
  )
}
export function sizes(
  files: readonly [string, number][],
  allowed: ReadonlyMap<string, number>,
): [name: string, mb: number, most: number | undefined][] {
  const now = new Map(PARTS.map(([name]) => [name, 0]))
  for (const [path, bytes] of files) {
    const name = PARTS.find(([, fits]) => fits.test(path))?.[0] ?? 'In no part'
    now.set(name, (now.get(name) ?? 0) + bytes / 1e6)
  }
  return (
    [...[...now].sort((a, b) => b[1] - a[1]), ['Together', [...now.values()].reduce((a, b) => a + b, 0)]] as [
      string,
      number,
    ][]
  ).map(([name, mb]): [string, number, number | undefined] => [name, mb, allowed.get(name)])
}

if (process.argv[1]?.endsWith('size.ts') && existsSync('dist')) {
  const files = readdirSync('dist', { recursive: true, encoding: 'utf8' })
    .map((p): [string, Stats] => [p.replaceAll('\\', '/'), statSync('dist/' + p)])
    .filter(([, s]) => s.isFile())
    .map(([p, s]): [string, number] => [p, s.size])
  console.log('\n' + 'Size of dist/ in MB'.padEnd(34) + '   now   at most')
  for (const [name, mb, most] of sizes(files, budgets(readFileSync('docs/DESIGN.md', 'utf8'))))
    console.log(
      `${name.padEnd(34)}${mb.toFixed(1).padStart(6)}${(most?.toFixed(1) ?? '-').padStart(10)}${most !== undefined && mb > most ? '   over' : ''}`,
    )
}
