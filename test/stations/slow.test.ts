// At a third of the speed three pictures are drawn for every step. Whatever moves has to move in all of them, and not once a step.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, expect, it } from 'vitest'
import { STEP, type PerkId, type WeaponId } from '../../src/contract.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import { createFake, type Fake } from './fake.ts'

let fake: Fake, stations: AllStations
beforeAll(async () => {
  const file = readFileSync('public/stations/sculpt.bin')
  fake = createFake({
    binary: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  })
  stations = createStations(fake.ctx) as AllStations
  fake.ctx.stations = stations
  await stations.init()
  stations.reset()
}, 60000)

/** Points of everything that is seen, by name: three for a rigid thing, and some of the points of a mesh that is written anew. */
function probe(): Map<string, number[]> {
  const out = new Map<string, number[]>(),
    v = new THREE.Vector3(),
    seen = (o: THREE.Object3D) => {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
      return true
    }
  const names = new Map<string, number>(),
    put = (name: string, list: number[]) => {
      const n = (names.get(name) ?? 0) + 1
      names.set(name, n)
      out.set(`${name}#${n}`, list)
    }
  for (const { o } of stations.look.solid.placed)
    put(
      o.name || o.parent?.name || '?',
      seen(o)
        ? [
            [0, 0, 0],
            [0.3, 0, 0],
            [0, 0.3, 0.3],
          ].flatMap(([x, y, z]) => v.set(x, y, z).applyMatrix4(o.matrixWorld).toArray())
        : [],
    )
  fake.ctx.scene.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as unknown as THREE.BatchedMesh).isBatchedMesh || (m as THREE.InstancedMesh).isInstancedMesh)
      return
    if (o.parent?.name.startsWith('boards:')) {
      const p = m.geometry.getAttribute('position'),
        each = p.count / 6
      for (let k = 0; k < 6; k++) {
        const l: number[] = []
        for (let i = k * each; i < (k + 1) * each; i += Math.floor(each / 12)) l.push(p.getX(i), p.getY(i), p.getZ(i))
        put(`${o.parent.name} plank ${k}`, l)
      }
      return
    }
    put(
      o.name || o.parent?.name || o.type,
      seen(o)
        ? [
            [0, 0, 0],
            [0.3, 0, 0],
            [0, 0.3, 0.3],
          ].flatMap(([x, y, z]) => v.set(x, y, z).applyMatrix4(m.matrixWorld).toArray())
        : [],
    )
  })
  return out
}
const far = (a: number[], b: number[]) => {
  let m = 0
  if (a.length !== b.length) return 0
  for (let i = 0; i < a.length; i += 3)
    m = Math.max(m, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]))
  return m
}
/**
 * Plays it with a picture at both ends of every step, and says what moved mostly between two steps, where nothing is drawn.
 * What comes or goes does so all at once, and there is nothing between. But it blinks when it is there for less than two steps, or back in the same place within two.
 */
function stutter(seconds: number, each: (n: number) => void = () => {}): string[] {
  const jumps = new Map<string, { jump: number; move: number; n: number }>(),
    turned = new Map<string, { picture: number; at: number[] }>(),
    blinks = new Set<string>()
  let was = probe()
  const turn = (from: Map<string, number[]>, to: Map<string, number[]>, picture: number) => {
    for (const [k, p] of to) {
      const before = from.get(k) ?? [],
        last = turned.get(k)
      if (!p.length === !before.length) continue
      if (last && picture - last.picture <= 4 && (!p.length || far(last.at, p) < 0.05)) blinks.add(`${k} blinks`)
      turned.set(k, { picture, at: before })
    }
  }
  for (let n = 0; n < seconds / STEP; n++) {
    fake.ctx.now += STEP
    each(n)
    stations.step(STEP)
    stations.frame(STEP, 0)
    const a = probe()
    stations.frame(STEP, 1)
    const b = probe()
    turn(was, a, 2 * n)
    turn(a, b, 2 * n + 1)
    for (const [k, p] of a) {
      const j = far(was.get(k) ?? [], p),
        m = far(p, b.get(k)!),
        s = jumps.get(k) ?? { jump: 0, move: 0, n: 0 }
      if (j > 2e-4) {
        s.jump += j
        s.n++
      }
      s.move += m
      jumps.set(k, s)
    }
    was = b
  }
  if ([...jumps.values()].filter(s => s.move > 0.01).length < 4) return ['hardly anything moves: this checks nothing']
  return [
    ...blinks,
    ...[...jumps]
      .filter(([, s]) => s.n > 3 && s.jump > 0.05 * (s.jump + s.move))
      .map(
        ([k, s]) => `${k}: ${s.n} leaps, ${(s.jump * 1000).toFixed(0)} mm of ${((s.jump + s.move) * 1000).toFixed(0)}`,
      ),
  ]
}
function stand(x: number, z: number, atX: number, atZ: number) {
  const { camera, player } = fake.ctx
  player.position.set(x, 0, z)
  camera.position.set(x, 1.65, z)
  camera.lookAt(atX, 1.4, atZ)
  camera.updateMatrixWorld()
}
const fresh = () => {
  fake.clear()
  stations.reset()
  fake.run(stations, 0.1)
}
const all: [string, () => string[]][] = [
  [
    'a window that is torn open',
    () => {
      fresh()
      const w = fake.ctx.world.windows.find(w => w.id === 'w2')!
      fake.list.push({
        id: 1,
        position: w.outside.clone(),
        yaw: 0,
        gait: 'walk',
        state: 'window',
        health: 100,
      } as never)
      return stutter(10.5, n => {
        if (n && n % 90 === 0) fake.tear('w2')
      })
    },
  ],
  [
    'a window that is boarded up',
    () => {
      fresh()
      fake.rules.boards.set('w2', 2)
      stations.reset()
      const w = fake.ctx.world.windows.find(w => w.id === 'w2')!
      stand(w.inside.x, w.inside.z, w.position.x, w.position.z)
      let p = 0
      return stutter(3, () => {
        p += STEP / 0.75
        if (p >= 1) {
          p = 0
          fake.fix('w2')
        }
        fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 0.75 }
        fake.rules.progress = p
      })
    },
  ],
  [
    'the doors',
    () => {
      fresh()
      return stutter(4, n => {
        if (n === 5) for (const d of ['shutter', 'freezer', 'net']) fake.open(d)
      })
    },
  ],
  ...(['pump', undefined] as (WeaponId | undefined)[]).map((weapon): [string, () => string[]] => [
    `the crane with ${weapon ?? 'something drowned'}`,
    () => {
      fresh()
      const at = (s: number) => Math.round(s / STEP)
      return stutter(16, n => {
        if (n === 2) fake.crate('lift', { seconds: 2.4 })
        if (n === at(2.4)) fake.crate('roll', { weapon, seconds: 3.2 })
        if (n === at(5.6)) fake.crate(weapon ? 'offer' : 'sunk', { weapon, seconds: weapon ? 4 : 1.6 })
        if (n === at(9.6) && weapon) fake.crate('taken', { weapon })
        if (n === at(7.2) && !weapon) fake.crate('move', { seconds: 4, at: fake.ctx.world.crates[1].position })
      })
    },
  ]),
  ...(['ironbelly', 'quickhands', 'sealegs', 'secondwind'] as PerkId[]).map((perk): [string, () => string[]] => [
    `a tin of ${perk}`,
    () => {
      fresh()
      const s = fake.ctx.world.perks.find(p => p.perk === perk)!
      stand(s.position.x - 1.2, s.position.z, s.position.x, s.position.z)
      return stutter(5, n => {
        if (n < 60) {
          fake.rules.prompt = { id: s.id, kind: 'perk', label: '', cost: 9, can: true, hold: 1 }
          fake.rules.progress = n / 60
        } else if (n === 60) {
          fake.rules.prompt = null
          fake.rules.progress = 0
          fake.perk(perk)
        }
      })
    },
  ]),
  [
    'a tool board',
    () => {
      fresh()
      const s = fake.ctx.world.wallWeapons.find(w => w.weapon === 'smg')!
      stand(s.position.x, s.position.z - 1.3, s.position.x, s.position.z)
      return stutter(1.5, n => {
        if (n === 3) fake.sign('smg')
      })
    },
  ],
  [
    'what the dead carried',
    () => {
      fresh()
      return stutter(12, n => {
        if (n === 1) {
          fake.drop(1, 'boards', new THREE.Vector3(1, 0, 0), 11)
          fake.drop(2, 'deadcalm', new THREE.Vector3(-1, 0, 0), 30)
        }
        if (n === 120) fake.take(2)
      })
    },
  ],
]
for (const [name, play] of all)
  it(`moves in every picture: ${name}`, () => {
    expect(play()).toEqual([])
  }, 60000)
