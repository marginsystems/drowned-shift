// Downloads that survive a bad connection: when nothing arrives for a while the request is dropped and asked for again.
const STALL = 20000,
  TRIES = 4,
  REST = 700 // ms without a byte; tries; ms, doubled each time
const rest = (ms: number) => new Promise(r => setTimeout(r, ms))

export interface GetOptions {
  onBytes?(n: number): void
  stall?: number
  pause?: number
}
/** onBytes gets new bytes only: what comes a second time is not counted twice. */
export async function get(
  url: string,
  { onBytes = () => {}, stall = STALL, pause = REST }: GetOptions = {},
): Promise<ArrayBuffer> {
  let counted = 0
  for (let turn = 1; ; turn++) {
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined,
      final = false
    const watch = () => {
      clearTimeout(timer)
      timer = setTimeout(() => stop.abort(new Error('nothing came in')), stall)
    }
    try {
      watch()
      const r = await fetch(url, { signal: stop.signal })
      if (!r.ok) {
        final = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429
        throw new Error(String(r.status))
      }
      if (!r.body) return await r.arrayBuffer()
      const parts: Uint8Array[] = [],
        reader = r.body.getReader()
      let size = 0
      for (;;) {
        watch()
        const { done, value } = await reader.read()
        if (done) break
        parts.push(value)
        size += value.length
        if (size > counted) {
          onBytes(size - counted)
          counted = size
        }
      }
      const all = new Uint8Array(size)
      let o = 0
      for (const p of parts) {
        all.set(p, o)
        o += p.length
      }
      return all.buffer
    } catch (e) {
      if (final || turn >= TRIES) throw new Error(`Could not load ${url}: ${(e as Error).message}`)
      console.info(`Asking again for ${url}: ${(e as Error).message}`)
      await rest(pause * 2 ** (turn - 1))
    } finally {
      clearTimeout(timer)
    }
  }
}
