import type { DoorId, Events } from '../contract.ts'
import type { PlayAt, Strip } from './mixer.ts'

type Machine = Events['door:machine']

const ONCE: Record<Machine['what'], string | null> = {
  contactor: 'gate.contactor',
  motor: null,
  chain: 'gate.chain',
  free: 'gate.free',
  slat: 'gate.slat',
  off: 'gate.off',
  stop: 'gate.rest',
}

const GRIP = 0.035

export class Gate {
  private motor: Strip | null = null
  private curtain: Strip | null = null
  private door: DoorId | null = null
  private there: PlayAt
  private stop: (s: Strip, over: number) => void

  constructor(there: PlayAt, stop: (s: Strip, over: number) => void) {
    this.there = there
    this.stop = stop
  }

  machine(e: Machine): void {
    const once = ONCE[e.what]
    if (once) this.there(once, e.at)
    if (e.what === 'motor') {
      this.quiet(0.05)
      this.door = e.door
      this.motor = this.there('gate.motor', e.at)
    }

    if (e.what === 'free' && e.door === this.door) this.curtain = this.there('gate.curtain', e.at)
    if (e.what === 'off') {
      this.there('gate.shoes', e.at, 0, 1, GRIP)
      if (e.door === this.door) this.quiet(0.09)
    }
  }

  reset(): void {
    this.quiet(0.05)
  }

  private quiet(over: number) {
    for (const [s, name] of [
      [this.motor, 'gate.motor'],
      [this.curtain, 'gate.curtain'],
    ] as const)
      if (s?.name === name) this.stop(s, over)
    this.motor = this.curtain = this.door = null
  }
}
