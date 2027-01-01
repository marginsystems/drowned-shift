export const fewLeft = (mag: number, full: number): boolean => mag < full && mag <= Math.max(1, full * 0.25)

export const coneRadius = (spread: number, fovDegrees: number, height: number): number =>
  ((Math.tan(Math.min(Math.max(spread, 0), 1.2)) / Math.tan((fovDegrees * Math.PI) / 360)) * height) / 2

export function bearing(x: number, z: number, px: number, pz: number, yaw: number): number {
  const dx = x - px,
    dz = z - pz,
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  return Math.atan2(dx * c - dz * s, -dx * s - dz * c)
}
