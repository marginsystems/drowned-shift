// Turns one line of the table into samples. The same name and number always give the same sound.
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
  // A room keeps the energy its recipe gave it: it is a filter, not something to hear.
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
/** What is to be made, first things first: one of each before the second of any. */
export function order(): [name: string, i: number][] {
  const list: [string, number, number][] = []
  Object.keys(CUES).forEach((name, at) => {
    for (let i = 0; i < CUES[name].n; i++) list.push([name, i, i * 1000 + at])
  })
  return list.sort((a, b) => a[2] - b[2]).map(([name, i]) => [name, i])
}
