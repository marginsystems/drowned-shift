import * as THREE from 'three'
import type { Ctx } from '../../src/contract.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'

export interface Param {
  value: number
  setValueAtTime(v: number, t?: number): void
  setTargetAtTime(v: number, t: number, tau: number): void
  linearRampToValueAtTime(v: number, t?: number): void
  cancelScheduledValues(t: number): void
}

const PARAMS = [
  'gain',
  'frequency',
  'Q',
  'threshold',
  'ratio',
  'knee',
  'attack',
  'release',
  'playbackRate',
  'positionX',
  'positionY',
  'positionZ',
] as const

export interface Note extends Record<(typeof PARAMS)[number], Param> {
  kind: string
  started?: number
  stopped?: number
  loop?: boolean
  connect(to: unknown): unknown
  disconnect(): void
  start(t: number): void
  stop(t: number): void
}

const NODES = [
  'Gain',
  'DynamicsCompressor',
  'Convolver',
  'BiquadFilter',
  'Panner',
  'StereoPanner',
  'BufferSource',
  'WaveShaper',
]
const EAR = ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']

function param(): Param {
  const p: Param = {
    value: 0,
    setValueAtTime(v) {
      p.value = v
    },
    setTargetAtTime(v) {
      p.value = v
    },
    linearRampToValueAtTime(v) {
      p.value = v
    },
    cancelScheduledValues() {},
  }
  return p
}

interface Sheet {
  numberOfChannels: number
  length: number
  sampleRate: number
  duration: number
  copyToChannel(): void
  getChannelData(): Float32Array
}

const sheet = (length: number, sampleRate: number): Sheet => ({
  numberOfChannels: 1,
  length,
  sampleRate,
  duration: length / sampleRate,
  copyToChannel() {},
  getChannelData: () => new Float32Array(length),
})

const params = <K extends string>(names: readonly K[]) =>
  Object.fromEntries(names.map(name => [name, param()])) as Record<K, Param>

export class Card {
  currentTime = 0
  sampleRate = 48000
  destination = {}
  listener = params(EAR)
  made: Note[] = []

  constructor() {
    for (const kind of NODES) Object.assign(this, { ['create' + kind]: () => this.node(kind) })
  }

  createBuffer(_channels: number, length: number, sampleRate: number): Sheet {
    return sheet(length, sampleRate)
  }

  private node(kind: string): Note {
    const n: Note = {
      kind,
      ...params(PARAMS),
      connect: to => to,
      disconnect() {},
      start(t) {
        n.started = t
      },
      stop(t) {
        n.stopped = t
      },
    }
    this.made.push(n)
    return n
  }
}

const bankOf = (duration: number) =>
  ({
    get: (name: string) =>
      CUES[name] &&
      Array.from({ length: CUES[name].n }, () => ({ buffer: { ...sheet(10, 48000), duration }, gain: 1 })),
    start() {},
  }) as unknown as Bank

export const deskOn = (ctx: Ctx, card: Card, duration: number): Desk =>
  createSound(ctx, { card: card as unknown as BaseAudioContext, bank: bankOf(duration) })

export const v = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z)
