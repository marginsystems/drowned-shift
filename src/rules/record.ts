import type { Best } from '../contract.ts'

const KEY = 'drowned-shift.best'

interface Arcade {
  score?(value: number, o: { unit: 'pts' }): unknown
}

const whole = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0)

export function readBest(): Best {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Record<keyof Best, unknown>> | null
    return { tide: whole(kept?.tide), scrip: whole(kept?.scrip), streak: whole(kept?.streak) }
  } catch {
    return { tide: 0, scrip: 0, streak: 0 }
  }
}

export function beat(best: Best, tide: number, scrip: number, streak: number): Best {
  const long = best.streak ?? 0
  if (tide <= best.tide && scrip <= best.scrip && streak <= long) return best
  const now = { tide: Math.max(best.tide, tide), scrip: Math.max(best.scrip, scrip), streak: Math.max(long, streak) }
  keep(now)
  return now
}

function keep(best: Best) {
  try {
    localStorage.setItem(KEY, JSON.stringify(best))
  } catch {
    return
  }
}

export function report(scrip: number): void {
  const value = Math.min(Math.round(scrip), 1e9)
  if (!(value >= 1)) return
  try {
    const { OWA } = globalThis as { OWA?: Arcade }
    Promise.resolve(OWA?.score?.(value, { unit: 'pts' })).catch(() => {})
  } catch {
    return
  }
}
