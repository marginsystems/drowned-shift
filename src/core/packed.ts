/** Files that the build has packed with gzip begin with its two bytes. Everything else comes out as it went in. */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(data, 0, Math.min(2, data.byteLength))
  if (head[0] !== 0x1f || head[1] !== 0x8b) return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
