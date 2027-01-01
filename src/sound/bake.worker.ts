import { bake, order } from './bake.ts'
import { insert } from './tape.ts'

const port = self as unknown as {
  onmessage: (e: MessageEvent<ArrayBuffer | null>) => void
  postMessage(m: unknown, move?: Transferable[]): void
}

port.onmessage = e => {
  insert(e.data)
  for (const [name, i] of order()) {
    const b = bake(name, i)
    port.postMessage(
      b,
      b.channels.map(c => c.buffer),
    )
  }
  port.postMessage(null)
}
