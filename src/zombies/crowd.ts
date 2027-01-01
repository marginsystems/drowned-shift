// Nobody is inside anybody. Bodies meet with their trunks as they are drawn, not with the points they stand on: one that leans forward has its chest a
// good way ahead of its feet. Each step says how fast each is pushed. Whoever closes in on another is braked the more the closer it is, so that nothing
// jumps and nothing trembles, and the heavier one gives way less. The player is met last: a crowd never shoves whoever stands still, and gives way to
// whoever pushes, slowly, with the weight of all who stand there.
import * as THREE from 'three'
import { B, limb, long, type Rig } from './motion.ts'
import { Mode, type Drowned, type SimCtx } from './sim.ts'
import { APART, HEIGHT, MAX } from './tuning.ts'

const N = MAX + 1,
  PAIRS = N * MAX
/** Of the closest points of two segments: where on each, and how far apart, along the floor and in height. */
const met = { x: 0, y: 0, z: 0, d: 0, s: 0 },
  EYE = new THREE.Vector3(),
  PUSH = new THREE.Vector3(),
  FROM = new THREE.Vector3(),
  ARM = new Float32Array(6)
function closest(a: Float32Array, i: number, b: Float32Array, j: number) {
  const ux = a[i + 3] - a[i],
    uy = a[i + 4] - a[i + 1],
    uz = a[i + 5] - a[i + 2],
    vx = b[j + 3] - b[j],
    vy = b[j + 4] - b[j + 1],
    vz = b[j + 5] - b[j + 2],
    wx = a[i] - b[j],
    wy = a[i + 1] - b[j + 1],
    wz = a[i + 2] - b[j + 2]
  const uu = ux * ux + uy * uy + uz * uz,
    vv = vx * vx + vy * vy + vz * vz,
    vw = vx * wx + vy * wy + vz * wz,
    uw = ux * wx + uy * wy + uz * wz,
    uv = ux * vx + uy * vy + uz * vz,
    n = uu * vv - uv * uv
  let s = n > 1e-6 ? Math.min(1, Math.max(0, (uv * vw - uw * vv) / n)) : 0.5,
    t = vv > 1e-9 ? (uv * s + vw) / vv : 0
  if (t < 0) {
    t = 0
    s = Math.min(1, Math.max(0, -uw / (uu || 1)))
  } else if (t > 1) {
    t = 1
    s = Math.min(1, Math.max(0, (uv - uw) / (uu || 1)))
  }
  met.s = s
  met.x = wx + ux * s - vx * t
  met.y = wy + uy * s - vy * t
  met.z = wz + uz * s - vz * t
  met.d = long(met.x, met.y, met.z)
}

const clamp = (v: number) => Math.min(APART.lean, Math.max(-APART.lean, v))
export function createCrowd(ctx: SimCtx, rig: Rig) {
  /** Of each: its trunk from the hips to the crown, how thick, its own speed, the push, how light it is. The last is the player. */
  const seg = new Float32Array(N * 6),
    thick = new Float32Array(N),
    own = new Float32Array(N * 2),
    push = new Float32Array(N * 2),
    light = new Float32Array(N),
    who = new Array<Drowned | null>(N).fill(null)
  const one = new Int16Array(PAIRS),
    two = new Int16Array(PAIRS),
    nx = new Float32Array(PAIRS),
    nz = new Float32Array(PAIRS),
    least = new Float32Array(PAIRS)
  /** Where the player was when this was last done, so that one knows which way he goes. */
  let px = NaN,
    pz = NaN,
    met1 = 0,
    tick = 0
  const met2 = (z: Drowned) => z.alive && !z.fall.on && z.mode !== Mode.Rise && (z.mode !== Mode.Climb || z.over)
  function step(list: readonly Drowned[], dt: number) {
    let n = 0,
      c = 0
    for (const z of list) {
      if (z.place < 0) z.shoveX = z.shoveZ = 0
      z.place = -1
      z.touched = false
      z.pushX = z.pushZ = 0
      z.gap = Infinity
      z.wall -= dt
      if (n >= MAX || !met2(z)) {
        z.wasX = Infinity
        continue
      }
      const p = z.wp,
        i = n * 6,
        h = B.head * 3,
        k = B.neck * 3
      who[n] = z
      // The pose is from the last step, and so is the place.
      seg[i] = p[0]
      seg[i + 1] = p[1]
      seg[i + 2] = p[2]
      seg[i + 3] = p[h] + (p[h] - p[k])
      seg[i + 4] = p[h + 1] + (p[h + 1] - p[k + 1])
      seg[i + 5] = p[h + 2] + (p[h + 2] - p[k + 2])
      thick[n] = APART.trunk * z.size * rig.bodies[z.body].girth
      // Its own speed: what it walks, and what its chest does over its feet, as it bends into a blow or straightens up.
      const v = B.spine3 * 3,
        on = z.snap || z.wasX === Infinity ? 0 : 1 / dt,
        tx = clamp((p[v] - z.pp[v] - z.position.x + z.wasX) * on),
        tz = clamp((p[v + 2] - z.pp[v + 2] - z.position.z + z.wasZ) * on)
      z.wasX = z.position.x
      z.wasZ = z.position.z
      own[n * 2] = -Math.sin(z.yaw) * z.going + z.impact.vx + (tx || 0)
      own[n * 2 + 1] = -Math.cos(z.yaw) * z.going + z.impact.vz + (tz || 0)
      push[n * 2] = push[n * 2 + 1] = 0
      // One that strikes stands firm, one that climbs in goes by its own way, and whoever is fast is harder to hold.
      light[n] =
        z.mode === Mode.Climb || z.mode === Mode.Up
          ? 0.02
          : z.mode === Mode.Attack
            ? 0.3
            : 1 / (1 + z.speed * APART.fast)
      n++
    }
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const A = who[a]!,
          C = who[b]!,
          dx = A.position.x - C.position.x,
          dz = A.position.z - C.position.z
        if (dx * dx + dz * dz > 3.2 || Math.abs(A.position.y - C.position.y) > 1.6) continue
        closest(seg, a * 6, seg, b * 6)
        let gap = met.d - thick[a] - thick[b],
          x = met.x,
          z = met.z,
          l = long(x, z, 0)
        const far = long(dx, dz, 0) - APART.feet
        if (far < gap) {
          gap = far
          x = dx
          z = dz
          l = far + APART.feet
        } // nor do they stand in each other, whichever way they lean
        if (gap > APART.sees) continue
        if (l < 0.03) {
          x = dx
          z = dz
          l = long(x, z)
          if (l < 1e-3) {
            x = A.id < C.id ? 1 : -1
            z = 0.3
            l = 1
          }
        }
        x /= l
        z /= l
        one[c] = a
        two[c] = b
        nx[c] = x
        nz[c] = z
        least[c] = Math.min(APART.most, -gap / APART.soft)
        c++
        // Whoever is ahead of it, and how fast that one goes on: by that it holds back in time.
        ahead(A, C, -x, -z, gap, own[b * 2], own[b * 2 + 1])
        ahead(C, A, x, z, gap, own[a * 2], own[a * 2 + 1])
      }
    const first = c,
      p = ctx.player.position
    if (ctx.player.alive) c = meet(n, c, dt, p)
    else px = NaN
    let more = 1
    for (let round = 0; round < APART.rounds && more > 0.02; round++) {
      more = 0
      for (let k = 0; k < first; k++) {
        const a = one[k] * 2,
          b = two[k] * 2,
          x = nx[k],
          z = nz[k],
          v = (own[a] + push[a] - own[b] - push[b]) * x + (own[a + 1] + push[a + 1] - own[b + 1] - push[b + 1]) * z,
          need = least[k] - v
        if (need <= 0) continue
        if (need > more) more = need
        const la = light[one[k]],
          lb = light[two[k]],
          A = who[one[k]]!,
          C = who[two[k]]!,
          wa = la * (A.left < C.left ? 0.4 : 1),
          wb = lb * (A.left < C.left ? 1 : 0.4),
          f = need / (wa + wb)
        // A little to the side as well, so that two never lean on each other head on, and a fast one gets past.
        const s = (A.id < C.id ? 1 : -1) * APART.aside
        push[a] += (x + z * s) * f * wa
        push[a + 1] += (z - x * s) * f * wa
        push[b] -= (x + z * s) * f * wb
        push[b + 1] -= (z - x * s) * f * wb
      }
      // Nobody gets into a wall, neither pushed nor by walking: then the other one has to give way, and whoever comes behind has to stop.
      for (let i = 0; i < n; i++) {
        const z = who[i]!
        if (z.wall <= 0) continue
        const a = i * 2,
          need = -(own[a] + push[a]) * z.wallX - (own[a + 1] + push[a + 1]) * z.wallZ
        if (need > 0) {
          push[a] += z.wallX * need
          push[a + 1] += z.wallZ * need
        }
      }
      // The player last: whatever pushes from behind, nobody is pushed into him.
      for (let k = first; k < c; k++) {
        const a = one[k] * 2,
          need = least[k] - (own[a] + push[a]) * nx[k] - (own[a + 1] + push[a + 1]) * nz[k]
        if (need > 0) {
          if (need > more) more = need
          push[a] += nx[k] * need
          push[a + 1] += nz[k] * need
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const z = who[i]!,
        l = long(push[i * 2], push[i * 2 + 1], 0),
        k = l > APART.fastest ? APART.fastest / l : 1
      z.place = i
      // A body has weight: what it is pushed with grows and fades. Only the player's own shoulder is there at once.
      const gx = push[i * 2] * k - z.shoveX,
        gz = push[i * 2 + 1] * k - z.shoveZ,
        g = long(gx, gz, 0),
        most = (z.touched ? APART.haste * 4 : APART.haste) * dt,
        q = g > most ? most / g : 1
      z.pushX = z.shoveX += gx * q
      z.pushZ = z.shoveZ += gz * q
    }
    met1 = n
    tick++
  }
  /** What it has in front of it: how much room, and how fast that goes on ahead of it. */
  function ahead(z: Drowned, o: Drowned, x: number, w: number, gap: number, vx: number, vz: number) {
    const s = -Math.sin(z.yaw),
      c = -Math.cos(z.yaw),
      on = x * s + w * c
    if (on < 0.6 || (o.left > z.left && o.mode === Mode.Chase)) return
    if (gap < z.gap) {
      z.gap = Math.max(0, gap)
      z.gapGoes = Math.max(0, vx * s + vz * c)
    }
  }
  /** The player among them. He is held back by the weight of those he pushes, and they go where he goes. */
  function meet(n: number, c: number, dt: number, p: { x: number; y: number; z: number }) {
    let mx = p.x - px,
      mz = p.z - pz,
      m = long(mx, mz, 0)
    if (!(m < 0.4)) mx = mz = m = 0 // the first step, or somewhere else at once
    const i = MAX * 6,
      top = Math.max(0.6, ctx.player.eye(EYE).y - p.y - 0.05)
    seg[i] = seg[i + 3] = p.x
    seg[i + 1] = p.y + 0.25
    seg[i + 2] = seg[i + 5] = p.z
    seg[i + 4] = p.y + top
    let load = 0,
      held = 0
    const from = c
    for (let a = 0; a < n; a++) {
      const A = who[a]!,
        dx = A.position.x - p.x,
        dz = A.position.z - p.z,
        far = long(dx, dz, 0)
      if (far > 2 || Math.abs(A.position.y - p.y) > 1.6) continue
      closest(seg, a * 6, seg, i)
      const gap = met.d - thick[a] - APART.you
      let x = met.x,
        z = met.z,
        l = long(x, z, 0)
      if (l < 0.03) {
        x = dx
        z = dz
        l = far
        if (l < 1e-3) {
          x = 1
          z = 0
          l = 1
        }
      }
      x /= l
      z /= l
      if (m > 1e-4) {
        const on = (mx * x + mz * z) / m
        if (on > 0.35)
          load +=
            on * Math.min(1, Math.max(0, (1.5 - far) / 0.7)) * (A.wall > 0 && A.wallX * x + A.wallZ * z < -0.5 ? 6 : 1)
        if (gap < 0.02 && on > held) held = on
      }
      if (gap > APART.sees) continue
      one[c] = a
      nx[c] = x
      nz[c] = z
      least[c] = gap
      A.touched = gap < 0.05
      c++
    }
    // Whoever he touches on his way takes from it.
    if (held > 0) {
      const back = (held * load) / (load + APART.strong)
      PUSH.x = -mx * back
      PUSH.y = -0.001
      PUSH.z = -mz * back
      ctx.world.move(ctx.player.position, PUSH, ctx.player.radius, Math.min(HEIGHT, top + 0.15))
      mx = p.x - px
      mz = p.z - pz /* so far did he get: there may be a wall behind him */
    }
    for (let k = from; k < c; k++)
      least[k] = Math.min(
        APART.fastest,
        ((mx * nx[k] + mz * nz[k]) / dt) * (least[k] < 0.05 ? 1 : 0) - least[k] / APART.near,
      )
    px = p.x
    pz = p.z
    return c
  }
  /** Its arms go round the trunks of the others and stop at a wall. Where the hand is to be only: how it gets there is a matter of its weight, see heft.ts. Tells which arms are elsewhere now, 1 the left and 2 the right one. */
  function arms(z: Drowned, wq: Float32Array, wp: Float32Array, dt: number) {
    if (z.place < 0) {
      z.evade.fill(0)
      return 0
    }
    let moved = 0
    const me = z.place
    for (let side = 0; side < 2; side++) {
      const a = side ? B.armR : B.armL,
        A = a * 3,
        M = A + 3,
        H = A + 6
      if (z.gone[a] || z.gone[a + 1]) continue
      let x = wp[H],
        y = wp[H + 1],
        w = wp[H + 2]
      const x0 = x,
        y0 = y,
        w0 = w
      for (let turn = 0, hit = true; turn < 2 && hit; turn++)
        for (let i = ((hit = false), 0); i < met1; i++) {
          if (i === me) continue
          const o = who[i]!,
            dx = o.position.x - wp[M],
            dz = o.position.z - wp[M + 2]
          if (dx * dx + dz * dz > 1.2) continue
          // From the elbow to the finger tips.
          ARM[0] = wp[M]
          ARM[1] = wp[M + 1]
          ARM[2] = wp[M + 2]
          ARM[3] = x + (x - wp[M]) * 0.45
          ARM[4] = y + (y - wp[M + 1]) * 0.45
          ARM[5] = w + (w - wp[M + 2]) * 0.45
          closest(ARM, 0, seg, i * 6)
          const deep = thick[i] + APART.arm - met.d
          if (deep <= 0) continue
          hit = true
          const l = met.d > 0.01 ? met.d : 1,
            f = deep / l / Math.max(0.6, met.s * 1.45)
          x += (met.d > 0.01 ? met.x : side ? 0.5 : -0.5) * f
          y += met.y * f
          w += met.z * f
        }
      // One look a step for each of them, at both hands and both feet in turn. Between two looks the wall is where it was.
      const k = side * 4,
        stop = z.stop
      if ((tick + z.id) % 4 === side) {
        FROM.set(wp[A], wp[A + 1], wp[A + 2])
        PUSH.set(x + (x - wp[M]) * 0.45, y + (y - wp[M + 1]) * 0.45, w + (w - wp[M + 2]) * 0.45).sub(FROM)
        const l = PUSH.length(),
          h = l > 0.05 ? ctx.world.ray(FROM, PUSH.multiplyScalar(1 / l), l + 0.1) : null
        if (h && Math.abs(h.normal.y) < 0.5) {
          stop[k] = h.normal.x
          stop[k + 1] = h.normal.z
          stop[k + 2] = h.point.x * h.normal.x + h.point.z * h.normal.z
          stop[k + 3] = 0.08
        }
      }
      if (stop[k + 3] > 0) {
        stop[k + 3] -= dt
        const tx = x + (x - wp[M]) * 0.45,
          tz = w + (w - wp[M + 2]) * 0.45,
          by =
            APART.wall + stop[k + 2] - Math.min(tx * stop[k] + tz * stop[k + 1], x * stop[k] + w * stop[k + 1] - 0.03)
        if (by > 0) {
          x += stop[k] * by
          w += stop[k + 1] * by
        }
      }
      // Out of the way at once, back without haste: so it does not tremble at the edge of a trunk.
      const e = z.evade,
        n = side * 3
      const gx = x - x0 - e[n],
        gy = y - y0 - e[n + 1],
        gz = w - w0 - e[n + 2],
        l = long(gx, gy, gz),
        most = (long(x - x0, y - y0, w - w0) > long(e[n], e[n + 1], e[n + 2]) ? APART.dodge : APART.back) * dt,
        q = l > most ? most / l : 1
      e[n] += gx * q
      e[n + 1] += gy * q
      e[n + 2] += gz * q
      if (long(e[n], e[n + 1], e[n + 2]) > 5e-4) {
        limb(wq, wp, a, x0 + e[n], y0 + e[n + 1], w0 + e[n + 2], 1, 0, 0, 0)
        moved |= 1 << side
      }
    }
    return moved
  }
  /** No foot behind the wall it stands at. Tells if one is elsewhere now. */
  function legs(z: Drowned, wq: Float32Array, wp: Float32Array, dt: number) {
    for (let side = 0; side < 2; side++) {
      const a = side ? B.thighR : B.thighL,
        A = a * 3,
        H = A + 6,
        T = A + 9,
        k = side * 4,
        stop = z.halted,
        e = z.drawn
      if (z.gone[a] || z.gone[a + 1]) continue
      if (z.place >= 0 && (tick + z.id) % 4 === side + 2) {
        FROM.set(wp[0], wp[H + 1] + 0.05, wp[2])
        PUSH.set(wp[H], FROM.y, wp[H + 2]).sub(FROM)
        const l = PUSH.length(),
          h = l > 0.05 ? ctx.world.ray(FROM, PUSH.multiplyScalar(1 / l), l + 0.2) : null
        if (h && Math.abs(h.normal.y) < 0.5) {
          stop[k] = h.normal.x
          stop[k + 1] = h.normal.z
          stop[k + 2] = h.point.x * h.normal.x + h.point.z * h.normal.z
          stop[k + 3] = 0.08
        }
      }
      let by = 0
      if (stop[k + 3] > 0) {
        stop[k + 3] -= dt
        by = Math.max(
          0,
          APART.sole +
            stop[k + 2] -
            Math.min(wp[H] * stop[k] + wp[H + 2] * stop[k + 1], wp[T] * stop[k] + wp[T + 2] * stop[k + 1]),
        )
      }
      const n = side * 2,
        gx = stop[k] * by - e[n],
        gz = stop[k + 1] * by - e[n + 1],
        l = long(gx, gz, 0),
        most = (by > long(e[n], e[n + 1], 0) ? APART.dodge : APART.back) * dt,
        q = l > most ? most / l : 1
      e[n] += gx * q
      e[n + 1] += gz * q
      if (long(e[n], e[n + 1], 0) > 5e-4)
        limb(wq, wp, a, wp[H] + e[n], wp[H + 1], wp[H + 2] + e[n + 1], 1, 0, 0, 0, a + 3)
    }
  }
  return {
    step,
    arms,
    legs,
    reset() {
      px = pz = NaN
      tick = 0
    },
  }
}
