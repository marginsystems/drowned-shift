// How each gun is carried, how it comes to the eye and how the arms take the kick. Metres and radians from the eye.
import { pose, type Hold } from './rig.ts'

export const HOLDS: Record<string, Hold> = {
  sidearm: { hip: pose(0.105, -0.118, -0.33, 0.01, 0.035, -0.03), run: pose(0.09, -0.15, -0.3, -0.28, 0.42, 0.14), eye: 0.33, length: 0.4, glare: 0.045, kick: { back: 0.03, up: 0.24, roll: 0.05, hz: 5, damp: 0.62, sights: 0.5 }, ride: { back: 0.012, up: 0.03, take: 0.22 } },
  pump: { hip: pose(0.1, -0.128, -0.2, 0.015, 0.045, -0.04), run: pose(0.045, -0.12, -0.22, -0.12, 0.82, 0.3), eye: 0.38, length: 0.85, glare: 0.27, sink: 0.045, kick: { back: 0.082, up: 0.17, roll: 0.075, hz: 3.8, damp: 0.55, sights: 0.6 }, ride: { back: 0, up: 0, take: 0 } },
  carbine: { hip: pose(0.098, -0.126, -0.21, 0.012, 0.04, -0.035), run: pose(0.045, -0.12, -0.22, -0.12, 0.8, 0.28), eye: 0.19, length: 0.82, glare: 0.09, sink: 0.045, kick: { back: 0.052, up: 0.12, roll: 0.035, hz: 5.4, damp: 0.7, sights: 0.55 }, ride: { back: 0.016, up: 0.014, take: 0.3 } },
  smg: { hip: pose(0.1, -0.122, -0.25, 0.01, 0.045, -0.05), run: pose(0.06, -0.125, -0.25, -0.16, 0.7, 0.26), eye: 0.2, length: 0.64, glare: 0.065, kick: { back: 0.03, up: 0.095, roll: 0.075, hz: 7.5, damp: 0.72, sights: 0.4 }, ride: { back: 0.022, up: 0.034, take: 0.13 } },
  lever: { hip: pose(0.098, -0.128, -0.21, 0.012, 0.04, -0.03), run: pose(0.045, -0.12, -0.22, -0.12, 0.82, 0.28), eye: 0.38, length: 0.94, glare: 0.24, sink: 0.045, kick: { back: 0.07, up: 0.16, roll: 0.05, hz: 4.2, damp: 0.56, sights: 0.6 }, ride: { back: 0, up: 0, take: 0 } },
  lmg: { hip: pose(0.115, -0.155, -0.2, 0.02, 0.05, -0.03), run: pose(0.06, -0.16, -0.2, -0.1, 0.66, 0.24), eye: 0.21, length: 0.92, glare: 0.1, kick: { back: 0.056, up: 0.085, roll: 0.09, hz: 6.2, damp: 0.66, sights: 0.45 }, ride: { back: 0.034, up: 0.02, take: 0.2 } },
  harpoon: { hip: pose(0.105, -0.14, -0.23, 0.015, 0.04, -0.03), run: pose(0.06, -0.14, -0.22, -0.12, 0.7, 0.24), eye: 0.24, length: 0.95, glare: 0, kick: { back: 0.1, up: 0.13, roll: 0.05, hz: 3.8, damp: 0.62, sights: 0.7 }, ride: { back: 0, up: 0, take: 0 } },
  flare: { hip: pose(0.105, -0.122, -0.33, 0.01, 0.035, -0.03), run: pose(0.09, -0.15, -0.3, -0.28, 0.42, 0.14), eye: 0.36, length: 0.45, glare: 0.2, kick: { back: 0.045, up: 0.33, roll: 0.07, hz: 3.8, damp: 0.6, sights: 0.6 }, ride: { back: 0, up: 0, take: 0 } },
}
