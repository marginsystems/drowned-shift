type Row = (k: number) => number

function lean(before: number, after: number): number {
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
}

export function curve(at: Row, step: Row, from: number, to: number, u: number, h: number): number {
  const u2 = u * u,
    u3 = u2 * u,
    here = step(from)
  return (
    at(from) * (2 * u3 - 3 * u2 + 1) +
    at(to) * (3 * u2 - 2 * u3) +
    h * (lean(step(from - 1), here) * (u3 - 2 * u2 + u) + lean(here, step(from + 1)) * (u3 - u2))
  )
}
