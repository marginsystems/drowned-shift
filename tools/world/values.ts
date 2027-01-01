import * as layout from '../../src/world/layout.ts'
import { APRON, FACE } from '../../src/world/layout/building.ts'
import { EYE } from '../../src/world/layout/views.ts'

export const values = (): [string, unknown][] =>
  Object.entries<unknown>({ ...layout, APRON, EYE, FACE })
    .filter(([, v]) => typeof v !== 'function')
    .sort(([a], [b]) => (a < b ? -1 : 1))
