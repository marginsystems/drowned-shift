/** A packed picture as the graphics card takes it, no larger than `size` on its longer side. `full`: how large it is in the file. */
export async function unpack(
  packed: Uint8Array<ArrayBuffer>,
  size: number,
): Promise<{ image: ImageBitmap; full: number }> {
  const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const
  const image = await createImageBitmap(new Blob([packed], { type: 'image/webp' }), plain),
    { width, height } = image,
    full = Math.max(width, height)
  if (full <= size) return { image, full }
  const less = (n: number) => Math.max(1, Math.round((n * size) / full))
  try {
    return {
      image: await createImageBitmap(image, {
        ...plain,
        resizeWidth: less(width),
        resizeHeight: less(height),
        resizeQuality: 'medium',
      }),
      full,
    }
  } finally {
    image.close()
  }
}
