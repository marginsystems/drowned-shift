interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

type Placed = readonly [name: string, edges: Edges]

export function overlaps(parts: readonly Placed[]): string[] {
  const hits: string[] = []
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, p] = parts[i],
        [b, q] = parts[j]
      if (
        Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 &&
        Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1
      )
        hits.push(a + ' lies on ' + b)
    }
  return hits
}
