export class Spring {
  x = 0
  v = 0
  public hz: number
  public damp: number
  constructor(hz: number, damp: number) {
    this.hz = hz
    this.damp = damp
  }
  step(dt: number, target = 0): number {
    const w = Math.PI * 2 * this.hz,
      z = this.damp,
      d = this.x - target,
      v = this.v
    if (z < 0.999) {
      const wd = w * Math.sqrt(1 - z * z),
        e = Math.exp(-z * w * dt),
        c = Math.cos(wd * dt),
        s = Math.sin(wd * dt)
      this.x = target + e * (d * c + ((v + z * w * d) / wd) * s)
      this.v = e * (v * c - ((z * w * v + w * w * d) / wd) * s)
    } else {
      const e = Math.exp(-w * dt),
        b = v + w * d
      this.x = target + e * (d + b * dt)
      this.v = e * (v - w * b * dt)
    }
    return this.x
  }
  rest(x = 0): void {
    this.x = x
    this.v = 0
  }
}

export const ease = (a: number, b: number, rate: number, dt: number): number => b + (a - b) * Math.exp(-rate * dt)
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (x: number): number => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
export const toward = (a: number, b: number, by: number): number => (a < b ? Math.min(b, a + by) : Math.max(b, a - by))
