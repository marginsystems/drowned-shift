import { unpack } from './unpack.ts'

interface Ask {
  id: number
  packed: Uint8Array<ArrayBuffer>
  size: number
}
declare const self: {
  onmessage: (e: MessageEvent<Ask>) => void
  postMessage(m: unknown, move?: Transferable[]): void
}

self.onmessage = ({ data: { id, packed, size } }) => {
  unpack(packed, size).then(
    got => {
      self.postMessage({ id, ...got }, [got.image])
    },
    (e: unknown) => {
      self.postMessage({ id, error: String(e) })
    },
  )
}
