// The tool boards where the workers signed out what hangs there now: a chalk outline, a brass tag and a small lamp,
// and around it the tools that nobody has taken. A gun that one carries is not on its board: there is its outline, and the tag
// has fallen open and says what its rounds cost.
import * as THREE from 'three'
import type { Ctx, WeaponId, WeaponStats } from '../contract.ts'
import { balk, type Balk } from './balk.ts'
import { clamp, jitter, Kit, mix, noise, picture, pipe, rod, smooth, thud, type Lamp } from './build.ts'
import type { Piece } from './batch.ts'
import { payLamp, shade, type PayLamp } from './lamps.ts'
import { letters, measure } from './letters.ts'
import { lampLit, type Look, type Rect } from './materials.ts'
import { anchor, eyes, show, wallAt, type Station } from './place.ts'
import { cloud } from './rime.ts'
import { order, TOOLS } from './tools.ts'

/** Metres. The weapon hangs a little below the eye, under it the tag, and on both sides of that the tools. */
export const WALL = { w: 1.36, h: 0.92, y: 1.3, long: 1.02, gun: 0.14, lean: 0.03, tag: -0.235, nails: -0.105 }
/** Seconds. The gun comes off its hooks and goes down to the hands, and is there by the time the one in hand has gone. Then the tag falls open. */
export const SIGN = { take: 0.38, wait: 0.2, fall: 0.27 }
/** The leaf of the tag, and the axis at its lower edge about which it falls: it lies in front of the plate, and then flat on the board. */
const LEAF = { w: 0.31, h: 0.155, thick: 0.003, z: 0.0535 }
const FRONT = new THREE.Vector3(0, 0, 1),
  eye = new THREE.Vector3()

export interface Hung {
  object: THREE.Object3D
  w: number
  h: number
}
/** A weapon turned side on, its barrel to the left, its middle at the origin. Null while its part is still a stub. */
export function hang(ctx: Ctx, id: WeaponId, long = WALL.long): Hung | null {
  const model = ctx.weapons.model(id),
    size = new THREE.Box3().setFromObject(model),
    s = size.getSize(new THREE.Vector3())
  if (size.isEmpty() || s.length() < 0.01) return null
  const turn = new THREE.Group(),
    out = new THREE.Group(),
    side = s.z >= s.x
  model.position.sub(size.getCenter(new THREE.Vector3()))
  turn.add(model)
  if (side) turn.rotation.y = Math.PI / 2
  const w = side ? s.z : s.x,
    k = Math.min(1, long / w)
  out.add(turn)
  out.scale.setScalar(k)
  out.traverse(o => {
    o.castShadow = true
    o.receiveShadow = true
  })
  return { object: out, w: w * k, h: s.y * k }
}
/** The shadow of shapes on a board of w by h metres, as pixels, and how far every other pixel is from it. */
class Shade {
  readonly far: Float32Array
  readonly px: number
  readonly py: number
  private readonly w: number
  private readonly h: number
  constructor(px: number, py: number, w: number, h: number) {
    this.px = px
    this.py = py
    this.w = w
    this.h = h
    this.far = new Float32Array(px * py).fill(1e3)
  }
  /** Every triangle of g, after put has moved its points to where they are on the board. */
  add(g: THREE.BufferGeometry, put: (a: THREE.Vector3) => void) {
    const { px, py, far } = this,
      at = g.getAttribute('position'),
      ix = g.index,
      a = new THREE.Vector3(),
      X = [0, 0, 0],
      Y = [0, 0, 0]
    for (let i = 0, many = ix ? ix.count : at.count; i + 2 < many; i += 3) {
      for (let k = 0; k < 3; k++) {
        a.fromBufferAttribute(at, ix ? ix.getX(i + k) : i + k)
        put(a)
        X[k] = (a.x / this.w + 0.5) * px
        Y[k] = (0.5 - a.y / this.h) * py
      }
      const x0 = Math.max(0, Math.floor(Math.min(X[0], X[1], X[2]))),
        x1 = Math.min(px - 1, Math.ceil(Math.max(X[0], X[1], X[2]))),
        y0 = Math.max(0, Math.floor(Math.min(Y[0], Y[1], Y[2]))),
        y1 = Math.min(py - 1, Math.ceil(Math.max(Y[0], Y[1], Y[2])))
      const turn = Math.sign((X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])) || 1
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          // Within 0.7 of a pixel of the triangle, so that a thin barrel is not lost between two of them.
          let inside = true
          for (let k = 0; k < 3 && inside; k++) {
            const m = (k + 1) % 3,
              dx = X[m] - X[k],
              dy = Y[m] - Y[k]
            inside = turn * (dx * (y - Y[k]) - dy * (x - X[k])) > -0.7 * (Math.abs(dx) + Math.abs(dy))
          }
          if (inside) far[y * px + x] = 0
        }
    }
  }
  /** Fills in the distances, in two sweeps. */
  measure() {
    const { px, py, far } = this,
      step = (i: number, a: number, b: number, c: number, d: number) => {
        far[i] = Math.min(far[i], far[a] + 1, far[b] + 1.36, far[c] + 1, far[d] + 1.36)
      }
    for (let y = 1; y < py; y++)
      for (let x = 1; x < px - 1; x++) {
        const i = y * px + x
        step(i, i - 1, i - px - 1, i - px, i - px + 1)
      }
    for (let y = py - 2; y >= 0; y--)
      for (let x = px - 2; x > 0; x--) {
        const i = y * px + x
        step(i, i + 1, i + px + 1, i + px, i + px - 1)
      }
  }
}
/** The outlines of a hung weapon and of the tools, drawn round them with chalk. w and h are the board in metres, y is where the weapon hangs. */
function chalk(
  look: Look,
  key: string,
  hung: Hung | null,
  y: number,
  tools: readonly { shape: THREE.BufferGeometry; x: number; y: number; turn: number }[],
  w: number,
  h: number,
): Rect {
  const px = Math.round(400 * w),
    py = Math.round(400 * h)
  return look.sheet.picture(`chalk:${key}`, px, py, g => {
    const gun = new Shade(px, py, w, h),
      rest = new Shade(px, py, w, h)
    for (const t of tools)
      rest.add(t.shape, a => {
        a.applyAxisAngle(FRONT, t.turn)
        a.x += t.x
        a.y += t.y
      })
    if (hung) {
      hung.object.updateMatrixWorld(true)
      const back = hung.object.matrixWorld.clone().invert(),
        scale = hung.object.scale.x,
        to = new THREE.Matrix4()
      hung.object.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh && m.geometry?.getAttribute('position')) {
          to.multiplyMatrices(back, m.matrixWorld)
          gun.add(m.geometry, a => {
            a.applyMatrix4(to).multiplyScalar(scale).applyAxisAngle(FRONT, WALL.lean)
            a.y += y
          })
        }
      })
    } else
      gun.add(new THREE.PlaneGeometry(w * 0.6, h * 0.16), a => {
        a.y += y
      })
    gun.measure()
    rest.measure()
    const layer = document.createElement('canvas')
    layer.width = px
    layer.height = py
    const c = layer.getContext('2d')!,
      img = c.createImageData(px, py)
    for (let y = 0, i = 0; y < py; y++)
      for (let x = 0; x < px; x++, i++) {
        if ((gun.far[i] > 14 && rest.far[i] > 9) || (gun.far[i] === 0 && rest.far[i] > 9)) continue
        // The hand that drew it was not steady, and chalk skips over the grain of the wood.
        const shake = (cloud(x * 0.021, y * 0.021, 2) - 0.5) * 3,
          band = (d: number, lo: number, hi: number) =>
            smooth(d + shake, lo - 0.8, lo + 0.8) * (1 - smooth(d + shake, hi - 0.9, hi + 0.9))
        const line = Math.max(band(gun.far[i], 7.6, 11.6), band(rest.far[i], 4.4, 7))
        if (line <= 0) continue
        const grain = cloud(x * 0.09, y * 0.75, 3)
        img.data[i * 4] = 232
        img.data[i * 4 + 1] = 230
        img.data[i * 4 + 2] = 218
        img.data[i * 4 + 3] = 235 * line * (0.25 + 0.75 * smooth(grain, 0.28, 0.5))
      }
    c.putImageData(img, 0, 0)
    g.drawImage(layer, 0, 0)
  })
}
/** A stamped brass tag: a name, and under it larger what it costs. size is how fine its picture is: the sheet has little room left. */
export function tag(look: Look, key: string, lines: readonly [string, string], size = 1): Rect {
  const w = 384,
    h = 192
  return look.sheet.picture(`tag:${key}`, w * size, h * size, g => {
    g.scale(size, size)
    const m = g.createLinearGradient(0, 0, w, h)
    m.addColorStop(0, '#a67c34')
    m.addColorStop(0.45, '#d9b160')
    m.addColorStop(1, '#8a642a')
    g.fillStyle = m
    g.fillRect(-2, -2, w + 4, h + 4)
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${i % 2 ? '60,38,12' : '255,226,150'},${noise(i) * 0.12})`
      g.fillRect(noise(i * 2) * w, noise(i * 3) * h, 4 + noise(i * 5) * 60, 1)
    }
    g.strokeStyle = 'rgba(50,30,8,.75)'
    g.lineWidth = 3
    g.strokeRect(9, 9, w - 18, h - 18)
    const stamp = (t: string, y: number, size: number) => {
      // What is long gets smaller, and not narrower.
      const long = measure(t, { size }),
        o = { size: size * Math.min(1, (w - 56) / long), weight: 0.17, align: 'center' } as const
      g.strokeStyle = 'rgba(255,232,170,.75)'
      letters(g, t, w / 2 + 1.6, y + 1.8, o)
      g.strokeStyle = '#2c1a07'
      letters(g, t, w / 2, y, o)
    }
    if (lines[1]) {
      stamp(lines[0], 60, 36)
      stamp(lines[1], 166, 84)
    } else stamp(lines[0], 120, 54)
  })
}

/** What the plate behind the price says: what more of it costs. A blade needs nothing. */
const refill = (s: WeaponStats | undefined) =>
  s?.fuel ? `FUEL ${s.ammoCost}` : s?.kind === 'melee' ? '' : `ROUNDS ${s?.ammoCost ?? 0}`

/** What a board does for somebody who cannot pay: the gun comes off its hooks by so many metres and turns by so much, and the tag claps. */
const GIVES = { up: 0.022, turns: 0.03, claps: 0.2 } as const
const glowOf = (l: Lamp) => {
  const c = new THREE.Color(l.color)
  return new THREE.Vector4(c.r, c.g, c.b, l.power)
}
/** A lamp at `at` in the world shines on what hangs there too, whatever material it has. glow: its colour and its power, and both may change. */
export function lightHung(o: THREE.Object3D, at: THREE.Vector3, glow: THREE.Vector4) {
  const own = new Map<THREE.Material, THREE.Material>()
  o.traverse(c => {
    const m = c as THREE.Mesh
    if (!m.isMesh) return
    const swap = (old: THREE.Material) => {
      let n = own.get(old)
      if (n || !(old as THREE.MeshStandardMaterial).isMeshStandardMaterial) return n ?? old
      n = old.clone()
      const before = old.onBeforeCompile,
        key = old.customProgramCacheKey(),
        place = { value: at },
        lamp = { value: glow }
      n.onBeforeCompile = function (shader, r) {
        before.call(this, shader, r)
        lampLit(shader, true)
        shader.uniforms.lampAt = place
        shader.uniforms.lampGlow = lamp
      }
      n.customProgramCacheKey = () => `hung|${key}`
      own.set(old, n)
      return n
    }
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material)
  })
}

interface Board {
  weapon: WeaponId
  root: THREE.Object3D
  hung: Hung | null
  leaf: Piece
  /** Where the gun hangs, in the space of the board. */
  y: number
  z: number
  out: boolean
  /** Seconds since the player took the gun off, or less than 0 when nobody just did. */
  since: number
  /** How far the tag has fallen, 1 when it strikes the board, and more while it comes to rest. Below 0 it waits. */
  open: number
  open0: number
  /** Its lamp, what sets how much light the board gets from that, and the light on the gun: all of it, and now. */
  pays: PayLamp
  no: Balk
  glow: (c: THREE.Color) => void
  full: THREE.Vector4
  onGun: THREE.Vector4
}

export function createWall(ctx: Ctx, look: Look): Station & { missing: boolean } {
  let missing = false,
    fresh = true
  const boards: Board[] = []
  for (const spot of ctx.world.wallWeapons) {
    const root = anchor(spot, `wall:${spot.id}`),
      { h, y, gun } = WALL,
      s = ctx.weapons.stats[spot.weapon],
      hung = hang(ctx, spot.weapon),
      name = s?.name ?? spot.weapon
    // The clear stretch of tile between the time cards and the switch box is 1.275 m.
    const w = spot.weapon === 'cleaver' ? 1.14 : WALL.w
    if (!hung) missing = true
    const z = wallAt(ctx.world, spot, 0, y),
      board = new Kit(),
      k = spot.id.length + spot.position.x
    // Six boards on two battens, painted years ago.
    for (let i = 0; i < 6; i++)
      board.box('wood', w - noise(k + i) * 0.02, h / 6 - 0.004, 0.02, {
        at: [(noise(k + i * 3) - 0.5) * 0.012, ((i - 2.5) * h) / 6, 0.034],
        plank: i * 2 + Math.floor(noise(k) * 9),
        color: 0x6f8a84,
        shade: 0.8 + noise(i + k) * 0.25,
        bevel: 0.003,
      })
    for (const s of [-1, 1]) {
      board.box('wood', 0.06, h + 0.02, 0.024, { at: [s * (w / 2 - 0.12), 0, 0.012] })
      for (let i = 0; i < 6; i++) board.bolt(s * (w / 2 - 0.12), ((i - 2.5) * h) / 6, 0.044, 0.007)
    }
    // Four or six tools of the seven, in another order on every board. One of them somebody took and never brought back.
    const pins = w < WALL.w ? [-0.415, -0.255, 0.255, 0.415] : [-0.57, -0.415, -0.255, 0.255, 0.415, 0.57]
    const names = order(k).slice(0, pins.length),
      out = Math.floor(noise(k * 5.1) * pins.length)
    const tools = names.map((n, i) => ({
      kit: TOOLS[n](),
      x: pins[i] + jitter(k + i) * 0.012,
      y: WALL.nails + jitter(k * 2 + i) * 0.014,
      turn: jitter(k * 3 + i) * 0.05,
    }))
    tools.forEach((t, i) => {
      if (i !== out) board.join(t.kit, { at: [t.x, t.y, 0.046], rot: [0, 0, t.turn] })
      board.add('steel', rod(0.0025, 0.036, 6), { at: [t.x, t.y, 0.06], rot: [Math.PI / 2 - 0.15, 0, 0] })
    })
    board.add(
      'decal',
      picture(
        w,
        h,
        chalk(
          look,
          spot.weapon,
          hung,
          gun,
          tools.map(t => ({ shape: t.kit.geometry(), x: t.x, y: t.y, turn: t.turn })),
          w,
          h,
        ),
      ),
      { at: [0, 0, 0.0455] },
    )
    // The tag: a plate that says what the rounds cost, and in front of it a leaf with the price of the gun, on two rings and held by a pin.
    const { w: tw, h: th, thick } = LEAF,
      foot = WALL.tag - th / 2
    board
      .box('sign', tw, th, 0.003, { at: [0, WALL.tag, 0.047], color: 0x000000 })
      .add('sign', picture(tw, th, tag(look, `${spot.weapon}:rounds`, [name, refill(s)], 2 / 3)), {
        at: [0, WALL.tag, 0.049],
      })
    for (const x of [-0.09, 0.09])
      board.add(
        'steel',
        pipe(
          [
            [x, foot - 0.007, 0.046],
            [x, foot - 0.006, 0.058],
            [x, foot + 0.006, 0.0595],
            [x, foot + 0.007, 0.05],
          ],
          0.0016,
          5,
        ),
        {},
      )
    board.bolt(0, foot + th + 0.005, 0.045, 0.006)
    for (const x of [-1, 1].map(s => s * (tw / 2 - 0.012)))
      for (const e of [-1, 1].map(s => s * (th / 2 - 0.012))) board.bolt(x, WALL.tag + e, 0.0488, 0.004)
    // Two hooks under the weapon.
    const hw = hung ? hung.w : 0.7
    for (const x of [-hw * 0.24, hw * 0.24]) {
      // Measured from the bottom of the hanging silhouette to each curved hook's centreline.
      // The left supports the thin cutting edge, the right cradles the much higher handle.
      const rest =
        spot.weapon === 'cleaver' && hung
          ? gun - hung.h / 2 + (x > 0 ? 0.08075 : -0.0035) + x * Math.tan(WALL.lean)
          : gun - 0.05
      board.add(
        'steel',
        pipe(
          [
            [x, rest + 0.01, 0.04],
            [x, rest, 0.1],
            [x, rest, 0.13],
            [x, rest + 0.03, 0.142],
          ],
          0.005,
          6,
        ),
        {},
      )
    }
    const lamp = { at: [0, h / 2 + 0.11, 0.36] as const, color: 0xffbd73, power: 2.3 },
      group = board.mesh(look, `wall:${spot.id}`, lamp)
    group.position.set(0, y, z)
    group.add(shade(look, 'wall-lamp', lamp.at))
    root.add(group)
    // The light on a shape is worked out where it is at rest, and the leaf has two such places: up, and hanging the other way round below.
    const leaf = new THREE.Object3D(),
      side = new Kit(),
      way = [0, lamp.at[1] - foot, lamp.at[2] - LEAF.z] as const
    leaf.name = `tag:${spot.id}`
    leaf.position.set(0, foot, LEAF.z)
    group.add(leaf)
    side
      .box('sign', tw, th, thick, { at: [0, th / 2, thick / 2], color: 0x000000 })
      .add('sign', picture(tw, th, tag(look, spot.weapon, [name, String(s?.cost ?? 0)])), {
        at: [0, th / 2, thick + 0.0005],
      })
      .add('sign', picture(tw, th, tag(look, 'out', ['SIGNED OUT', ''], 2 / 3)), {
        at: [0, th / 2, -0.0005],
        rot: [Math.PI, 0, 0],
      })
    const piece = look.solid.add(
      leaf,
      side.geometry({ ...lamp, at: way }),
      side.geometry({ ...lamp, at: [0, -way[1], -way[2]] }),
    )
    const full = glowOf(lamp),
      glow = full.clone()
    if (hung) {
      hung.object.name = 'hung'
      hung.object.position.set(0, y + gun, z + 0.1)
      hung.object.rotation.z = WALL.lean
      root.add(hung.object)
      lightHung(
        hung.object,
        new THREE.Vector3(...lamp.at).add(new THREE.Vector3(0, y, z)).applyMatrix4(root.matrixWorld),
        glow,
      )
    }
    boards.push({
      weapon: spot.weapon,
      root,
      hung,
      leaf: piece,
      y: y + gun,
      z: z + 0.1,
      out: false,
      since: -1,
      open: 0,
      open0: 0,
      pays: payLamp(ctx, spot.id),
      no: balk(ctx, spot),
      glow: look.dimmer(group),
      full,
      onGun: glow,
    })
    show(look, root)
  }
  // Only this one moves a gun. One that comes out of the crane, or goes because another took its place, does so while nobody is at the board.
  ctx.bus.on('buy', e => {
    if (e.kind === 'weapon' && !e.level)
      for (const b of boards)
        if (b.weapon === e.id) {
          b.since = 0
          if (b.open <= 0) b.open = b.open0 = -SIGN.wait / SIGN.fall
        }
  })

  /** The gun on its way from the hooks to the hands, p from 0 to 1. It stays side on, and turns no further than the wall lets its barrel. */
  function lift(b: Board, p: number) {
    const { object: o, w } = b.hung!,
      up = smooth(p, 0, 0.35),
      go = clamp((p - 0.15) / 0.85) ** 1.7
    b.root.worldToLocal(eyes(ctx, eye))
    o.position.set(
      mix(0, eye.x + 0.1, go),
      mix(b.y + up * 0.05, eye.y - 0.66, go),
      mix(b.z + up * 0.06, Math.max(b.z + 0.06, eye.z - 0.3), go),
    )
    o.rotation.set(0, -go * Math.min(0.8, Math.asin(clamp((o.position.z - b.z) / w))), WALL.lean + go * 0.25)
  }
  return {
    missing,
    reset() {
      fresh = true
      for (const b of boards) {
        b.out = false
        b.since = -1
        b.open = b.open0 = 0
        b.pays.reset()
        b.no.reset()
      }
    },
    step(dt) {
      for (const b of boards) {
        b.pays.step(dt)
        b.no.step(dt)
        // What rules sells here follows from what the player carries, and so does what one sees.
        b.out = ctx.weapons.has(b.weapon)
        b.open0 = b.open
        if (!b.out) b.since = -1
        else if (b.since >= 0 && (b.since += dt) >= SIGN.take) b.since = -1
        b.open = b.out ? Math.min(1.45, b.open + dt / SIGN.fall) : Math.max(0, Math.min(1, b.open) - dt / SIGN.fall)
        if (fresh && b.since < 0) b.open = b.open0 = b.out ? 1.45 : 0
      }
      fresh = false
    },
    frame(t) {
      const late = ctx.now - t,
        a = clamp(1 - late * 60)
      for (const b of boards) {
        const light = b.pays.light(a)
        b.glow(light)
        b.onGun.set(b.full.x * light.r, b.full.y * light.g, b.full.z * light.b, b.full.w)
        const fallen = thud(Math.max(0, mix(b.open0, b.open, a))),
          no = b.no.give(t)
        // It claps away from the board, up as well as down, and on its way from one to the other less and less.
        b.leaf.o.rotation.x = fallen * Math.PI + (1 - 2 * fallen) * no * GIVES.claps
        look.solid.turn(b.leaf, fallen > 0.3 ? 1 : 0)
        const o = b.hung?.object
        if (!o) continue
        o.visible = !b.out || b.since >= 0
        if (b.since >= 0) lift(b, clamp((b.since - late) / SIGN.take))
        else if (o.visible) {
          o.position.set(0, b.y + no * GIVES.up, b.z)
          o.rotation.set(0, 0, WALL.lean + no * GIVES.turns)
        }
      }
    },
  }
}
