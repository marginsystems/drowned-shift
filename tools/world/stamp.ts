// Tells which map the pictures of the rooms were taken of: a sum over all files of the map but the pictures themselves, and over the numbers of layout.ts.
// The painted pictures of the opening (open-*) and its ways for the camera (SHOTS) are left out: no room shows any of them.
// What it does not know is a change of the shaders: whoever changes how a room looks there takes the pictures again.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as layout from '../../src/world/layout.ts'

export function stamp(root = '.') {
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
