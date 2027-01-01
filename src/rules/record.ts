// The best runs on this computer, and the score for the arcade. Neither may ever get in the way of the game.
import type { Best } from '../contract.ts'

const KEY = 'drowned-shift.best'
interface Arcade {
  score?(value: number, o: { unit: 'pts' }): unknown
}

const whole = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0)

/** In a sandboxed frame even naming localStorage may throw. Then the best of this session is all there is. */
export function readBest(): Best {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Best> | null
    return { tide: whole(kept?.tide), scrip: whole(kept?.scrip), streak: whole(kept?.streak) }
  } catch {
    return { tide: 0, scrip: 0, streak: 0 }
  }
}
/** Each its own maximum. The same object when nothing was beaten. */
export function beat(best: Best, tide: number, scrip: number, streak: number): Best {
  const long = best.streak ?? 0
  if (tide <= best.tide && scrip <= best.scrip && streak <= long) return best
  const now = { tide: Math.max(best.tide, tide), scrip: Math.max(best.scrip, scrip), streak: Math.max(long, streak) }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    /* full or forbidden: kept for this session */
  }
  return now
}
/** Open Web Arcade puts window.OWA into the frame of a game. Anywhere else there is none, and nothing happens. */
export function report(scrip: number) {
  const value = Math.min(Math.round(scrip), 1e9)
  if (!(value >= 1)) return
  try {
    const { OWA } = globalThis as { OWA?: Arcade }
    Promise.resolve(OWA?.score?.(value, { unit: 'pts' })).catch(() => {})
  } catch {
    /* the arcade has its own troubles */
  }
}
