import * as THREE from 'three'
import type { Ctx, DoorId } from '../../contract.ts'
import type { Bits } from '../bits.ts'
import { clamp, jitter, mix, noise, type V3 } from '../build.ts'
import { DRIVE, GATE, HEARD, lifted, when, type Heard, type Moment } from '../machine.ts'
import { BOX, BRAKE, drive, LIMIT } from './parts.ts'

const { drum: DRUM, guide: GUIDE, chain: CHAIN, run: RUN } = GATE

export interface Signs {
  heard: (was: number, now: number) => void
  falls: (was: number, now: number, floor: number) => void
}

export function createSigns(ctx: Ctx, bits: Bits, id: DoorId, group: THREE.Group, now: Readonly<Moment>): Signs {
  const v = new THREE.Vector3(),
    down = new THREE.Vector3(0, -1, 0),
    out = new THREE.Vector3(),
    place = (x: number, py: number, pz: number) => group.localToWorld(v.set(x, py, pz))
  const from: Record<Heard, V3> = {
    contactor: [BOX.x, BOX.y, 0.12],
    motor: drive(2.1),
    chain: [CHAIN.x, (DRUM.y + DRIVE.y) / 2, 0.36],
    free: [0, 0.05, GUIDE.z],
    slat: [1.38, 1.7, GUIDE.z],
    off: [LIMIT.x, LIMIT.y, LIMIT.z],
    stop: drive(BRAKE.x),
  }
  const runs = when('off') - when('motor'),
    told = { door: id, what: 'contactor' as Heard, at: v, seconds: undefined as number | undefined }
  function heard(was: number, t: number) {
    for (const h of HEARD)
      if (h.t < t && h.t >= was) {
        const [x, py, pz] = from[h.what]
        place(x, py, pz)
        told.what = h.what
        told.seconds = h.what === 'motor' ? runs : undefined
        ctx.bus.emit('door:machine', told)
      }
  }
  let drips = 0,
    spray = 0

  const RILLS = Array.from({ length: 11 }, (_, i) => ((i + 0.5 + jitter(i * 3.3) * 0.35) / 11) * 2.76 - 1.38)
  function falls(was: number, t: number, floor: number) {
    const passed = (at: number) => at >= was && at < t,
      lift = lifted(t)
    if (passed(when('chain')))
      for (let i = 0; i < 4; i++) bits.burst('grit', 2, place(CHAIN.x, DRUM.y - 0.1 * i, 0.33), down, 0.3, floor, 0.02)

    if (now.strain > 0.99 && t < when('free')) {
      spray += (t - was) * 190
      while (spray >= 1) {
        spray--
        const n = t * 83 + spray * 7
        bits.burst(
          'drop',
          1,
          place(mix(-1.4, 1.4, clamp(now.lag / RUN.sticks.deep)) - 0.25 * noise(n), 0.012, GUIDE.z + 0.03),
          out.set(0.1, 0.35, 0.9).transformDirection(group.matrixWorld).multiplyScalar(0.9),
          0.5,
          floor,
          0.03,
        )
      }
    }

    if (passed(when('free')))
      for (let i = 0; i < 16; i++) {
        place((i / 15 - 0.5) * 2.7, 0.03, GUIDE.z + 0.03)
        bits.burst('drop', 3, v, out.set(0, 0.5, 0.8).transformDirection(group.matrixWorld), 0.6, floor, 0.05)
        if (i % 3 === 0) bits.burst('grit', 2, place((i / 15 - 0.5) * 2.6, 0.1, GUIDE.z + 0.03), down, 0.4, floor, 0.05)
      }
    if (passed(when('slat'))) {
      bits.burst('grit', 14, place(1.36, lift + 0.55, GUIDE.z + 0.02), down, 1.1, floor, 0.08)
      bits.burst('drop', 8, place(1.1, lift, GUIDE.z), down, 0.5, floor, 0.2)
    }
    if (passed(when('stop')))
      for (let i = 0; i < 7; i++)
        bits.burst(
          i % 2 ? 'drop' : 'grit',
          2,
          place((noise(i * 3.1) - 0.5) * 2.7, i % 2 ? lift : DRUM.y - 0.15, i % 2 ? GUIDE.z : DRUM.z),
          down,
          0.4,
          floor,
          0.05,
        )

    if (was > 0 && t > when('free') && t < when('stop') + 1.6) {
      drips += (t - was) * (6 + 260 * Math.exp(-(t - when('free')) * 1.25))
      while (drips >= 1) {
        drips--
        const n = t * 97 + drips * 13,
          x = noise(n) < 0.75 ? RILLS[Math.floor(noise(n * 1.7) * RILLS.length)] : (noise(n * 2.3) - 0.5) * 2.75
        bits.burst('rill', 1, place(x, lift, GUIDE.z), down, 0.06, floor, 0.012)
      }
    }
    if (was > 0 && t > when('free') && t < when('off') && Math.floor(was * 11) !== Math.floor(t * 11))
      bits.burst('grit', 1, place((noise(t * 61) - 0.5) * 2.7, GUIDE.y + 0.03, GUIDE.z + 0.02), down, 0.3, floor, 0.04)
  }

  return { heard, falls }
}
