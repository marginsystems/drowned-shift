// Both chambers are open towards +Z. In metres and radians in the gun frame.
// The shell's brass head is 36.7 mm behind its grip origin, flush when seated.
export const TWIN = {
  half: 0.0128,
  axis: 0.0308,
  breech: -0.132,
  shellZ: -0.1687,
  muzzleZ: -0.65,
  hinge: [0, 0, -0.207],
  swing: -0.72,
  lever: [0, 0.043, -0.048],
  turn: 0.34,
} as const

/** Second shell relative to the first in the grasp. The crimp fans
 * outwards while the brass sits further back on the middle finger. */
export const FAN = { spread: 0.033, trail: 0.013, splay: 0.25 } as const

/** Fraction of an insertion at which the brass rim comes to rest against the breech. */
export const SEAT = 0.71
