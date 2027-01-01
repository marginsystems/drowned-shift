// Lettering made for this game: every glyph is a few strokes of a flat brush on a 4 x 6 grid, so there is no font file.
// The same strokes paint a door sign, stamp a brass tag and print a tin.
import { noise } from './build.ts'
type P = readonly [number, number]
// x 0..4, y 0 (foot) .. 6 (top). 'c' at the start of a stroke rounds its corners.
const S = (s: string): { round: boolean; pts: P[] }[] =>
  s.split('|').map(t => ({
    round: t[0] === 'c',
    pts: t
      .replace(/^c/, '')
      .split(' ')
      .map(q => [Number(q[0]), Number(q.slice(1))] as P),
  }))
const GLYPH: Record<string, string> = {
  A: '00 26 40|12 32',
  B: '00 06|c06 36 45 34 03|c03 33 42 41 30 00',
  C: 'c45 36 16 05 01 10 30 41',
  D: '00 06|c06 26 44 42 20 00',
  E: '46 06 00 40|03 33',
  F: '46 06 00|03 33',
  G: 'c45 36 16 05 01 10 30 41 43|43 23',
  H: '00 06|40 46|03 43',
  I: '20 26|16 36|10 30',
  J: 'c46 41 30 10 01',
  K: '00 06|46 03 40',
  L: '06 00 40',
  M: '00 06 23 46 40',
  N: '00 06 40 46',
  O: 'c16 05 01 10 30 41 45 36 16',
  P: '00 06|c06 36 45 34 33 03',
  Q: 'c16 05 01 10 30 41 45 36 16|22 40',
  R: '00 06|c06 36 45 34 33 03|23 40',
  S: 'c45 36 16 05 04 13 33 42 41 30 10 01',
  T: '06 46|26 20',
  U: 'c06 01 10 30 41 46',
  V: '06 20 46',
  W: '06 10 24 30 46',
  X: '00 46|06 40',
  Y: '06 23 46|23 20',
  Z: '06 46 00 40',
  0: 'c16 05 01 10 30 41 45 36 16',
  1: '05 26 20|10 30',
  2: 'c05 16 36 45 44 00|00 40',
  3: 'c05 16 36 45 44 33 13|c33 42 41 30 10 01',
  4: '30 36 02 42',
  5: '46 06 04|c04 34 43 41 30 10 01',
  6: 'c45 36 16 05 01 10 30 41 42 33 13 02',
  7: '06 46 10',
  8: 'c13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33',
  9: 'c41 30 10|c30 41 45 36 16 05 04 13 33 44',
  '.': '20 20',
  ',': '21 10',
  '-': '13 33',
  "'": '26 25',
  '/': '00 46',
  '!': '26 22|20 20',
  '&': 'c40 05 16 25 03 01 10 20 42',
  '+': '13 33|24 22',
  ':': '24 24|21 21',
  '·': '23 23',
}
const wide: Record<string, number> = {
  I: 0.8,
  1: 0.8,
  '.': 0.45,
  ',': 0.45,
  "'": 0.45,
  ':': 0.45,
  '·': 0.6,
  M: 1.12,
  W: 1.12,
  ' ': 0.6,
}
const cache = new Map<string, { round: boolean; pts: P[] }[]>()
const glyph = (c: string) => {
  let g = cache.get(c)
  if (!g) cache.set(c, (g = GLYPH[c] ? S(GLYPH[c]) : []))
  return g
}

export interface Letters {
  size: number
  weight?: number
  gap?: number
  lean?: number
  align?: 'left' | 'center' | 'right'
  /** How much the hand wavers, 0..1. */ hand?: number
  cap?: CanvasLineCap
  fit?: number
}
export function measure(text: string, o: Letters): number {
  const w = o.size * 0.62,
    gap = o.size * (o.gap ?? 0.26)
  let x = 0
  for (const c of text.toUpperCase()) x += w * (wide[c] ?? 1) + gap
  return x - gap
}
/** Paints text with its foot on y, in the current strokeStyle. Returns the width. */
export function letters(g: CanvasRenderingContext2D, text: string, x: number, y: number, o: Letters): number {
  let full = measure(text, o),
    squeeze = 1
  if (o.fit && full > o.fit) {
    squeeze = o.fit / full
    full = o.fit
  }
  const w = o.size * 0.62,
    gap = o.size * (o.gap ?? 0.26),
    hand = (o.hand ?? 0) * o.size * 0.03
  let at = x - (o.align === 'center' ? full / 2 : o.align === 'right' ? full : 0),
    seed = text.length * 7
  const wob = () => ((Math.sin(++seed * 91.7) * 43758.5) % 1) * hand
  g.save()
  g.lineWidth = o.size * (o.weight ?? 0.15)
  g.lineCap = o.cap ?? 'round'
  g.lineJoin = 'round'
  for (const c of text.toUpperCase()) {
    const cw = w * (wide[c] ?? 1)
    for (const s of glyph(c)) {
      const pts = s.pts.map(
        ([px, py]) =>
          [
            at + ((px / 4) * cw + (py / 6) * o.size * (o.lean ?? 0)) * squeeze + wob(),
            y - (py / 6) * o.size + wob(),
          ] as const,
      )
      g.beginPath()
      g.moveTo(pts[0][0], pts[0][1])
      if (pts.length === 2 && pts[0][0] === pts[1][0] && pts[0][1] === pts[1][1]) g.lineTo(pts[0][0] + 0.01, pts[0][1])
      else if (s.round) {
        for (let i = 1; i < pts.length - 1; i++) {
          const a = pts[i],
            b = pts[i + 1]
          g.arcTo(a[0], a[1], b[0], b[1], o.size * 0.17 * squeeze)
        }
        g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1])
      } else for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1])
      g.stroke()
    }
    at += (cw + gap) * squeeze
  }
  g.restore()
  return full
}
/** Stains, chips and rust on a painted sign. */
export function weather(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  for (let i = 0; i < 70; i++) {
    const a = noise(seed + i * 1.7)
    g.fillStyle = i % 3 ? `rgba(20,16,10,${0.03 + a * 0.06})` : `rgba(120,64,28,${0.05 + a * 0.12})`
    const r = 2 + noise(seed + i * 3.1) * (i % 5 ? 7 : 26)
    g.beginPath()
    g.ellipse(noise(seed + i) * w, i % 4 ? noise(seed + i * 5) * h : i % 8 ? h : 0, r, r * (0.4 + a), a * 3, 0, 7)
    g.fill()
  }
}
