import { DECK, SLIP } from './building.ts'
import { STAIRS } from './floors.ts'
import { box, rail, ramp, type Solid, type Slope } from './shapes.ts'

const deck = (x0: number, x1: number, z0: number, z1: number) =>
  box('grating', 'metal', x0, x1, DECK - 0.12, DECK, z0, z1)
const toBoiler: Slope = { ...STAIRS.boiler, y: DECK, y1: 0, up: 'z' },
  toSlipway: Slope = { ...STAIRS.slipway, y: DECK, y1: 0, up: 'x' }

export const GANTRY: Solid[] = [
  deck(2.6, 22.4, 8.2, 10),
  deck(2.6, 4.6, 5.4, 8.2),
  deck(2.4, 6.2, 3.2, 5),
  ...rail(4.6, DECK, 8.2, 22.4, DECK, 8.2),
  ...rail(2.6, DECK, 10, 20.6, DECK, 10),
  ...rail(2.6, DECK, 5.4, 2.6, DECK, 10),
  ...rail(4.6, DECK, 5.4, 4.6, DECK, 8.2),
  ...rail(2.4, DECK, 3.2, 6.2, DECK, 3.2),
  ...rail(20.6, DECK, 10, 20.6, 0, 14.6),
  ...rail(6.2, DECK, 3.2, 10.8, 0, 3.2),
  ramp('stairs', 'metal', toBoiler, 0.2, 'none'),
  ramp('stairs', 'metal', toSlipway, 0.2, 'none'),
  ramp('none', 'metal', toBoiler, 0, 'only', -0.12, -0.2),
  ramp('none', 'metal', toSlipway, 0, 'only', -0.12, -0.2),
  ...rail(SLIP.x0, 0, -17, SLIP.x0, 0, -5.8),
  ...rail(SLIP.x1, 0, -17, SLIP.x1, 0, -5.8),
]
