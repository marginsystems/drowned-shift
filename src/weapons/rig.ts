// The gun on screen: where it is held and everything that moves it. Nothing in here decides anything; it only follows.
//
// It hangs in the scene in front of the camera, so the lamps of the room light it. Two things are bent in the vertex shader:
// it is drawn in the nearest slice of the depth range, so that no wall can cut into it, and with its own field of view, so that it
// keeps its shape on a wide screen.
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

/** Vertical field of view the gun is drawn with, in degrees. */
export const GUN_FOV = 52
/** Share of the depth range that belongs to the gun. */
const SLICE = 0.06
/** GLSL for the z of what is drawn in it. */
export const inFront = (reversed: boolean) =>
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
/** A look at the gun: how it is turned for it, on top of how it is held, and for how long. */
const LOOK = { pose: pose(-0.05, 0.035, -0.09, 0.2, 0.55, 0.12), long: 1.5 }

/** A blow through the arms, as speeds: back (metres a second), up and roll (radians a second). */
export type Blow = readonly [back: number, up: number, roll: number]
export type Kick = Chain & { sights?: number }
/** How a gun is carried and how it throws. All lengths in metres from the eye, the gun looking along -z. */
export interface Hold {
  hip: Pose
  run: Pose
  /** Eye to the rear sight when aimed. */
  eye: number
  /** What a shot does, see recoil.ts. `sights`: share of the way up that is left with the eye behind the sights. */
  kick: Kick
  /** A burst pushes the gun into the shoulder: how far back and up it is held, and what share of that one shot takes. */
  ride: { back: number; up: number; take: number }
  /** The last round: how much harder it throws, and the blow with which the empty gun falls forward `after` so many seconds. */
  last: { kick: number; after: number; fall: Blow }
  /** What the arms feel of a reload when the old one comes out, when the new one goes in, and when it is ready to fire: the strongest. */
  blows: { out: Blow; in: Blow; ready: Blow }
  /** From the grip to the muzzle. */
  length: number
  /** How wide the light of a shot is, in metres. None: 0. */
  glare: number
  /** Its muzzle is wider than the flame, a bell: the gun hides the middle of it, and the light comes round the rim. */
  bell?: boolean
  /** How far the right hand goes down when aimed, in metres. */
  sink?: number
  /** How much further out the hip is than the place that the reload below the picture was made for, in metres. Only a gun with this has the arms of `SHOULDERS.hip` and `.aim`. */
  out?: number
  /** A gun with nothing but a bead at the front: the eye is a little above the barrel, and the gun is tipped up by so much (radians) about that bead, `at` metres ahead of the grip.
   *  So one looks along the top of it, and not into the back. The bead stays where the shot goes. */
  over?: { tip: number; at: number }
}
const SIDES = ['left', 'right'] as const
/** Where the arms come from, seen from the eye: with the gun at the hip and behind the sights. Nobody sees a shoulder, but it says from where a forearm comes into the picture: from
 *  below and never across it. The left one is well ahead of a real one, or a hand that far out on a long gun would pull it straight. */
export const SHOULDERS = {
  hip: { left: [-0.2, -0.3, -0.14], right: [0.2, -0.36, 0.05] },
  aim: { left: [-0.2, -0.36, -0.06], right: [0.15, -0.5, -0.05] },
  /** In a reload, where a hand goes to the pocket and back, and for a gun without `Hold.out`: further behind, so that a sleeve never ends in the picture. As in arms.ts. */
  work: { left: [-0.2, -0.27, 0.06], right: [0.2, -0.27, 0.06] },
} satisfies Record<string, Record<'left' | 'right', V3>>
/** How far an elbow points out to its side for every metre that it points down. Close to the body while a gun is held, and where the reloads were made for in one. */
const ELBOWS = { hold: 0.35, work: 0.75 }
type V3 = [number, number, number]
export interface Model {
  root: THREE.Object3D
  /** On the line of the sights, at the rear one. */
  sight: THREE.Vector3
  muzzle: THREE.Object3D
  /** Where the empty case comes out. */
  eject: THREE.Object3D | null
  /** What moves, with where it rests and how far from there it is drawn. */
  parts: Map<
    string,
    { node: THREE.Object3D; home: THREE.Vector3; turn: THREE.Euler; now: Offset; want: Offset; hidden: boolean }
  >
  /** All of it but the hands: what turns around the finger. */
  metal: THREE.Group
  /** The cartridges on the magazine, and whether they are to be seen. */
  ammo: Ammo | null
  spent: boolean
  hulls?: ((spent: number) => void) | undefined
  /** The hands whose fingers move. */
  hands: Map<string, Limb>
  /** The stand-ins of blocks.ts have no fingers: how far it is to where the palm lies on what they take, and the part that this goes with. */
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
  // The loose round is a third instance. This lets one hand load without
  // disturbing a live round on the other side, or the two flying empties.
  if (root.name === 'pump') {
    const hinge = metal.getObjectByName('pump'),
      tip = metal.getObjectByName('muzzle')
    if (hinge && tip) hinge.attach(tip)
    const shell = metal.getObjectByName('shell')
    if (shell) {
      // The wrist has its own target once the shells leave the fingers.
      const cast = new THREE.Object3D()
      cast.name = 'cast'
      cast.position.copy(shell.position)
      shell.parent!.add(cast)
      for (const name of ['port', 'starboard']) {
        const copy = shell.clone()
        // Rest position for fitting the paired grasp. Local +Y becomes
        // left across the breech when the round rolls into alignment.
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
  // Places that a hand goes with and nobody sees. The lid, which it does not lift all the way up, and the next round or magazine while the empty one still flies.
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
    // Below the gun only: its own name is its id, and the lever rifle and the shotgun share theirs with the part that moves.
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
/** The elbows of the shooter, from the eye. */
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
/** The first shot throws the gun hardest. The ones that follow it within APART seconds find it still in the shoulder: FOLLOW of the whole kick. A wall
 *  close ahead pulls gun and hands in, and there PULLED of it is left, or the gun would come through the eye. */
const FOLLOW = 0.82,
  PULLED = 0.6
/** Shots that follow each other within so many seconds are a burst.
 *  With the setting for fewer flashes every edge that jumps counts: a gun that swings in front of something darker or lighter flashes as a lamp does,
 *  and more than three flashes in a second are too many (WCAG 2.3.1). How much is too much depends on the room, so there a shot does not move the gun
 *  at all, nor the view: see `kick` here and `shoot` in index.ts. */
export const APART = 0.34
/** The way down and up in a swap: 1 would be even, more keeps the gun longer in sight. */
const SINK = 2.6
/** How far the gun is on its way to the eye, for how far the aim has come. */
const eased = (aimed: number) => 1 - (1 - aimed) ** 2
/** These snap, and so does what nobody sees. Everything else is drawn towards where it should be. */
const QUICK = new Set(['bolt', 'hammer'])

/** What is left of the streaks of the lamp below on a gun that a wall has pulled in all the way. */
const MATT = 0.3,
  DULL = 0.8
/** Where the light of a shot on the gun begins to count for less, see softShots: with fewer flashes, and else. */
const SHOTS = { gentle: 0.01, full: 0.12 }
const uniforms = {
  gunView: { value: 1 },
  gunFill: { value: 1 },
  gunGloss: { value: 1 },
  gunShots: { value: SHOTS.full },
}
/**
 * A soft lamp over the left shoulder for the gun on screen alone, in the colour of the light that reaches it. Worn steel only
 * shows what it reflects, and in a dark room that is nothing: without this the gun is a black shape. It never gets darker than
 * a little below what the eye can still read, and in a bright room it adds next to nothing.
 * Right under a lamp it is the other way round: the gun is far nearer to it than the floor that the eye has got used to, and would burn
 * out to a pale shape that flashes with every kick. So above 0.25 each bit of light adds less, and it never gets more than 0.54. With
 * twice as much the belt of the lmg, bright cases with dark gaps, counted as four flashes in the second in which a reload turns the gun.
 * A wall close ahead pulls the gun in, where it fills much of the picture. There the bright streaks of this lamp with dark gaps between them, as on the ribs
 * of the lmg, flash with the smallest shift. So they go down to DULL there. In front of a wall the lamp would not reach the gun like that anyway.
 * With fewer flashes they are down at MATT everywhere: on a gun that turns with a shot they run along the metal, and next to a bright lamp that was
 * enough to be over the limit.
 */
const FILL = /* glsl */ `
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
/** The lamp of a shot hangs a hand's breadth off the barrel. By the square of the distance every edge would blaze like a neon tube and stay so until the lamp goes out. */
const NEAR = (() => {
  const from = 'max( pow( lightDistance, decayExponent ), 0.01 )',
    all = THREE.ShaderChunk.lights_pars_begin
  if (!all.includes(from)) throw new Error('three.js changed how light fades with distance')
  return all.replace(from, '( pow( lightDistance, decayExponent ) + 1.2 )')
})()
/** The light of a shot or a burning flare on the gun, by a logarithm: in a dark corner it would hit a gun that rattles in its own burst with full force,
 *  and that flashes. It keeps its shades, where a ceiling would leave flat patches. Those lights are the point lights, and three.js adds them up
 *  first: here nothing else is in the sum yet, so that the lamps of the room and the moon stay as they are. */
export function softShots(shader: string) {
  // The world may have put its own loop over the lights in place of the chunk already. It has the same order.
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
    /* glsl */ `{
	float gunShot = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722)), gunSoft = gunShot > 1e-4 ? gunShots * log(1.0 + gunShot / gunShots) / gunShot : 1.0;
	reflectedLight.directDiffuse *= gunSoft; reflectedLight.directSpecular *= gunSoft;
}
` +
    all.slice(at)
  )
}
/** Bends a material for the gun on screen. Keeps what another part put into it, the bounce light above all. `fine`: the grain of paint and metal, see grain.ts. */
export function onScreen(
  m: THREE.Material,
  reversed: boolean,
  fine: THREE.Texture | null = null,
  contact?: THREE.IUniform,
) {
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

export function createRig(ctx: Ctx, body: () => Body) {
  const root = new THREE.Group(),
    arm = new THREE.Group(),
    glare = createGlare(inFront(ctx.renderer.capabilities.reversedDepthBuffer))
  root.add(arm, glare.mesh)
  root.name = 'gun in hand'
  root.visible = false
  const shadows = handShadows()
  const recoil = createRecoil(),
    cycle = createCycle(recoil)
  /** Whether the last shot threw the gun all the way, and when it was. */
  let loose = true,
    shotAt = -9
  const swayX = new Spring(3.4, 0.62),
    swayY = new Spring(3.4, 0.62),
    fall = new Spring(3.2, 0.45)
  // What trails behind the body when it starts, stops or steps aside, and the speed of a fall that has not landed yet.
  const drag = new Spring(2.8, 0.45),
    drift = new Spring(3, 0.5)
  let falling = 0
  // How far a burst has pushed it back, 0..1, how much of that is shown, and the seconds since its last shot.
  let ride = 0,
    pushed = 0,
    ridden = 9
  // Seconds until the empty gun falls forward. 0: it does not.
  let falls = 0
  // Seconds since the hands began to turn the gun for a look at its new ring. Negative: they do not.
  let gaze = -1
  // How far the gun has turned around the finger, and whether the hand still turns it.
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

  /** Turns the gun around the finger in its guard. */
  function turnMetal() {
    if (!model) return
    const s = Math.sin(whirl),
      c = Math.cos(whirl),
      { y, z } = PIVOT
    model.metal.rotation.x = whirl
    model.metal.position.set(0, y - (y * c - z * s), z - (y * s + z * c))
  }

  /** A point of the gun in the space of the camera, where it is seen: the gun has its own field of view, so its own coordinates would miss it. */
  function asSeen(node: THREE.Object3D): THREE.Vector3 {
    node.getWorldPosition(tip).applyMatrix4(ctx.camera.matrixWorldInverse)
    tip.x *= uniforms.gunView.value
    tip.y *= uniforms.gunView.value
    return tip
  }

  return {
    root,
    arm,
    /** The arms that hold the guns they know. */
    contact: shadows.uniform,
    contacts() {
      root.updateMatrixWorld(true)
      shadows.frame(ctx.camera.matrixWorldInverse, !!reach?.root.visible)
    },
    use(r: Reach) {
      reach = r
      root.add(r.root)
      shadows.bind(r.arms)
    },
    get model() {
      return model
    },
    /** Time since this gun fired. Taking out a fresh gun must not work its action for the previous gun's shot. */
    get since() {
      return ctx.now - shotAt
    },
    /** How much wider the world is drawn than the gun: the same place in the picture is a smaller angle for the gun. */
    get wide() {
      return uniforms.gunView.value
    },
    show(next: Model | null) {
      if (model) model.root.visible = false
      model = next
      settle = true
      cycle.clear()
      shotAt = -9
      if (next) {
        ride = pushed = falls = 0
        next.root.visible = true
        recoil.take(next.hold.kick)
      } // all of it is still again before a fast gun fires the next one
    },
    /** A shot. Part of it is there at once, so the frame of the click already shows it. With fewer flashes the gun only comes to its place for it, and
     *  stays there. Of the flame the small one of fx has to do.
     *  @param more how much harder an overhauled gun kicks. Not behind the sights: there it fills the picture, and a burst would flash too often. */
    kick(yaw: number, aimed: number, last = false, more = 1) {
      if (!model) return
      // Turned to its side for a look, tipped for a reload or on its way around the finger, it is in its place again for the shot.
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
      if (ctx.settings.fewerFlashes) return // it counts as a shot, for whoever turns the setting off in a burst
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
      // Whoever asks for the muzzle now gets it where the next frame shows it: the springs will have moved on by one frame.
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
    /** A blow through the arms, for a magazine that goes home or a bolt that slams. */
    jolt([z, up, roll]: Blow, share = 1) {
      recoil.jolt(z * share, up * share, roll * share)
    },
    strike(at: keyof Hold['blows']) {
      if (model) this.jolt(model.hold.blows[at])
    },
    /** Turns the gun to its side for a moment, for a look at it. Whatever else the hands have to do ends that. */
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
    /** How much of its blow the last shot gives to the head: all, or less if it found the gun still in the shoulder. */
    get share() {
      return loose ? 1 : FOLLOW
    },

    /**
     * @param real seconds this picture took, or 0 while time stands still: the player turns as fast in slow motion as ever, and the gun has to keep up
     * @param aimed 0..1 @param low 0..1 how far it is put away
     */
    frame(dt: number, real: number, aimed: number, low: number, now: Now, move: (n: Now, f: Frame) => void) {
      const cam = ctx.camera,
        b = body()
      root.position.copy(cam.position)
      root.quaternion.copy(cam.quaternion)
      uniforms.gunView.value =
        Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(GUN_FOV) / 2)
      const turned = b.turned
      // The way up to the eye is quick at first and has no slow end: the sights are there before the hand has quite come to rest.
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
      // Taking the knife suspends the reload at the start of insertion. The replacement
      // stays in the pocket while the one hand that could carry it is occupied.
      if (now.cutting && !mover.arms) {
        // The stand-ins have a separate knife hand. Their magazine is already below the frame.
        mover.hide('left', true)
        mover.hide('pinch', true)
      } else if (now.cutting && now.stage === 'in') {
        const loose = model.parts.get('mag') ?? model.parts.get('round') ?? model.parts.get('shell')
        if (loose) loose.hidden = true
      }
      slide(model, now)
      // Called off on its way round, it takes the shorter way home.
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
      // Aiming with the cheek on the stock, the eye is right above the wrist: the hand sinks out of the picture.
      const wrist = model.parts.get('right')
      if (wrist) wrist.want[1] -= (model.hold.sink ?? 0) * aimed * (1 - tuck)
      // With fewer flashes bolt and hammer stay where they are. On a pistol the bolt is the whole bright top of the gun, and what is scratched into it
      // flickers even if it moves by 4 mm. Not for a jam, and the bolt of the harpoon gun is where it is for another reason.
      if (ctx.settings.fewerFlashes && now.stage === 'none' && now.mag > 0 && !now.jam && model.root.name !== 'harpoon')
        for (const what of QUICK) {
          const p = model.parts.get(what)
          if (p) p.want.fill(0)
        }
      for (const [name, p] of model.parts) {
        // What comes into sight is there at once. But the left hand was only out of sight, at the round: a shot in the middle of loading sends it back from there.
        // The hinged pair and both rims share one sampled angle. Filtering
        // positions after rotation makes them travel on chords through steel.
        // The fallback glove must track the same curve up to release too.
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
      // What a hand holds is in its place by now, so the hand can be there too.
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

      // It lags behind the turn and swings past it a little.
      swayX.step(real, clamp((turned.yaw / step) * 0.012, -0.06, 0.06))
      swayY.step(real, clamp((turned.pitch / step) * 0.012, -0.05, 0.05))
      turned.yaw = turned.pitch = 0
      // In the air it comes up as the body drops away, and the landing drives it down, the harder the longer the fall.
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
      // Held back for as long as the finger stays on it, then let forward again.
      ridden += dt
      if (ridden > now.interval * 1.35) ride = ease(ride, 0, 9, dt)
      pushed = ease(pushed, ride, 30, dt)
      run = ease(run, b.sprinting ? 1 : 0, b.sprinting ? 9 : 20, dt)
      crouch = ease(crouch, b.crouch, 10, dt)

      // Close to a wall the arms come in and the muzzle goes up. It goes by where the player looks and not by where the recoil has the view: that jumps onto
      // a thin rail and off it again, and the gun would swing in and out with every shot.
      direction(look, b.yaw, b.pitch)
      eye.copy(cam.position)
      const wall = ctx.world.ray(eye, look, h.length + 0.45),
        near = wall ? clamp((h.length + 0.4 - wall.distance) / (h.length * 0.8), 0, 1) : 0
      // With fewer flashes not while a flare lights the room: one that goes off right ahead pushes the player aside, past the post that was in the way, and
      // the gun would swing across the fire into the sights. Its edges flashed more than three times in a second.
      if (!now.calm || !now.lit) {
        tuck = ease(tuck, near, 12, dt)
        if (!near && tuck < 1e-3) tuck = 0
      }
      // The cleaver's broad flat face reflects the entire fill panel. Let the
      // room and lamps supply most of the highlight on that stroke of steel.
      const less = ctx.settings.fewerFlashes,
        fill = model.root.name === 'cleaver' ? 0.17 : 1
      uniforms.gunGloss.value = fill * (less ? MATT : lerp(1, DULL, tuck))
      uniforms.gunShots.value = less ? SHOTS.gentle : SHOTS.full

      const stride = b.strideDrawn * Math.PI,
        pace = Math.min(b.pace, 1.6) * lerp(1, 0.045, aimed)
      // 0 just after a foot has landed, 1 in the middle of the step: the gun goes down with the foot, a little behind the eye.
      const foot = Math.abs(Math.sin(stride - 0.42)),
        thud = 1 + 0.7 * run * free
      const breath = Math.sin(time * 1.7),
        idle = lerp(1, 0.22, aimed)
      // A gun that a wall holds back leaves the eye again: up there one would look at the back of it, and with a long one into it.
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
      // Coming up to the eye it swings in from below instead of sliding along a line.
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
      // Out of sight it is low, and on the way there and back it lies on its side: that is when one sees what it carries there. So most of the way
      // down is at the far end of it, where nobody sees the gun any more.
      // The machete already lies across the wrist. Rolling it like a long gun
      // turns its elbow into view on a wide display when the arm rises.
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
      // The moving edge is also the collider. Fade out the additive stride, wall
      // tuck and look lag while it cuts, before solving fingers and elbows.
      if (now.edgeLock) {
        const hold = now.edgeLock
        p.set(lerp(p.x, h.hip.x, hold), lerp(p.y, h.hip.y, hold), lerp(p.z, h.hip.z, hold))
        arm.rotation.set(arm.rotation.x * (1 - hold), arm.rotation.y * (1 - hold), arm.rotation.z * (1 - hold))
      }
      // A gun that is held where it always was (the harpoon, the flare gun, the knife) keeps the arms it was made with.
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

    /** Where the muzzle or the ejection port is seen, as a point of the world. */
    seen(out: THREE.Vector3, what: 'muzzle' | 'eject'): boolean {
      const node = model?.[what]
      if (!node || !root.visible) return false
      root.updateMatrixWorld(true)
      out.copy(asSeen(node)).applyMatrix4(ctx.camera.matrixWorld)
      return true
    },
  }
}
