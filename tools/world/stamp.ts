import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as layout from '../../src/world/layout.ts'

export function stamp(root = '.'): string {
  const h = createHash('sha256'),
    dir = `${root}/public/world/`
  for (const f of readdirSync(dir)
    .filter(f => !f.startsWith('rooms') && !f.startsWith('open-') && statSync(dir + f).isFile())
    .sort())
    h.update(f).update(readFileSync(dir + f))
  h.update(
    JSON.stringify(
      Object.entries(layout)
        .filter(([name, v]) => typeof v !== 'function' && name !== 'SHOTS')
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
  )
  return h.digest('hex').slice(0, 16)
}
