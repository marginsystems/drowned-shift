import { unpack } from './unpack.ts'
const port = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; packed: Uint8Array<ArrayBuffer>; size: number }>) => void
  postMessage(m: unknown, move?: Transferable[]): void
}
port.onmessage = ({ data: { id, packed, size } }) => {
  unpack(packed, size).then(
    got => {
      port.postMessage({ id, ...got }, [got.image])
    },
    (e: unknown) => {
      port.postMessage({ id, error: String(e) })
    },
  )
}
