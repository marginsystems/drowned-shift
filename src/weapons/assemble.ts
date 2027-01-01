import * as THREE from 'three'
import { ammo, type Ammo } from './ammo.ts'
import { limb, palm, type Joints, type Limb } from './fingers.ts'
import { CARRY, GRIPS } from './grips.ts'
import { FAN } from './gullscare.ts'
import { hulls } from './hulls.ts'
import type { Offset } from './moves.ts'
import type { Chain } from './recoil.ts'

export interface Pose {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
}
export const pose = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Pose => ({ x, y, z, rx, ry, rz })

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
interface PartState {
  node: THREE.Object3D
  home: THREE.Vector3
  turn: THREE.Euler
  now: Offset
  want: Offset
  hidden: boolean
}

export interface Model {
  root: THREE.Object3D

  sight: THREE.Vector3
  muzzle: THREE.Object3D

  eject: THREE.Object3D | null

  parts: Map<string, PartState>

  metal: THREE.Group

  ammo: Ammo | null
  spent: boolean
  hulls?: ((spent: number) => void) | undefined

  hands: Map<string, Limb>

  stiff: Map<string, Map<string, { by: THREE.Vector3; to: { want: Offset } | undefined }>>
  hold: Hold
}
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
