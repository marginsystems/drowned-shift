import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { direction, type Body } from '../player/index.ts'
import { Spring, clamp, ease, lerp, smooth } from '../player/spring.ts'
import { ammo, type Ammo } from './ammo.ts'
import { handShadows, PAD_UNIFORM, SHADOW } from './contact.ts'
import { createCycle, slide } from './cycle.ts'
import { limb, palm, type Joints, type Limb } from './fingers.ts'
import { createGlare } from './glare.ts'
import { GRAIN } from './grain.ts'
import { CARRY, GRIPS, PIVOT } from './grips.ts'
import type { Frame, Now, Offset } from './moves.ts'
import type { Reach } from './reach.ts'
import { hulls } from './hulls.ts'
import { FAN } from './gullscare.ts'
import { createRecoil, type Chain } from './recoil.ts'

export const GUN_FOV = 52

const SLICE = 0.06

export const inFront = (reversed: boolean): string =>
  reversed
    ? `gl_Position.z * ${SLICE} + gl_Position.w * ${1 - SLICE}`
    : `gl_Position.z * ${SLICE} - gl_Position.w * ${1 - SLICE}`

export interface Pose {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
}
export const pose = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Pose => ({ x, y, z, rx, ry, rz })

const LOOK = { pose: pose(-0.05, 0.035, -0.09, 0.2, 0.55, 0.12), long: 1.5 }

export type Blow = readonly [back: number, up: number, roll: number]
export type Kick = Chain & { sights?: number }

export interface Hold {
  hip: Pose
  run: Pose

  eye: number

  kick: Kick

  ride: { back: number; up: number; take: number }

  last: { kick: number; after: number; fall: Blow }

  blows: { out: Blow; in: Blow; ready: Blow }

  length: number

  glare: number

  bell?: boolean

  sink?: number

  out?: number

  over?: { tip: number; at: number }
}
const SIDES = ['left', 'right'] as const

export const SHOULDERS = {
  hip: { left: [-0.2, -0.3, -0.14], right: [0.2, -0.36, 0.05] },
  aim: { left: [-0.2, -0.36, -0.06], right: [0.15, -0.5, -0.05] },

  work: { left: [-0.2, -0.27, 0.06], right: [0.2, -0.27, 0.06] },
} satisfies Record<string, Record<'left' | 'right', V3>>

const ELBOWS = { hold: 0.35, work: 0.75 }
type V3 = [number, number, number]
export interface Model {
  root: THREE.Object3D

  sight: THREE.Vector3
  muzzle: THREE.Object3D

  eject: THREE.Object3D | null

  parts: Map<
    string,
    { node: THREE.Object3D; home: THREE.Vector3; turn: THREE.Euler; now: Offset; want: Offset; hidden: boolean }
  >

  metal: THREE.Group

  ammo: Ammo | null
  spent: boolean
  hulls?: ((spent: number) => void) | undefined

  hands: Map<string, Limb>

  stiff: Map<string, Map<string, { by: THREE.Vector3; to: { want: Offset } | undefined }>>
  hold: Hold
}
export function assemble(root: THREE.Object3D, hold: Hold): Model {
  const parts: Model['parts'] = new Map(),
    grips = GRIPS[root.name] ?? {}
  const metal = new THREE.Group()
  metal.name = 'metal'
  for (const c of [...root.children]) if (!HANDS.includes(c.name)) metal.add(c)
  root.add(metal)

  if (root.name === 'pump') {
    const hinge = metal.getObjectByName('pump'),
      tip = metal.getObjectByName('muzzle')
    if (hinge && tip) hinge.attach(tip)
    const shell = metal.getObjectByName('shell')
    if (shell) {
      const cast = new THREE.Object3D()
      cast.name = 'cast'
      cast.position.copy(shell.position)
      shell.parent!.add(cast)
      for (const name of ['port', 'starboard']) {
        const copy = shell.clone()

        if (name === 'port') {
          copy.position.y += FAN.spread
          copy.position.z += FAN.trail
          copy.rotation.x = FAN.splay
        }
        copy.name = name
        copy.visible = false
        shell.parent!.add(copy)
      }
    }
  }

  for (const name of ['lid', 'next']) {
    const q =
      name === 'lid'
        ? metal.getObjectByName('cover')
        : (metal.getObjectByName('barrel')?.getObjectByName('shell') ?? metal.getObjectByName('mag'))
    if (q) {
      const o = new THREE.Object3D()
      o.name = name
      o.position.copy(q.position)
      o.quaternion.copy(q.quaternion)
      q.parent!.add(o)
    }
  }
  for (const name of PARTS) {
    let node: THREE.Object3D | undefined
    for (const c of root.children) node ??= c.getObjectByName(name)
    if (node)
      parts.set(name, {
        node,
        home: node.position.clone(),
        turn: node.rotation.clone(),
        now: [0, 0, 0, 0, 0, 0],
        want: [0, 0, 0, 0, 0, 0],
        hidden: false,
      })
  }
  const hands: Model['hands'] = new Map(),
    stiff: Model['stiff'] = new Map(),
    part = (name: string) => parts.get(name)?.node ?? null
  for (const name of HANDS) {
    const p = parts.get(name),
      j = p?.node.userData.joints as Joints | undefined,
      takes = grips[name as 'left'] ?? {}
    if (p && j) hands.set(name, limb(p.node, j, takes, part, CARRY[root.name]?.[name as 'left']))
    else if (p)
      stiff.set(
        name,
        new Map(Object.entries(takes).map(([k, g]) => [k, { by: palm(g.joints).sub(p.home), to: parts.get(g.to) }])),
      )
  }
  return {
    root,
    metal,
    hulls: hulls(part('port') ?? undefined, part('starboard') ?? undefined),
    ammo: ammo(parts.get('mag')?.node),
    spent: false,
    hold,
    parts,
    hands,
    stiff,
    sight: root.getObjectByName('sight')?.position.clone() ?? new THREE.Vector3(),
    muzzle: root.getObjectByName('muzzle') ?? root,
    eject: root.getObjectByName('eject') ?? null,
  }
}

const LEFT = new THREE.Vector3(-0.4, -0.56, -0.14),
  RIGHT = new THREE.Vector3(0.36, -0.46, 0.02)
const HANDS = ['left', 'right', 'pinch'],
  PARTS = [
    'body',
    'bolt',
    'mag',
    'pump',
    'lever',
    'hammer',
    'cover',
    'lid',
    'barrel',
    'round',
    'shell',
    'port',
    'starboard',
    'cast',
    'next',
    ...HANDS,
  ]

const FOLLOW = 0.82,
  PULLED = 0.6

export const APART = 0.34

const SINK = 2.6

const eased = (aimed: number) => 1 - (1 - aimed) ** 2

const QUICK = new Set(['bolt', 'hammer'])

const MATT = 0.3,
  DULL = 0.8

const SHOTS = { gentle: 0.01, full: 0.12 }
const uniforms = {
  gunView: { value: 1 },
  gunFill: { value: 1 },
  gunGloss: { value: 1 },
  gunShots: { value: SHOTS.full },
}

const FILL = `
#if defined( RE_IndirectDiffuse ) && defined( RE_IndirectSpecular )
{
	float gunLit = dot(irradiance, vec3(0.2126, 0.7152, 0.0722));
	vec3 gunHue = mix(vec3(0.86, 0.95, 1.0), irradiance / max(gunLit, 1e-3), smoothstep(0.0, 0.05, gunLit) * 0.9);
	vec3 gunAdd = gunHue * gunFill * (0.045 + 0.2 * gunLit / (0.5 + gunLit));
	vec3 gunSees = reflect(-geometryViewDir, geometryNormal);
	float gunBox = smoothstep(0.35, 0.95, dot(gunSees, normalize(vec3(-0.45, 0.8, 0.4)))), gunRim = smoothstep(0.5, 1.0, dot(gunSees, normalize(vec3(0.75, 0.35, -0.55))));
	irradiance += gunAdd * PI * (0.2 + 0.8 * max(0.0, dot(geometryNormal, normalize(vec3(-0.45, 0.8, 0.4)))));
	radiance += gunAdd * (0.22 + gunGloss * (4.0 * gunBox + 2.4 * gunRim));
	#ifdef BLADE_FILM
	// Catch the narrow, bright part of the shoulder light on the crests of
	// fresh drops. The BRDF still attenuates it and no light survives drying.
	float glint = smoothstep(0.91, 0.998, dot(gunSees, normalize(vec3(-0.64, 0.6, 0.48))));
	radiance += gunAdd * (18.0 * min(1.0, 5.0 * gunGloss) * wetGlint * glint);
	#endif
	float gunAll = dot(irradiance, vec3(0.2126, 0.7152, 0.0722)), gunOver = max(0.0, gunAll - 0.25);
	float gunDims = gunOver > 0.0 ? (0.25 + gunOver / (1.0 + 3.5 * gunOver)) / gunAll : 1.0;
	irradiance *= gunDims; radiance *= gunDims; reflectedLight.directDiffuse *= gunDims; reflectedLight.directSpecular *= gunDims;
}
#endif
`

const NEAR = (() => {
  const from = 'max( pow( lightDistance, decayExponent ), 0.01 )',
    all = THREE.ShaderChunk.lights_pars_begin
  if (!all.includes(from)) throw new Error('three.js changed how light fades with distance')
  return all.replace(from, '( pow( lightDistance, decayExponent ) + 1.2 )')
})()

export function softShots(shader: string): string {
  const next = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )',
    all = shader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin),
    at = all.indexOf(next)
  if (
    at < 0 ||
    all.indexOf(next, at + 1) >= 0 ||
    all.lastIndexOf('i < NUM_POINT_LIGHTS') > at ||
    all.indexOf('i < NUM_DIR_LIGHTS') < at
  )
    throw new Error('the lights are not added up in the order that was: points, spots, directions')
  return (
    all.slice(0, at) +
    `{
	float gunShot = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722)), gunSoft = gunShot > 1e-4 ? gunShots * log(1.0 + gunShot / gunShots) / gunShot : 1.0;
	reflectedLight.directDiffuse *= gunSoft; reflectedLight.directSpecular *= gunSoft;
}
` +
    all.slice(at)
  )
}

export function onScreen(
  m: THREE.Material,
  reversed: boolean,
  fine: THREE.Texture | null = null,
  contact?: THREE.IUniform,
): void {
  const before = m.onBeforeCompile.bind(m),
    key = m.customProgramCacheKey.bind(m),
    grain = { value: fine }
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    if (fine) {
      shader.uniforms.gunGrain = grain
      shader.fragmentShader =
        'uniform sampler2D gunGrain;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', GRAIN)
    }
    if (contact) {
      shader.uniforms.gripPads = contact
      shader.fragmentShader =
        PAD_UNIFORM + shader.fragmentShader.replace('#include <opaque_fragment>', SHADOW + '#include <opaque_fragment>')
    }
    shader.uniforms.gunView = uniforms.gunView
    shader.uniforms.gunFill = uniforms.gunFill
    shader.uniforms.gunGloss = uniforms.gunGloss
    shader.uniforms.gunShots = uniforms.gunShots
    shader.vertexShader =
      'uniform float gunView;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n  gl_Position.xy *= gunView;\n  gl_Position.z = ${inFront(reversed)};`,
      )
    shader.fragmentShader =
      'uniform float gunFill, gunGloss, gunShots;\n' +
      softShots(shader.fragmentShader)
        .replace('#include <lights_fragment_end>', FILL + '#include <lights_fragment_end>')
        .replace('#include <lights_pars_begin>', NEAR)
  }
  m.customProgramCacheKey = () => key() + (contact ? '|contact' : '') + (fine ? '|gun|grain' : '|gun')
}

export interface Rig {
  root: THREE.Group
  arm: THREE.Group
  contact: THREE.IUniform<Float32Array>
  readonly model: Model | null
  readonly since: number
  readonly wide: number
  readonly share: number
  use(r: Reach): void
  show(next: Model | null): void
  kick(yaw: number, aimed: number, last?: boolean, more?: number): void
  jolt(blow: Blow, share?: number): void
  strike(at: keyof Hold['blows']): void
  admire(): void
  frame(dt: number, real: number, aimed: number, low: number, now: Now, move: (n: Now, f: Frame) => void): void
  contacts(): void
  seen(out: THREE.Vector3, what: 'muzzle' | 'eject'): boolean
  reset(): void
}

export function createRig(ctx: Ctx, body: () => Body): Rig {
  const root = new THREE.Group(),
    arm = new THREE.Group(),
    glare = createGlare(inFront(ctx.renderer.capabilities.reversedDepthBuffer))
  root.add(arm, glare.mesh)
  root.name = 'gun in hand'
  root.visible = false
  const shadows = handShadows()
  const recoil = createRecoil(),
    cycle = createCycle(recoil)

  let loose = true,
    shotAt = -9
  const swayX = new Spring(3.4, 0.62),
    swayY = new Spring(3.4, 0.62),
    fall = new Spring(3.2, 0.45)

  const drag = new Spring(2.8, 0.45),
    drift = new Spring(3, 0.5)
  let falling = 0

  let ride = 0,
    pushed = 0,
    ridden = 9

  let falls = 0

  let gaze = -1

  let whirl = 0,
    twirled = false
  let model: Model | null = null,
    reach: Reach | null = null,
    run = 0,
    tuck = 0,
    crouch = 0,
    busy = 0,
    time = 0,
    settle = true,
    tick = 1 / 60
  const eye = new THREE.Vector3(),
    look = new THREE.Vector3(),
    tip = new THREE.Vector3(),
    extra = pose(),
    soft = pose(),
    elbow = new THREE.Vector3(),
    unturn = new THREE.Quaternion()
  const HIP = [0, 0, 0, 0, 0, 0]
  const mover: Frame = {
    gun: extra,
    hip: HIP,
    part(name, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const p = model?.parts.get(name)
      if (p) {
        const w = p.want
        w[0] += x
        w[1] += y
        w[2] += z
        w[3] += rx
        w[4] += ry
        w[5] += rz
      }
    },
    hide(name, on) {
      if (name === 'ammo') {
        if (model) model.spent = on
        return
      }
      const p = model?.parts.get(name)
      if (p) p.hidden = on
    },
    hold(hand, name, k, x = 0, y = 0, z = 0) {
      const r = model?.hands.get(hand)?.by.get(name)
      if (r) {
        r.want = k
        r.off.set(x, y, z)
      }
      const s = model?.stiff.get(hand)?.get(name),
        w = model?.parts.get(hand)?.want
      if (s && w) {
        const t = s.to?.want
        w[0] += (s.by.x + x + (t ? t[0] : 0)) * k
        w[1] += (s.by.y + y + (t ? t[1] : 0)) * k
        w[2] += (s.by.z + z + (t ? t[2] : 0)) * k
      }
    },
    open(hand, k) {
      const h = model?.hands.get(hand)
      if (h) h.want = k
    },
    spin(angle) {
      whirl = angle
      twirled = true
    },
    swap(name, other, on) {
      const p = model?.parts.get(name),
        q = model?.parts.get(other)
      if (q) {
        q.hidden = !on
        if (p) p.hidden = on
      }
    },
  }

  function turnMetal() {
    if (!model) return
    const s = Math.sin(whirl),
      c = Math.cos(whirl),
      { y, z } = PIVOT
    model.metal.rotation.x = whirl
    model.metal.position.set(0, y - (y * c - z * s), z - (y * s + z * c))
  }

  function asSeen(node: THREE.Object3D): THREE.Vector3 {
    node.getWorldPosition(tip).applyMatrix4(ctx.camera.matrixWorldInverse)
    tip.x *= uniforms.gunView.value
    tip.y *= uniforms.gunView.value
    return tip
  }

  return {
    root,
    arm,

    contact: shadows.uniform,
    contacts() {
      root.updateMatrixWorld(true)
      shadows.frame(ctx.camera.matrixWorldInverse, !!reach?.root.visible)
    },
    use(r) {
      reach = r
      root.add(r.root)
      shadows.bind(r.arms)
    },
    get model() {
      return model
    },

    get since() {
      return ctx.now - shotAt
    },

    get wide() {
      return uniforms.gunView.value
    },
    show(next) {
      if (model) model.root.visible = false
      model = next
      settle = true
      cycle.clear()
      shotAt = -9
      if (next) {
        ride = pushed = falls = 0
        next.root.visible = true
        recoil.take(next.hold.kick)
      }
    },

    kick(yaw, aimed, last = false, more = 1) {
      if (!model) return

      gaze = -1
      if (whirl) {
        whirl = 0
        turnMetal()
      }
      arm.position.x -= soft.x
      arm.position.y -= soft.y
      arm.position.z -= soft.z
      arm.rotation.x -= soft.rx
      arm.rotation.y -= soft.ry
      arm.rotation.z -= soft.rz
      for (const c in soft) soft[c as keyof Pose] = 0
      loose = ctx.now - shotAt >= APART
      shotAt = ctx.now
      if (ctx.settings.fewerFlashes) return
      aimed = eased(aimed)
      const k = model.hold.kick
      const hard =
          (last ? model.hold.last.kick : 1) * lerp(more, 1, aimed) * (loose ? 1 : FOLLOW) * lerp(1, PULLED, tuck),
        give = lerp(1, 0.55, aimed) * hard,
        rise = lerp(1, k.sights ?? 0.62, aimed) * hard
      recoil.show(k, aimed)
      const { z, y, rx, ry, rz } = recoil
      recoil.fire(k, give, rise, yaw, lerp(1, 0.55, aimed))
      cycle.fire(model.root.name, give * (1 - 0.7 * tuck))

      recoil.ahead(tick, k, aimed)
      arm.position.z += recoil.z - z
      arm.position.y += recoil.y - y
      arm.rotation.x += recoil.rx - rx
      arm.rotation.y += recoil.ry - ry
      arm.rotation.z += recoil.rz - rz
      ride += (1 - ride) * model.hold.ride.take
      ridden = 0
      falls = last ? model.hold.last.after : 0
      glare.fire(model.hold.glare, aimed, model.hold.bell)
    },

    jolt([z, up, roll], share = 1) {
      recoil.jolt(z * share, up * share, roll * share)
    },
    strike(at) {
      if (model) this.jolt(model.hold.blows[at])
    },

    admire() {
      gaze = 0
    },
    reset() {
      gaze = -1
      recoil.anew()
      cycle.clear()
      for (const s of [swayX, swayY, fall]) s.rest()
      run = tuck = crouch = ride = pushed = falls = 0
      ridden = 9
      loose = true
      shotAt = -9
      glare.clear()
    },

    get share() {
      return loose ? 1 : FOLLOW
    },

    frame(dt, real, aimed, low, now, move) {
      const cam = ctx.camera,
        b = body()
      root.position.copy(cam.position)
      root.quaternion.copy(cam.quaternion)
      uniforms.gunView.value =
        Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(GUN_FOV) / 2)
      const turned = b.turned

      aimed = eased(aimed)
      if (!model) {
        turned.yaw = turned.pitch = 0
        return
      }
      time += dt
      if (dt > 0) tick = Math.min(dt, 1 / 30)
      for (const c in extra) extra[c as keyof Pose] = 0
      twirled = false
      for (const p of model.parts.values()) {
        p.want.fill(0)
        p.hidden = false
      }
      model.spent = false
      for (const h of model.hands.values()) {
        h.want = 0
        for (const r of h.reaches) r.want = 0
      }
      mover.aspect = cam.aspect
      now.edgeLock = 0
      now.tuck = tuck
      mover.arms = reach?.knows(model.root.name) ? reach : null
      mover.model = model
      const o = model.hold.hip
      mover.out = model.hold.out
      HIP[0] = o.x
      HIP[1] = o.y
      HIP[2] = o.z
      HIP[3] = o.rx
      HIP[4] = o.ry
      HIP[5] = o.rz
      move(now, mover)

      if (now.cutting && !mover.arms) {
        mover.hide('left', true)
        mover.hide('pinch', true)
      } else if (now.cutting && now.stage === 'in') {
        const loose = model.parts.get('mag') ?? model.parts.get('round') ?? model.parts.get('shell')
        if (loose) loose.hidden = true
      }
      slide(model, now)

      if (!twirled && whirl) {
        const home = whirl > Math.PI ? Math.PI * 2 : 0
        whirl = settle || Math.abs(whirl - home) < 0.02 ? 0 : ease(whirl, home, 26, dt)
      }
      if (gaze >= 0) {
        gaze += dt
        if (gaze > LOOK.long || aimed > 0 || low > 0.5 || now.stage !== 'none' || b.sprinting) gaze = -1
        else {
          const t = smooth(gaze / 0.3) * smooth((LOOK.long - gaze) / 0.35),
            h = LOOK.pose
          for (const c in extra) {
            const k = c as keyof Pose
            extra[k] += h[k] * t
          }
          extra.rz += Math.sin(gaze * 3.4) * 0.12 * t
        }
      }

      const wrist = model.parts.get('right')
      if (wrist) wrist.want[1] -= (model.hold.sink ?? 0) * aimed * (1 - tuck)

      if (ctx.settings.fewerFlashes && now.stage === 'none' && now.mag > 0 && !now.jam && model.root.name !== 'harpoon')
        for (const what of QUICK) {
          const p = model.parts.get(what)
          if (p) p.want.fill(0)
        }
      for (const [name, p] of model.parts) {
        const linked =
          (model.root.name === 'pump' && name !== 'body' && name !== 'left' && name !== 'right') ||
          (model.root.name === 'sidearm' && now.stage !== 'none' && (name === 'mag' || name === 'next'))
        const k =
            settle || linked || QUICK.has(name) || p.hidden || (!p.node.visible && name !== 'left')
              ? 1
              : 1 - Math.exp(-32 * dt),
          v = p.now
        for (let i = 0; i < 6; i++) v[i] += (p.want[i] - v[i]) * k
        p.node.position.set(p.home.x + v[0], p.home.y + v[1], p.home.z + v[2])
        p.node.rotation.set(p.turn.x + v[3], p.turn.y + v[4], p.turn.z + v[5])
        p.node.visible = !p.hidden
      }
      turnMetal()
      model.ammo?.show(!model.spent)

      for (const [name, h] of model.hands) {
        h.press = now.since < (now.held ?? 0) ? 1 : 0
        elbow.copy(name === 'right' ? RIGHT : LEFT)
        for (const r of h.reaches) if (r.elbow) elbow.lerp(r.elbow, r.now)
        elbow.sub(arm.position).applyQuaternion(unturn.copy(arm.quaternion).invert())
        h.frame(
          dt,
          settle || model.parts.get(name)!.hidden,
          elbow,
          smooth((Math.abs(soft.rz) + Math.abs(soft.ry)) * 1.5),
        )
      }
      for (const c in soft) {
        const k = c as keyof Pose
        soft[k] = settle ? extra[k] : ease(soft[k], extra[k], 26, dt)
      }
      const fresh = settle
      settle = false
      const h = model.hold,
        free = 1 - aimed,
        step = Math.max(real, 1e-4),
        heavy = 0.7 + h.length * 0.5

      swayX.step(real, clamp((turned.yaw / step) * 0.012, -0.06, 0.06))
      swayY.step(real, clamp((turned.pitch / step) * 0.012, -0.05, 0.05))
      turned.yaw = turned.pitch = 0

      if (!b.grounded) falling = Math.max(0, -b.velocity.y)
      else {
        if (falling > 1.5) fall.v -= Math.min(falling * 0.22 + falling * falling * 0.002, 3)
        falling = 0
      }
      fall.step(dt, b.grounded ? 0 : clamp(-b.velocity.y * 0.004, -0.022, 0.03))
      drag.v -= b.surge.along * 0.4 * heavy
      drift.v -= b.surge.side * 0.16 * heavy
      b.surge.along = b.surge.side = 0
      drag.step(dt)
      drift.step(dt)
      if (falls > 0 && (falls -= dt) <= 0) {
        falls = 0
        ridden = 9
        recoil.drop()
        this.jolt(h.last.fall, lerp(1, 0.45, aimed))
      }
      cycle.step(now, dt)
      recoil.show(h.kick, aimed)

      ridden += dt
      if (ridden > now.interval * 1.35) ride = ease(ride, 0, 9, dt)
      pushed = ease(pushed, ride, 30, dt)
      run = ease(run, b.sprinting ? 1 : 0, b.sprinting ? 9 : 20, dt)
      crouch = ease(crouch, b.crouch, 10, dt)

      direction(look, b.yaw, b.pitch)
      eye.copy(cam.position)
      const wall = ctx.world.ray(eye, look, h.length + 0.45),
        near = wall ? clamp((h.length + 0.4 - wall.distance) / (h.length * 0.8), 0, 1) : 0

      if (!now.calm || !now.lit) {
        tuck = ease(tuck, near, 12, dt)
        if (!near && tuck < 1e-3) tuck = 0
      }

      const less = ctx.settings.fewerFlashes,
        fill = model.root.name === 'cleaver' ? 0.17 : 1
      uniforms.gunGloss.value = fill * (less ? MATT : lerp(1, DULL, tuck))
      uniforms.gunShots.value = less ? SHOTS.gentle : SHOTS.full

      const stride = b.strideDrawn * Math.PI,
        pace = Math.min(b.pace, 1.6) * lerp(1, 0.045, aimed)

      const foot = Math.abs(Math.sin(stride - 0.42)),
        thud = 1 + 0.7 * run * free
      const breath = Math.sin(time * 1.7),
        idle = lerp(1, 0.22, aimed)

      const s = model.sight,
        a = aimed * (1 - tuck),
        r = run * free,
        p = arm.position
      p.set(
        lerp(h.hip.x, -s.x, a) + (h.run.x - h.hip.x) * r,
        lerp(h.hip.y, -s.y, a) + (h.run.y - h.hip.y) * r,
        lerp(h.hip.z, -h.eye - s.z, a) + (h.run.z - h.hip.z) * r,
      )
      const over = h.over
      if (over) p.y -= Math.sin(over.tip) * over.at * a

      p.y -= Math.sin(a * Math.PI) * 0.012
      p.x +=
        Math.sin(stride) * 0.0085 * pace +
        swayX.x * 0.34 * heavy * lerp(1, 0.03, a) +
        drift.x * lerp(1, 0.04, a) +
        Math.sin(time * 0.9) * 0.0011 * idle
      p.y +=
        (foot - 1) * 0.0096 * thud * pace -
        swayY.x * 0.3 * heavy * lerp(1, 0.04, a) +
        breath * 0.0014 * idle +
        fall.x * lerp(1, 0.12, a) +
        Math.min(0, -Math.abs(drag.x)) * 0.5 * free -
        crouch * 0.006 * free
      p.z +=
        recoil.z +
        h.ride.back * pushed +
        (tuck * 0.13 * h.length) / 0.4 +
        Math.sin(stride * 2) * 0.003 * pace -
        drag.x * lerp(1, 0.1, a)

      const swing = model.root.name === 'machete' || model.root.name === 'cleaver' ? 0.24 : 1
      const sunk = low ** SINK,
        turn = Math.min(1, low * 2.2) * free * swing
      p.y += recoil.y
      p.y -= sunk * 0.34
      p.z += low * 0.05
      p.y -= tuck * 0.035
      p.x -= turn * 0.03
      p.x += soft.x
      p.y += soft.y
      p.z += soft.z
      arm.rotation.set(
        lerp(h.hip.rx, over?.tip ?? 0, a) +
          (h.run.rx - h.hip.rx) * r +
          recoil.rx +
          h.ride.up * pushed * free +
          swayY.x * lerp(0.9, 0.04, a) -
          sunk * 0.6 +
          tuck * 0.62 +
          breath * 0.0022 * idle +
          (foot - 0.6) * 0.014 * thud * pace +
          (fall.x * 1.2 - drag.x * 0.9) * free +
          soft.rx,
        lerp(h.hip.ry, 0, a) +
          (h.run.ry - h.hip.ry) * r +
          recoil.ry -
          swayX.x * lerp(1.1, 0.04, a) +
          Math.sin(stride) * 0.011 * pace +
          turn * 0.72 +
          soft.ry,
        lerp(h.hip.rz, 0, a) +
          (h.run.rz - h.hip.rz) * r +
          recoil.rz -
          swayX.x * lerp(1.6, 0.08, a) -
          drift.x * 2.2 * free +
          Math.sin(stride) * 0.017 * pace +
          crouch * 0.05 * free +
          tuck * 0.12 +
          turn * 0.2 +
          soft.rz,
      )

      if (now.edgeLock) {
        const hold = now.edgeLock
        p.set(lerp(p.x, h.hip.x, hold), lerp(p.y, h.hip.y, hold), lerp(p.z, h.hip.z, hold))
        arm.rotation.set(arm.rotation.x * (1 - hold), arm.rotation.y * (1 - hold), arm.rotation.z * (1 - hold))
      }

      const work = now.stage === 'none' && h.out !== undefined ? 0 : 1
      busy = fresh ? work : ease(busy, work, 9, dt)
      if (reach)
        for (const side of SIDES) {
          const x = SHOULDERS.hip[side],
            y = SHOULDERS.aim[side],
            z = SHOULDERS.work[side],
            arm = reach.arms[side],
            out = lerp(ELBOWS.hold, ELBOWS.work, busy)
          arm.shoulder.set(
            lerp(lerp(x[0], y[0], a), z[0], busy),
            lerp(lerp(x[1], y[1], a), z[1], busy),
            lerp(lerp(x[2], y[2], a), z[2], busy),
          )
          arm.pole.set(side === 'left' ? -out : out, -1, 0).normalize()
        }
      if (reach) {
        reach.pull = now.since < (now.held ?? 0) ? 1 : fresh ? 0 : ease(reach.pull, 0, 22, dt)
        reach.frame(dt, model.root.name, model, arm, fresh, sunk * 0.34)
      }
      this.contacts()
      glare.frame(dt, asSeen(model.muzzle), uniforms.gunView.value)
    },

    seen(out, what) {
      const node = model?.[what]
      if (!node || !root.visible) return false
      root.updateMatrixWorld(true)
      out.copy(asSeen(node)).applyMatrix4(ctx.camera.matrixWorld)
      return true
    },
  }
}
