import type { Body } from '../player/index.ts'
import { Spring, clamp } from '../player/spring.ts'

interface Sway {
  readonly yaw: Spring
  readonly pitch: Spring
  readonly fall: Spring
  readonly along: Spring
  readonly aside: Spring
  step(dt: number, real: number, body: Body, heavy: number): void
  rest(): void
}

export function createSway(): Sway {
  const yaw = new Spring(3.4, 0.62),
    pitch = new Spring(3.4, 0.62),
    fall = new Spring(3.2, 0.45),
    along = new Spring(2.8, 0.45),
    aside = new Spring(3, 0.5)
  let falling = 0

  function turnWith({ turned }: Body, real: number) {
    const step = Math.max(real, 1e-4)
    yaw.step(real, clamp((turned.yaw / step) * 0.012, -0.06, 0.06))
    pitch.step(real, clamp((turned.pitch / step) * 0.012, -0.05, 0.05))
    turned.yaw = turned.pitch = 0
  }

  function fallWith({ grounded, velocity }: Body, dt: number) {
    if (!grounded) falling = Math.max(0, -velocity.y)
    else {
      if (falling > 1.5) fall.v -= Math.min(falling * 0.22 + falling * falling * 0.002, 3)
      falling = 0
    }
    fall.step(dt, grounded ? 0 : clamp(-velocity.y * 0.004, -0.022, 0.03))
  }

  return {
    yaw,
    pitch,
    fall,
    along,
    aside,
    step(dt, real, body, heavy) {
      turnWith(body, real)
      fallWith(body, dt)
      const { surge } = body
      along.v -= surge.along * 0.4 * heavy
      aside.v -= surge.side * 0.16 * heavy
      surge.along = surge.side = 0
      along.step(dt)
      aside.step(dt)
    },
    rest() {
      yaw.rest()
      pitch.rest()
      fall.rest()
      along.rest()
      aside.rest()
    },
  }
}
