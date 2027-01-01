import { bake, order, type Baked } from './bake.ts'
import BakeWorker from './bake.worker.ts?worker&inline'
import { insert } from './tape.ts'

const PATIENCE = 20

export interface Take {
  buffer: AudioBuffer
  gain: number
}

export class Bank {
  private readonly takes = new Map<string, Take[]>()
  private left = order()
  private started = false

  get done(): boolean {
    return this.left.length === 0
  }

  get(name: string): readonly Take[] | undefined {
    return this.takes.get(name)
  }

  put(b: Baked): void {
    const buffer = new AudioBuffer({
      length: b.channels[0].length,
      numberOfChannels: b.channels.length,
      sampleRate: b.rate,
    })
    b.channels.forEach((c, k) => buffer.copyToChannel(c, k))
    const list = this.takes.get(b.name)
    if (list) list.push({ buffer, gain: b.gain })
    else this.takes.set(b.name, [{ buffer, gain: b.gain }])
  }

  start(ready?: () => void, tape?: Promise<ArrayBuffer>): void {
    if (this.started) return
    this.started = true
    if (!tape) {
      this.make(null, ready)
      return
    }
    let going = false
    const go = (file: ArrayBuffer | null) => {
        if (going) return
        going = true
        clearTimeout(late)
        this.make(file, ready)
      },
      late = setTimeout(() => {
        go(null)
      }, PATIENCE * 1000)
    tape.then(go, (e: Error) => {
      console.info(`Doing without sound/guns.bin: ${e.message}`)
      go(null)
    })
  }

  private make(tape: ArrayBuffer | null, ready?: () => void) {
    let got = 0
    const here = () => {
      insert(tape)
      this.left = this.left.slice(got)
      this.slice(() => {
        insert(null)
        ready?.()
      })
    }
    try {
      const worker = new BakeWorker()
      let over = false
      worker.onmessage = (e: MessageEvent<Baked | null>) => {
        if (over) return
        if (e.data) {
          this.put(e.data)
          got++
        } else {
          over = true
          this.left = []
          worker.terminate()
          ready?.()
        }
      }
      worker.onerror = e => {
        e.preventDefault?.()
        if (over) return
        over = true
        worker.terminate()
        here()
      }
      worker.postMessage(tape)
    } catch {
      here()
    }
  }

  private slice(ready?: () => void) {
    const t = performance.now()
    let k = 0
    while (k < this.left.length && performance.now() - t < 7) {
      const [name, i] = this.left[k++]
      try {
        this.put(bake(name, i))
      } catch (e) {
        console.warn(`sound ${name} ${i} is missing`, e)
      }
    }
    this.left = this.left.slice(k)
    if (this.left.length) setTimeout(() => this.slice(ready), 14)
    else ready?.()
  }

  fill(): void {
    this.started = true
    for (const [name, i] of this.left) this.put(bake(name, i))
    this.left = []
  }
}
