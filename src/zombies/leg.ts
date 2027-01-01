// What a hip, a knee and an ankle let a leg do. The points of a body that falls only know how long its bones are: left alone a thigh ends up beside the head, a
// knee bends to the side, and the toes point backwards.
import { P } from './points.ts'

/** About what nineteen of twenty of all that walk, climb, crawl and strike do. behind, front: how far a thigh swings back and up to the front from where it hangs, in radians. across,
 *  out: how far to the side, as a sine. least, most: how far the thigh is turned about itself, out is more: for a knee that bends elsewhere wrings it. toes: how far
 *  they point beside where the knee does. A fall may begin with more, and close is how fast that goes, in radians a second. share, step: how much of what is over is taken back
 *  each time, and at most, in radians. knee, hip: how much of it these do, and not the foot. calm: how much of it is no speed. */
export const LEGS = {
  behind: -0.45,
  front: 1.9,
  across: -0.42,
  out: 0.8,
  least: -0.75,
  most: 1.1,
  toes: 0.65,
  close: 6,
  share: 0.3,
  step: 0.02,
  knee: 0.35,
  hip: 0.3,
  calm: 0.5,
}
const HIPS = [P.thighL, P.thighR],
  HALF = (LEGS.behind + LEGS.front) / 2,
  HALFWAY = (LEGS.least + LEGS.most) / 2
/** What is over a limit now, less what the fall began with. */
function past(strain: Float32Array, i: number, over: number, first: boolean, close: number) {
  if (first) strain[i] = Math.min(over, Math.max(0, strain[i] - close))
  over -= strain[i]
  return over > 0 ? Math.min(LEGS.step, over * LEGS.share) : 0
}

/** Both legs. f0: the axes of the hips, to the left, up and forward. rest: for each leg where the thigh points and the axis of its knee, in these axes, as it stands. axis: of the skin of
 *  each leg, see Knees. stands: 1 for the left foot, 2 for the right one that is held where it is, and 4 and 8 if only its toes are. first: once a step the limits close, by so much, or give way, for one that lies. */
export function legs(
  x: Float32Array,
  o: Float32Array,
  f0: Float32Array,
  rest: Float32Array,
  axis: Float32Array,
  strain: Float32Array,
  stands: number,
  first: boolean,
  close: number,
  detached = 0,
) {
  const calm = LEGS.calm,
    Xx = f0[0],
    Xy = f0[1],
    Xz = f0[2],
    Yx = f0[3],
    Yy = f0[4],
    Yz = f0[5],
    Zx = f0[6],
    Zy = f0[7],
    Zz = f0[8]
  for (let i = 0; i < 2; i++) {
    const a = HIPS[i] * 3,
      k = a + 3,
      e = a + 6,
      t = a + 9,
      side = i ? -1 : 1,
      s = i * 4,
      r = i * 6
    // Keep shaping the whole leg for the intact skin. At a cut the joint
    // beyond it takes all of the correction and the nearer joint none.
    const looseKnee = detached & (1 << (HIPS[i] + 1)),
      looseAnkle = detached & (1 << (HIPS[i] + 2))
    if (detached & (1 << (HIPS[i] + 3))) stands &= ~(5 << i)
    let ux = x[k] - x[a],
      uy = x[k + 1] - x[a + 1],
      uz = x[k + 2] - x[a + 2]
    const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1
    ux /= l
    uy /= l
    uz /= l
    // The thigh, up to the front or back, and to the side.
    const up = -(ux * Yx + uy * Yy + uz * Yz),
      fore = ux * Zx + uy * Zy + uz * Zz,
      out = (ux * Xx + uy * Xy + uz * Xz) * side
    let dx = 0,
      dy = 0,
      dz = 0,
      far = Math.atan2(fore, up)
    if (far > HALF + Math.PI) far -= 2 * Math.PI
    else if (far < HALF - Math.PI) far += 2 * Math.PI
    let by = past(
      strain,
      s,
      Math.sqrt(fore * fore + up * up) > 0.35 ? Math.max(0, far - LEGS.front, LEGS.behind - far) : 0,
      first,
      close,
    )
    if (by > 0) {
      if (far > HALF) by = -by
      by *= l
      dx = (Zx * up + Yx * fore) * by
      dy = (Zy * up + Yy * fore) * by
      dz = (Zz * up + Yz * fore) * by
    }
    by = past(strain, s + 1, Math.max(0, out - LEGS.out, LEGS.across - out), first, close)
    if (by > 0) {
      by *= l * side * (out > 0 ? -1 : 1)
      dx += Xx * by
      dy += Xy * by
      dz += Xz * by
    }
    if (dx !== 0 || dy !== 0 || dz !== 0) {
      for (let p = k; p <= t; p += 3) {
        x[p] += dx
        x[p + 1] += dy
        x[p + 2] += dz
        o[p] += dx * calm
        o[p + 1] += dy * calm
        o[p + 2] += dz * calm
      }
      if (!looseKnee) {
        dx *= LEGS.hip
        dy *= LEGS.hip
        dz *= LEGS.hip
        x[a] -= dx
        x[a + 1] -= dy
        x[a + 2] -= dz
        x[0] -= dx
        x[1] -= dy
        x[2] -= dz
        o[a] -= dx * calm
        o[a + 1] -= dy * calm
        o[a + 2] -= dz * calm
        o[0] -= dx * calm
        o[1] -= dy * calm
        o[2] -= dz * calm
      }
      ux = (x[k] - x[a]) / l
      uy = (x[k + 1] - x[a + 1]) / l
      uz = (x[k + 2] - x[a + 2]) / l
    }
    // About what the knee bends, from where that axis would be, had the thigh only swung.
    let gx = x[e] - x[k],
      gy = x[e + 1] - x[k + 1],
      gz = x[e + 2] - x[k + 2]
    const m = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1,
      nx = uy * gz - uz * gy,
      ny = uz * gx - ux * gz,
      nz = ux * gy - uy * gx,
      bent = Math.sqrt(nx * nx + ny * ny + nz * nz) / m
    if (bent > 0.12) {
      const hx = Xx * rest[r] + Yx * rest[r + 1] + Zx * rest[r + 2],
        hy = Xy * rest[r] + Yy * rest[r + 1] + Zy * rest[r + 2],
        hz = Xz * rest[r] + Yz * rest[r + 1] + Zz * rest[r + 2],
        jx = Xx * rest[r + 3] + Yx * rest[r + 4] + Zx * rest[r + 5],
        jy = Xy * rest[r + 3] + Yy * rest[r + 4] + Zy * rest[r + 5],
        jz = Xz * rest[r + 3] + Yz * rest[r + 4] + Zz * rest[r + 5]
      const w = (jx * ux + jy * uy + jz * uz) / Math.max(0.05, 1 + hx * ux + hy * uy + hz * uz),
        ax = jx - (hx + ux) * w,
        ay = jy - (hy + uy) * w,
        az = jz - (hz + uz) * w
      let turn =
        -side *
        Math.atan2(
          (ay * nz - az * ny) * ux + (az * nx - ax * nz) * uy + (ax * ny - ay * nx) * uz,
          ax * nx + ay * ny + az * nz,
        )
      if (turn > HALFWAY + Math.PI) turn -= 2 * Math.PI
      else if (turn < HALFWAY - Math.PI) turn += 2 * Math.PI
      by = past(strain, s + 2, Math.max(0, turn - LEGS.most, LEGS.least - turn), first, close)
      if (by > 0) {
        // The foot goes round the thigh, and the knee a little the other way.
        by *= Math.min(1, (bent - 0.12) / 0.28) * side * (turn > HALFWAY ? 1 : -1)
        dx = nx * by
        dy = ny * by
        dz = nz * by
        const b = looseAnkle && !looseKnee ? 0 : LEGS.knee,
          f = 1 - b
        for (let p = e; p <= t; p += 3) {
          x[p] += dx * f
          x[p + 1] += dy * f
          x[p + 2] += dz * f
          o[p] += dx * f * calm
          o[p + 1] += dy * f * calm
          o[p + 2] += dz * f * calm
        }
        x[k] -= dx * b
        x[k + 1] -= dy * b
        x[k + 2] -= dz * b
        o[k] -= dx * b * calm
        o[k + 1] -= dy * b * calm
        o[k + 2] -= dz * b * calm
        gx = x[e] - x[k]
        gy = x[e + 1] - x[k + 1]
        gz = x[e + 2] - x[k + 2]
      }
    }
    // The toes go round the shin.
    const g = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1)
    gx *= g
    gy *= g
    gz *= g
    const bx = axis[r + 3],
      cy = axis[r + 4],
      cz = axis[r + 5],
      fx = gy * cz - gz * cy,
      fy = gz * bx - gx * cz,
      fz = gx * cy - gy * bx
    const tx = x[t] - x[e],
      ty = x[t + 1] - x[e + 1],
      tz = x[t + 2] - x[e + 2],
      on = tx * gx + ty * gy + tz * gz,
      sx = tx - gx * on,
      sy = ty - gy * on,
      sz = tz - gz * on,
      size = Math.sqrt(sx * sx + sy * sy + sz * sz)
    if (size < 0.03) continue
    const cos = fx * sx + fy * sy + fz * sz,
      vx = gy * sz - gz * sy,
      vy = gz * sx - gx * sz,
      vz = gx * sy - gy * sx,
      wide = Math.atan2(fx * vx + fy * vy + fz * vz, cos) // minus the angle from the front to the toes
    by = past(strain, s + 3, Math.max(0, Math.abs(wide) - LEGS.toes), first, close)
    if (by <= 0) continue
    if (wide < 0) by = -by
    if (stands & (1 << i)) {
      // Of one that stands the knee comes round to the toes, about the line from the hip to the ankle.
      const px = x[e] - x[a],
        py = x[e + 1] - x[a + 1],
        pz = x[e + 2] - x[a + 2],
        q = by / (Math.sqrt(px * px + py * py + pz * pz) || 1),
        wx = x[k] - x[a],
        wy = x[k + 1] - x[a + 1],
        wz = x[k + 2] - x[a + 2]
      dx = (pz * wy - py * wz) * q
      dy = (px * wz - pz * wx) * q
      dz = (py * wx - px * wy) * q
      x[k] += dx
      x[k + 1] += dy
      x[k + 2] += dz
      o[k] += dx * calm
      o[k + 1] += dy * calm
      o[k + 2] += dz * calm
      continue
    }
    const si = Math.sin(by * 2),
      co = Math.cos(by * 2) - 1
    dx = vx * si + sx * co
    dy = vy * si + sy * co
    dz = vz * si + sz * co
    let p = t
    if (stands & (4 << i)) {
      p = e
      dx = -dx
      dy = -dy
      dz = -dz
    }
    x[p] += dx
    x[p + 1] += dy
    x[p + 2] += dz
    o[p] += dx * calm
    o[p + 1] += dy * calm
    o[p + 2] += dz * calm
  }
}
