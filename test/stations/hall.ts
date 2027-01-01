import type * as THREE from 'three'
import { MAX_BOARDS } from '../../src/contract.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import { createFake, type Fake, type FakeOptions } from './fake.ts'

interface Built {
  fake: Fake
  stations: AllStations
}

interface Hall extends Built {
  run: (seconds: number) => void
  quick: (seconds: number) => void
}

function build(o?: FakeOptions): Built {
  const fake = createFake(o),
    stations = createStations(fake.ctx)
  fake.ctx.stations = stations
  return { fake, stations }
}

let shared: Built | null = null

export function hall(o?: FakeOptions): Hall {
  const { fake, stations } = o ? build(o) : (shared ??= build())
  fake.clear()
  stations.reset()
  fake.doorCalls.length = fake.busy.length = 0
  return {
    fake,
    stations,
    run: s => {
      fake.run(stations, s)
    },
    quick: s => {
      fake.run(stations, s, 5)
    },
  }
}

export const dice = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}

export function hanging(fake: Fake, id: string): number {
  const root = fake.ctx.scene.getObjectByName(`boards:${id}`)!,
    mesh = root.children[0] as THREE.Mesh,
    p = mesh.geometry.getAttribute('position'),
    w = fake.ctx.world.windows.find(x => x.id === id)!,
    each = p.count / MAX_BOARDS
  let n = 0
  for (let k = 0; k < MAX_BOARDS; k++) {
    let near = 0
    for (let i = k * each; i < (k + 1) * each; i++)
      if (p.getY(i) > w.sill - 0.3 && p.getZ(i) > 0.1 && p.getZ(i) < 0.3) near++
    if (near === each) n++
  }
  return n
}
