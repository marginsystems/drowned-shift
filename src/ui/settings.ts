// The settings page. A change is in force and saved the moment it is made.
import type { Ctx, Settings } from '../contract.ts'
import { el } from './dom.ts'

const percent = (v: number) => Math.round(v * 100) + '%'
type NumberKey = 'volume' | 'music' | 'sensitivity' | 'fov' | 'shake'
const RANGES: { key: NumberKey; name: string; min: number; max: number; step: number; say(v: number): string }[] = [
  { key: 'volume', name: 'Volume', min: 0, max: 1, step: 0.05, say: percent },
  { key: 'music', name: 'Music', min: 0, max: 1, step: 0.05, say: percent },
  { key: 'sensitivity', name: 'Look speed', min: 0.2, max: 3, step: 0.1, say: v => v.toFixed(1) + '×' },
  { key: 'fov', name: 'Field of view', min: 60, max: 100, step: 1, say: v => Math.round(v) + '°' },
  { key: 'shake', name: 'Shake and vibration', min: 0, max: 1, step: 0.1, say: percent },
]
const SWITCHES: { key: 'muted' | 'gore' | 'fewerFlashes' | 'cinematic'; name: string; does?: string }[] = [
  { key: 'muted', name: 'Mute all sound' },
  { key: 'gore', name: 'Blood' },
  { key: 'fewerFlashes', name: 'Fewer flashes' },
  {
    key: 'cinematic',
    name: 'Cinematic moments',
    does: 'Slow motion when you do well. A shift may start or a tide end with a camera shot.',
  },
]
const QUALITIES: { value: Settings['quality']; name: string }[] = [
  { value: 'auto', name: 'Auto' },
  { value: 'high', name: 'High' },
  { value: 'low', name: 'Low' },
]

export function createSettings(ctx: Ctx, muted: () => void) {
  const root = el('div', 'settings'),
    reads: (() => void)[] = []
  /** Keeps it, and hands volume and quality to the parts that need them. The rest is read where it is used. */
  const keep = () => ctx.settings.save()
  const line = (name: string, ...rest: Node[]) => {
    const l = el('label', 'line', el('span', 'name', name), ...rest)
    root.append(l)
    return l
  }
  const range = (r: (typeof RANGES)[number]) => {
    const input = el('input'),
      out = el('output')
    input.type = 'range'
    input.min = String(r.min)
    input.max = String(r.max)
    input.step = String(r.step)
    const show = () => {
      const v = Number(input.value)
      out.textContent = r.say(v)
      input.style.setProperty('--at', percent((v - r.min) / (r.max - r.min)))
    }
    input.addEventListener('input', () => {
      ctx.settings[r.key] = Number(input.value)
      show()
      keep()
    })
    reads.push(() => {
      input.value = String(ctx.settings[r.key])
      show()
    })
    line(r.name, input, out)
  }
  const toggle = (s: (typeof SWITCHES)[number]) => {
    const input = el('input'),
      out = el('output')
    input.type = 'checkbox'
    input.setAttribute('role', 'switch')
    const show = () => {
      out.textContent = input.checked ? 'On' : 'Off'
    }
    input.addEventListener('change', () => {
      ctx.settings[s.key] = input.checked
      show()
      keep()
      if (s.key === 'muted') muted()
    })
    reads.push(() => {
      input.checked = ctx.settings[s.key]
      show()
    })
    line(s.name, input, out, ...(s.does ? [el('small', '', s.does)] : []))
  }
  range(RANGES[0])
  range(RANGES[1])
  toggle(SWITCHES[0])
  range(RANGES[2])
  range(RANGES[3])
  range(RANGES[4])
  toggle(SWITCHES[1])
  toggle(SWITCHES[2])
  toggle(SWITCHES[3])
  const choice = el('div', 'choice')
  choice.setAttribute('role', 'radiogroup')
  choice.setAttribute('aria-label', 'Picture quality')
  for (const q of QUALITIES) {
    const input = el('input')
    input.type = 'radio'
    input.name = 'quality'
    input.value = q.value
    input.addEventListener('change', () => {
      if (input.checked) {
        ctx.settings.quality = q.value
        keep()
      }
    })
    reads.push(() => {
      input.checked = ctx.settings.quality === q.value
    })
    choice.append(el('label', '', input, el('span', '', q.name)))
  }
  root.append(el('div', 'line', el('span', 'name', 'Picture quality'), choice))
  return {
    root,
    read() {
      for (const r of reads) r()
    },
  }
}
