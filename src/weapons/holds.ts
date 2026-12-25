// How each gun is carried, how it comes to the eye and how the arms take the kick. Metres and radians from the eye.
import { pose, type Hold } from './rig.ts'

export const HOLDS: Record<string, Hold> = {
  sidearm: { hip: pose(0.105, -0.118, -0.33, 0.01, 0.035, -0.03), run: pose(0.09, -0.15, -0.3, -0.28, 0.42, 0.14), eye: 0.33, length: 0.4, glare: 0.045, kick: { back: 0.022, up: 0.095, roll: 0.035, hz: 6.5, damp: 0.5 } },
  pump: { hip: pose(0.1, -0.128, -0.2, 0.015, 0.045, -0.04), run: pose(0.045, -0.12, -0.22, -0.12, 0.82, 0.3), eye: 0.38, length: 0.85, glare: 0.27, sink: 0.045, kick: { back: 0.062, up: 0.12, roll: 0.06, hz: 4.2, damp: 0.5 } },
  carbine: { hip: pose(0.098, -0.126, -0.21, 0.012, 0.04, -0.035), run: pose(0.045, -0.12, -0.22, -0.12, 0.8, 0.28), eye: 0.19, length: 0.82, glare: 0.09, sink: 0.045, kick: { back: 0.034, up: 0.06, roll: 0.03, hz: 7.5, damp: 0.62 } },
  smg: { hip: pose(0.1, -0.122, -0.25, 0.01, 0.045, -0.05), run: pose(0.06, -0.125, -0.25, -0.16, 0.7, 0.26), eye: 0.2, length: 0.64, glare: 0.065, kick: { back: 0.024, up: 0.05, roll: 0.05, hz: 11, damp: 0.6 } },
  lever: { hip: pose(0.098, -0.128, -0.21, 0.012, 0.04, -0.03), run: pose(0.045, -0.12, -0.22, -0.12, 0.82, 0.28), eye: 0.38, length: 0.94, glare: 0.24, sink: 0.045, kick: { back: 0.05, up: 0.1, roll: 0.04, hz: 4.6, damp: 0.52 } },
  lmg: { hip: pose(0.115, -0.155, -0.2, 0.02, 0.05, -0.03), run: pose(0.06, -0.16, -0.2, -0.1, 0.66, 0.24), eye: 0.21, length: 0.92, glare: 0.1, kick: { back: 0.042, up: 0.055, roll: 0.055, hz: 9, damp: 0.55 } },
  harpoon: { hip: pose(0.105, -0.14, -0.23, 0.015, 0.04, -0.03), run: pose(0.06, -0.14, -0.22, -0.12, 0.7, 0.24), eye: 0.24, length: 0.95, glare: 0, kick: { back: 0.075, up: 0.1, roll: 0.05, hz: 4.4, damp: 0.6 } },
  flare: { hip: pose(0.105, -0.122, -0.33, 0.01, 0.035, -0.03), run: pose(0.09, -0.15, -0.3, -0.28, 0.42, 0.14), eye: 0.36, length: 0.45, glare: 0.2, kick: { back: 0.034, up: 0.2, roll: 0.05, hz: 4.6, damp: 0.5 } },
}
