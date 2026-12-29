// Both chambers are open towards +Z. In metres and radians in the gun frame.
// The shell's brass head is 36.7 mm behind its grip origin, flush when seated.
export const TWIN = {
  half: 0.0128, axis: 0.0308, breech: -0.132, shellZ: -0.1687, muzzleZ: -0.65,
  hinge: [0, 0, -0.207], swing: -0.72, lever: [0, 0.043, -0.048], turn: 0.34,
} as const

/** Fraction of an insertion at which the brass rim comes to rest against the breech. */
export const SEAT = 0.71
