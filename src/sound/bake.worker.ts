import { bake, order } from './bake.ts'
const port = self as unknown as { postMessage(m: unknown, move?: Transferable[]): void }
for (const [name, i] of order()) { const b = bake(name, i); port.postMessage(b, b.channels.map(c => c.buffer)) }
port.postMessage(null)
