import { smooth } from '../player/spring.ts'
import { SPENT_TIP } from './hulls.ts'
import { TWIN } from './gullscare.ts'
import type { Frame, Own } from './moves.ts'

export const EJECT = 0.65
const { axis, half, shellZ, breech, hinge } = TWIN
// From the brass face to the unfolded mouth, plus 4 mm clear.
const clear = breech - shellZ + SPENT_TIP + 0.004

/** Extract with the opening barrels, then snap each spent case free.
 * Sample from the reload clock so a skipped frame never changes the throw. */
export function eject(f: Frame, name: string, sign: number, t: number, angle: number, own?: Own) {
  const port = sign < 0
  const lift = 0.009 * smooth((t - 0.58) / (EJECT - 0.58))
  // Both rims lift together. One ejector trips a beat later. The spring
  // accelerates the case for the first 6 ms, then the bore guides it out.
  const delay = port ? 0 : 0.015 + (own?.pace ?? 0) * 0.003
  const age = Math.max(0, (t - EJECT) * 0.58 - delay)
  const speed = port ? 3.03 + (own?.x ?? 0) * 0.13 : 2.72 + (own?.y ?? 0) * 0.1
  const travel = lift + speed * (age < 0.006 ? (age * age) / 0.012 : age - 0.003)
  const d = shellZ - hinge[2] + travel,
    s = Math.sin(angle),
    c = Math.cos(angle)

  // Only the unsupported hull can pitch and fall. The leading one rolls
  // low across the sight line while the trailing one kicks up over it.
  const free = Math.max(0, travel - clear) / speed
  const drift = (port ? -0.42 : 0.31) + (own?.roll ?? 0) * 0.055
  const rise = (port ? 0.52 : 1.27) + (own?.tip ?? 0) * 0.1
  const pitch = port ? -16 + (own?.y ?? 0) * 2 : 11 + (own?.x ?? 0) * 2
  const part = f.model?.parts.get(name),
    p = part?.home,
    r = part?.turn
  f.part(
    name,
    sign * half + drift * free - (p?.x ?? -0.03),
    c * axis - s * d + free * (rise - 4.905 * free) - (p?.y ?? -0.12),
    hinge[2] + s * axis + c * d - (p?.z ?? -0.08),
    angle + pitch * free - (r?.x ?? 0),
    (port ? -7 : 4) * free - (r?.y ?? 0),
    Math.PI / 2 + (port ? 12 : -19) * free - (r?.z ?? 0),
  )
}
