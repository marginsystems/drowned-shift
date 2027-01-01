// What the player chose, kept between visits. A browser may refuse the store (a sandboxed frame, a private window) or hold
// something broken in it: then the defaults apply and nothing is said.
import type { Settings } from '../contract.ts'

const KEY = 'drowned-shift'
type Values = Omit<Settings, 'save'>
export const DEFAULTS: Values = {
  volume: 0.9,
  music: 0.6,
  muted: false,
  sensitivity: 1,
  fov: 78,
  shake: 1,
  gore: true,
  quality: 'auto',
  fewerFlashes: false,
  cinematic: true,
}
const RANGE: { [K in keyof Values]?: [number, number] } = {
  volume: [0, 1],
  music: [0, 1],
  sensitivity: [0.1, 5],
  fov: [60, 110],
  shake: [0, 1],
}

export function clean(raw: unknown, first = DEFAULTS): Values {
  const out = { ...first }
  if (typeof raw !== 'object' || raw === null) return out
  const from = raw as Record<string, unknown>,
    to = out as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS) as (keyof Values)[]) {
    const v = from[k],
      range = RANGE[k]
    if (range) {
      if (typeof v === 'number' && Number.isFinite(v)) to[k] = Math.min(range[1], Math.max(range[0], v))
    } else if (k === 'quality') {
      if (v === 'auto' || v === 'high' || v === 'low') to[k] = v
    } else if (typeof v === 'boolean') to[k] = v
  }
  return out
}

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** onSave runs after every save(), so that the game can take over what changed. */
export function createSettings(store: () => Storage | undefined, onSave: (s: Settings) => void = () => {}): Settings {
  let raw: unknown = null
  try {
    raw = JSON.parse(store()?.getItem(KEY) ?? 'null')
  } catch {
    /* no store, or nonsense in it */
  }
  // Whoever wants less motion starts without, and may still turn it on. Only a choice is kept, or the browser would never be asked again.
  const first = !still()
  let chose = typeof (raw as Partial<Values> | null)?.cinematic === 'boolean'
  const settings: Settings = {
    ...clean(raw, { ...DEFAULTS, cinematic: first }),
    save() {
      Object.assign(settings, clean(settings))
      const { save: _, ...values } = settings
      chose ||= values.cinematic !== first
      try {
        store()?.setItem(KEY, JSON.stringify(chose ? values : { ...values, cinematic: undefined }))
      } catch {
        /* only for this visit, then */
      }
      onSave(settings)
    },
  }
  return settings
}
