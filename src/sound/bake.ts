import { CUES } from './cues.ts'
import { Dsp, seeded, seedOf, type Wave } from './dsp.ts'
import { loudest } from './measure.ts'

export interface Baked {
  name: string
  i: number
  rate: number
  channels: Wave[]
  gain: number
}

export function bake(name: string, i: number): Baked {
  const cue = CUES[name],
    out = cue.make(new Dsp(cue.rate, seeded(seedOf(`${name}/${i}`))), i),
    channels = Array.isArray(out) ? out : [out]

  return {
    name,
    i,
    rate: cue.rate,
    channels,
    gain: name.startsWith('room.')
      ? 1
      : Math.pow(10, (cue.level - loudest(channels, cue.rate, cue.loop ? 1 : 0.2)) / 20),
  }
}

export function order(): [name: string, i: number][] {
  const list: [string, number, number][] = []
  Object.keys(CUES).forEach((name, at) => {
    for (let i = 0; i < CUES[name].n; i++) list.push([name, i, i * 1000 + at])
  })
  return list.sort((a, b) => a[2] - b[2]).map(([name, i]) => [name, i])
}
