import type { Surface } from '../../contract.ts'
import { CRADLE, CRATES, LOCKER, PERKS, type Place } from './places.ts'
import { box, type Solid } from './shapes.ts'

interface Prop {
  look: string
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
  surface: Surface
}
export const PROPS: Prop[] = []
export const FURNITURE: Solid[] = []

const put = (...part: Parameters<typeof box>) => {
  FURNITURE.push(box(...part))
}

function prop(look: string, surface: Surface, x0: number, x1: number, z0: number, z1: number, h: number) {
  PROPS.push({ look, surface, x0, x1, y0: 0, y1: h, z0, z1 })
  put(look, surface, x0, x1, 0, h, z0, z1, 'tall')
}

function table(look: string, x0: number, x1: number, z0: number, z1: number, h: number) {
  PROPS.push({ look, surface: 'metal', x0, x1, y0: 0, y1: h, z0, z1 })
  put(look, 'metal', x0, x1, h - 0.06, h, z0, z1, 'none')
  put(look, 'metal', x0 + 0.08, x1 - 0.08, 0.25, 0.29, z0 + 0.08, z1 - 0.08, 'none')
  for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1])
    for (const z of [z0 + 0.1, z1 - 0.1])
      put(look, 'metal', x - 0.03, x + 0.03, 0, h - 0.06, z - 0.03, z + 0.03, 'none')
  put('none', 'metal', x0, x1, 0, 2.6, z0, z1, 'only')
}

function packing() {
  for (const [x0, x1] of [
    [-19.2, -12.6],
    [-9.4, -2.8],
  ]) {
    table('table', x0, x1, -8.9, -7.7, 0.9)
    table('table', x0, x1, -4.6, -3.4, 0.9)
  }
  prop('conveyor', 'metal', -20, -12.6, -12.8, -11.9, 0.85)
  prop('scales', 'metal', -9.4, -5.6, -12.8, -11.8, 1.0)
  prop('fish-crates', 'wood', -0.6, 2, -0.6, 1, 1.5)
  prop('barrels', 'metal', 0.3, 2, -17, -15.3, 1.0)
  prop('barrels', 'metal', -22, -20.5, -17, -15.5, 1.0)
  prop('fish-crates', 'wood', -22, -20.4, -1, 1, 1.9)
  prop('pallets', 'wood', -2.6, -1.2, 0, 1, 0.7)
  prop('tins', 'metal', 0.4, 2, -13.6, -11.4, 1.4)
  prop('trough', 'metal', -22, -21.45, -14.9, -11.7, 0.95)
}

function cold() {
  for (const x of [-19.4, -15, -11.2, -7.4])
    for (const z of [4.2, 11]) {
      PROPS.push({ look: 'fish-rack', surface: 'flesh', x0: x - 0.45, x1: x + 0.45, y0: 0, y1: 2.3, z0: z, z1: z + 4 })
      put('none', 'metal', x - 0.45, x + 0.45, 0, 2.6, z, z + 4, 'only')
      put('fish', 'flesh', x - 0.3, x + 0.3, 0.75, 2.0, z + 0.2, z + 3.8, 'none')
      put('rack', 'metal', x - 0.03, x + 0.03, 2.2, 2.26, z, z + 4, 'none')
      for (const zz of [z + 0.05, z + 3.95])
        for (const xx of [x - 0.4, x + 0.4])
          put('rack', 'metal', xx - 0.03, xx + 0.03, 0, 2.26, zz - 0.03, zz + 0.03, 'none')
    }
  prop('ice-blocks', 'ice', -22, -20.6, 15.8, 17.4, 1.1)
  prop('ice-boxes', 'wood', -5.4, -4, 16.1, 17.4, 1.5)
}

function boilers() {
  for (const x of [7.9, 13.4]) {
    FURNITURE.push({
      look: 'boiler',
      surface: 'metal',
      blocks: 'none',
      tube: { from: [x, 1.5, 7.4], to: [x, 1.5, 13.2], r: 1.4 },
    })
    put('boiler-base', 'brick', x - 1.4, x + 1.4, 0, 1.2, 7.5, 13.1, 'none')
    put('none', 'metal', x - 1.4, x + 1.4, 0, 2.95, 7.4, 13.2, 'only')
    PROPS.push({ look: 'boiler', surface: 'metal', x0: x - 1.4, x1: x + 1.4, y0: 0, y1: 2.9, z0: 7.4, z1: 13.2 })
  }
  FURNITURE.push({
    look: 'tank',
    surface: 'metal',
    blocks: 'solid',
    tube: { from: [17.9, 0, 12.4], to: [17.9, 3.6, 12.4], r: 1.05 },
  })
  PROPS.push({ look: 'tank', surface: 'metal', x0: 16.85, x1: 18.95, y0: 0, y1: 3.6, z0: 11.35, z1: 13.45 })
  prop('coal-bunker', 'wood', -0.6, 1.8, 8.4, 11.4, 1.2)
  prop('workbench', 'wood', 1.1, 2, 2.2, 4.4, 0.95)
  prop('coal-sacks', 'wood', -3.6, -2.4, 15.9, 17.4, 0.9)
  prop('barrow', 'metal', 1.8, 2.5, 8.9, 10.5, 0.75)
  prop('bench', 'wood', 6.6, 10.4, 16.7, 17.4, 0.45)
}

function slipway() {
  prop('boat', 'wood', 16, 18.6, -10.6, -4.4, 1.9)
  prop('winch', 'metal', 9.1, 10.9, -1.1, 0.3, 1.2)
  prop('fish-crates', 'wood', 20.8, 22.4, 3.4, 5, 1.7)
  prop('nets', 'wood', 2.4, 3.5, -9, -6.6, 0.9)
  prop('barrels', 'metal', 4.7, 6.2, 3.4, 5, 1.0)
  prop('barrels', 'metal', 20.8, 22.4, -17, -15.6, 1.0)
}

function alongTheWalls() {
  for (const [x0, x1, z0, z1, h] of [
    [-22, -21.4, -9, -7, 0.75],
    [-15.7, -14.1, -17, -16.45, 0.65],
    [-7.9, -6.3, -17, -16.45, 0.75],
    [-22, -21.45, 4.9, 6.9, 0.75],
    [-4.55, -4, 7, 9, 0.75],
    [-13.9, -12.3, 1.4, 1.95, 0.65],
    [11.4, 13.2, 16.85, 17.4, 0.75],
    [18.2, 19.9, 16.85, 17.4, 0.65],
    [9.6, 11.3, 5.4, 5.95, 0.75],
    [14, 15.4, 5.4, 5.95, 0.65],
    [-3.6, -3.05, 6, 8, 0.65],
    [21.85, 22.4, -7.2, -5.6, 0.75],
    [15.3, 16.9, -17, -16.45, 0.75],
    [2.4, 2.95, -14.9, -12.9, 0.75],
    [18.2, 20, 4.4, 5, 0.65],
  ] as const)
    prop('things', 'wood', x0, x1, z0, z1, h)
  for (const [x0, x1, z0, z1, h] of [
    [12.5, 13.06, 16.93, 17.16, 1.66],
    [9.78, 10.34, 5.48, 5.71, 1.6],
    [-3.53, -3.41, 6.77, 7.26, 1.46],
  ] as const)
    put('none', 'metal', x0, x1, 0.6, h, z0, z1, 'none')
}

function roomForStations() {
  const stand = (p: Place, s: { w: number; d: number; h: number }) => {
    const side = Math.abs(Math.sin(p.yaw)) > 0.5,
      w = (side ? s.d : s.w) / 2,
      d = (side ? s.w : s.d) / 2
    put('none', 'metal', p.at[0] - w, p.at[0] + w, 0, 2.6, p.at[2] - d, p.at[2] + d, 'only')
  }
  for (const p of PERKS) stand(p, LOCKER)
  for (const p of CRATES) stand(p, CRADLE)
}

packing()
cold()
boilers()
slipway()
alongTheWalls()
roomForStations()
