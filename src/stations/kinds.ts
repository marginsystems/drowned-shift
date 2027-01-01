import type { Mat } from './build.ts'

export const KIND: Record<Exclude<Mat, 'decal'>, number> = {
  wood: 0,
  paint: 1,
  steel: 2,
  brass: 3,
  sign: 4,
  glow: 5,
  plain: 6,
  wet: 7,
  bright: 8,
  frost: 9,
  rubber: 10,
  hide: 11,
  pane: 12,
  glove: 13,
}
