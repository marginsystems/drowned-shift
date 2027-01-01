// What the drowned learn on a late tide, by ear, in the slack water before it: they breathe in together, far out, and then
// one hears the thing itself, with sounds that belong to it anyway.
import type { Habit } from '../contract.ts'
import type { Air } from './air.ts'
import type { Mixer, Place, Strip } from './mixer.ts'

/** Seconds from the breath to the thing. */
export const BREATH = 2.5
interface Hint {
  name: string
  at: Place
  more: number
  rate: number
  cut: number | undefined
  when: number
}

export class Lessons {
  private readonly next: Hint[] = []
  private breath: Strip | null = null
  private readonly mix: Mixer
  private readonly air: Air
  constructor(mix: Mixer, air: Air) {
    this.mix = mix
    this.air = air
  }
  /** Nothing more of it, and no breath that is being heard. */
  reset() {
    this.next.length = 0
    if (this.breath?.name === 'learned') this.mix.stop(this.breath, 0.2)
    this.breath = null
  }
  /** All of it waits here, and none of it as a delay of play(): that one is stretched when a slow motion is on, and the last kill often brings one.
   *  wait: seconds until the breath. look: where the player looks, for what comes from both sides. */
  tell(habit: Habit, wait: number, look: Place) {
    const { mix, air } = this,
      from = mix.now + wait + BREATH,
      l = Math.hypot(look.x, look.z) || 1,
      sx = -look.z / l,
      sz = look.x / l
    const side = (d: number): Place => ({ x: mix.at.x + sx * d, y: 1.4, z: mix.at.z + sz * d }),
      hint = (name: string, after: number, at: Place, more: number, cut?: number, rate = 1) => {
        this.next.push({ name, at, more, rate, cut, when: from + after })
      }
    this.reset()
    hint('learned', -BREATH, air.out(40), 0)
    if (habit === 'planks') {
      const at = air.out(15)
      hint('board.break', 0, at, -2, 1500, 0.8)
      hint('board.break', 0.09, at, -2, 1500, 0.94)
    } else if (habit === 'sides') {
      hint('crane.knock', 0, side(11), 3, 1100)
      hint('crane.knock', 0.62, side(-11), 3, 1100, 0.93)
    } else if (habit === 'low') {
      const at = air.out(9),
        k = { x: (mix.at.x - at.x) * 0.13, z: (mix.at.z - at.z) * 0.13 }
      for (let i = 0; i < 4; i++)
        hint('step.crawl', i * 0.47, { x: at.x + k.x * i, y: 0.1, z: at.z + k.z * i }, 9, 2600)
    } else {
      hint('buoy', 0, air.out(45), 7, 1800, 1.18)
      hint('buoy', 0.5, air.out(45), 7, 1800, 1.18)
      hint('swash', 0.85, air.out(12), 7, 3500, 1.1)
    }
  }
  frame() {
    while (this.next.length && this.next[0].when <= this.mix.now) {
      const h = this.next.shift()!,
        s = this.mix.play(h.name, h.at, h.more, h.rate, 0, h.cut)
      if (h.name === 'learned') this.breath = s
    }
  }
}
