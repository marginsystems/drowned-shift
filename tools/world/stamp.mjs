// Tells which map the pictures of the rooms were taken of: a sum over the bake and the places.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export function stamp(root = '.') {
  const h = createHash('sha256')
  for (const f of ['cannery.bin', 'light-lamps.webp', 'light-moon.webp']) h.update(readFileSync(`${root}/public/world/${f}`))
  const layout = readFileSync(`${root}/src/world/layout.ts`, 'utf8'); h.update(layout.slice(layout.indexOf('export const VIEWS'), layout.indexOf('/** The box a picture')))
  return h.digest('hex').slice(0, 16)
}
