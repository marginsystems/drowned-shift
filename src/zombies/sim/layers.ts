import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { BROKEN, CHARGE } from '../tuning.ts'
import { twist, WRONGS } from '../wrong.ts'
import type { SimCtx } from './context.ts'
import { dangle } from './dangle.ts'
import { Mode, type Drowned } from './drowned.ts'

const NECK = [B.spine3, B.neck, B.head],
  BEND = [0.16, 0.4, 0.44]

const SPRUNG = [
  B.spine1,
  B.spine2,
  B.spine3,
  B.neck,
  B.head,
  B.armL,
  B.armR,
  B.foreL,
  B.foreR,
  B.thighL,
  B.thighR,
  B.calfL,
  B.calfR,
]

function spring(z: Drowned, dt: number) {
  const L = z.layer,
    sp = z.spring,
    fl = z.fling
  for (const b of SPRUNG)
    for (let k = b * 3; k < b * 3 + 3; k++) {
      fl[k] += (-150 * sp[k] - 13 * fl[k]) * dt
      sp[k] += fl[k] * dt
      L[k] = sp[k]
    }
  z.dipping += (-130 * z.dip - 15 * z.dipping) * dt
  z.dip = Math.max(0, z.dip + z.dipping * dt)
}

function shownNow(z: Drowned) {
  if (!z.alive || z.lost >= 2 || z.fall.on || z.perched) return 0
  const m = z.mode,
    { shows } = BROKEN[z.gait]
  if (m <= Mode.Approach || m === Mode.Chase || m === Mode.Stare) return shows
  return m === Mode.Pull || m === Mode.Attack || m === Mode.Stagger ? shows * 0.3 : 0
}

function tiltHead(z: Drowned, dt: number) {
  const L = z.layer
  L[B.head * 3 + 2] += z.tilt * 0.55 * (1 - z.shows)
  L[B.neck * 3 + 2] += z.tilt * 0.3 * (1 - z.shows)
  if (z.hark === 0) z.cock = Math.max(0, z.cock - dt * 4)
  if (z.cock <= 0) return
  const k = smooth(z.cock) * (z.mirror ? 1 : -1)
  L[B.head * 3 + 2] += 0.62 * k
  L[B.neck * 3 + 2] += 0.45 * k
  L[B.spine3 * 3 + 2] += 0.12 * k
}

function limp(z: Drowned, soles: number, dt: number) {
  if (z.shows <= 0.1 || z.clip.travel <= 0.05 || soles !== (z.mirror ? 2 : 1)) return
  const much = BROKEN[z.gait].limp
  z.dipping += much * 190 * dt
  z.fling[B.spine2 * 3 + 2] += (z.mirror ? 1 : -1) * much * 320 * dt
}

function turnNeck(z: Drowned) {
  for (let i = 0; i < 3; i++) {
    const v = NECK[i] * 3
    z.layer[v] += z.raise * BEND[i]
    z.layer[v + 1] += z.across * BEND[i]
  }
}

function turnWithBody(z: Drowned) {
  const L = z.layer,
    s = Math.sin(-z.pitch),
    c = Math.cos(-z.pitch)
  for (let k = 0; k < L.length; k += 3) {
    const y = L[k + 1],
      w = L[k + 2]
    L[k + 1] = y * c - w * s
    L[k + 2] = y * s + w * c
  }
}

function brace(z: Drowned, dt: number) {
  if (!z.charging && z.brace <= 0) return
  const L = z.layer,
    want = z.charging && z.mode === Mode.Stare ? smooth(z.since / (CHARGE.wind * 0.68)) : 0
  z.brace = Math.max(want, z.brace - dt * 5)
  L[B.spine1 * 3] += z.brace * 0.21
  L[B.spine2 * 3 + 1] += z.brace * 0.37
  L[B.spine3 * 3] += z.brace * 0.17
  L[B.neck * 3] -= z.brace * 0.27
  L[B.clavL * 3 + 2] += z.brace * 0.24
  L[B.clavR * 3 + 2] -= z.brace * 0.24
}

export function createLayers(ctx: SimCtx): (z: Drowned, soles: number, hung: boolean, dt: number) => void {
  function twitch(z: Drowned) {
    if (!z.alive || ctx.now <= z.twitchAt) return
    z.twitchAt = ctx.now + 1.2 + ctx.random() * 5
    const k = ctx.random(),
      a = (ctx.random() - 0.5) * 9
    z.fling[(k < 0.5 ? B.head : k < 0.75 ? B.spine3 : B.armL) * 3 + (k < 0.3 ? 2 : 1)] += a
  }

  function breakPosture(z: Drowned, soles: number, dt: number) {
    const tall = Math.max(0.15, Math.min(1, (z.shown.p[1] - 0.52) / 0.2))
    z.shows += Math.max(-4 * dt, Math.min(2.2 * dt, shownNow(z) * tall - z.shows))
    tiltHead(z, dt)
    if (z.shows > 0.01) twist(WRONGS[z.wrong], z.mirror, z.shows, z.layer)
    if (z.gait === 'crawl' && z.rate === 0 && z.mode === Mode.Chase)
      z.fling[B.spine2 * 3] += Math.sin(ctx.now * 2.6 + z.seed * 40) * 15 * dt
    limp(z, soles, dt)
  }

  return function layers(z, soles, hung, dt) {
    z.layer.fill(0)
    dangle(z, dt)
    spring(z, dt)
    twitch(z)
    breakPosture(z, soles, dt)
    turnNeck(z)
    if (hung) turnWithBody(z)
    z.limbs.step(z.layer, dt)
    brace(z, dt)
  }
}
