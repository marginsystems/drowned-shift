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

function stored(store: () => Storage | undefined): unknown {
  try {
    return JSON.parse(store()?.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
function keep(store: () => Storage | undefined, text: string): boolean {
  try {
    store()?.setItem(KEY, text)
    return true
  } catch {
    return false
  }
}

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export function createSettings(store: () => Storage | undefined, onSave: (s: Settings) => void = () => {}): Settings {
  const raw = stored(store),
    first = !still()
  let chose = typeof (raw as Partial<Values> | null)?.cinematic === 'boolean'
  const settings: Settings = {
    ...clean(raw, { ...DEFAULTS, cinematic: first }),
    save() {
      const values = clean(settings)
      Object.assign(settings, values)
      chose ||= values.cinematic !== first
      keep(store, JSON.stringify(chose ? values : { ...values, cinematic: undefined }))
      onSave(settings)
    },
  }
  return settings
}
