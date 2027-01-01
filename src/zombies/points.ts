/** The points a falling body is made of, and how far the skin is from each (metres, for a body of size 1). */
export const P = {
  pelvis: 0,
  chest: 1,
  neck: 2,
  top: 3,
  armL: 4,
  foreL: 5,
  handL: 6,
  armR: 7,
  foreR: 8,
  handR: 9,
  thighL: 10,
  calfL: 11,
  footL: 12,
  toeL: 13,
  thighR: 14,
  calfR: 15,
  footR: 16,
  toeR: 17,
} as const
export const THICK = [
  0.12, 0.13, 0.075, 0.085, 0.075, 0.05, 0.045, 0.075, 0.05, 0.045, 0.1, 0.062, 0.05, 0.035, 0.1, 0.062, 0.05, 0.035,
]
/** A point that comes down is heard from this speed on: metres a second. */
export const LOUD = 0.5
