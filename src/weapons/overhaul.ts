// A gun that has been overhauled: what it does more, and how one sees it. A ring of brass round it for each level, and steel that
// has been cleaned and oiled. What the hands have learned about it stays true: the path of the aim, the rate, the spread and the reload.
import * as THREE from 'three'
import type { WeaponId } from '../contract.ts'
import { ARMS } from './blades.ts'
import type { Gun } from './table.ts'

/** Rings there are, and how much more of a blow a gun of this level gives to the hand: a fifth with all of them. */
export const RINGS = 3,
  heft = (level = 0) => 1 + (Math.min(level, RINGS) * 0.2) / RINGS
/** What is left of the roughness and of the light of the surface with each level. */
const OILED = 0.86,
  DARKER = 0.95

/** The part a ring sits on, the middle of the section there, half its width and height, how square it is (2: round), and where the rings are, from the first towards the muzzle: on the back half of the gun, for that is what one sees from the hip. */
interface Place {
  on: string
  y: number
  rx: number
  ry: number
  square: number
  from: number
  step: number
  wide: number
}
const place = (
  on: string,
  y: number,
  rx: number,
  ry: number,
  square: number,
  from: number,
  step = 0.0165,
  wide = 0.0105,
): Place => ({ on, y, rx, ry, square, from, step, wide })
export const PLACES: Record<string, Place> = {
  sidearm: place('body', 0.026, 0.0081, 0.0081, 2, -0.109, 0.0115, 0.006),
  pump: place('pump', 0.03, 0.0253, 0.0176, 2.7, -0.234, 0.019, 0.008),
  carbine: place('body', 0.0118, 0.0194, 0.0337, 2.4, -0.146),
  smg: place('body', 0.022, 0.021, 0.021, 2, -0.148),
  lever: place('body', 0.0186, 0.0199, 0.0304, 2.2, -0.2275),
  lmg: place('body', 0.02, 0.0264, 0.0264, 2, -0.246, 0.024, 0.012),
  harpoon: place('body', 0.028, 0.0228, 0.0228, 2, -0.2),
  flare: place('barrel', 0.028, 0.0224, 0.0224, 2, -0.114),
}

/** The gun with `damage` times the force it came with, and a little more of a blow in the hand for each level. Everything else is the same gun. */
export function overhauled(id: WeaponId, damage: number, level: number): Gun {
  const { stats, feel } = ARMS[id],
    more = heft(level),
    { flight } = feel
  return {
    stats: { ...stats, damage: stats.damage * damage },
    feel: {
      ...feel,
      shake: feel.shake * more,
      punch: feel.punch * more,
      tilt: feel.tilt * more,
      heat: Math.min(1, feel.heat * more),
      bite: { ...feel.bite, punch: feel.bite.punch * more },
      flight: flight?.blast ? { ...flight, blast: { ...flight.blast, damage: flight.blast.damage * damage } } : flight,
    },
  }
}

/** A band that fits round a section, rounded outside, so that a line of light runs along it. */
function band({ rx, ry, square, wide }: Place) {
  const ROUND = 40,
    ACROSS = 6,
    thick = 0.0021,
    at: number[] = [],
    index: number[] = [],
    bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square)
  for (let k = 0; k <= ACROSS; k++)
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * Math.PI * 2,
        b = (k / ACROSS - 0.5) * Math.PI,
        out = Math.cos(b) * thick - 0.0003,
        n = k * (ROUND + 1) + i
      at.push(bend(Math.cos(a)) * (rx + out), bend(Math.sin(a)) * (ry + out), (Math.sin(b) * wide) / 2)
      if (k < ACROSS && i < ROUND) index.push(n, n + 1, n + ROUND + 1, n + 1, n + ROUND + 2, n + ROUND + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Puts the rings on a gun, out of sight, and gives back what shows as many as a level has. */
export function rings(id: WeaponId, root: THREE.Object3D): (level: number) => void {
  const p = PLACES[id]
  if (!p) return () => {}
  // The stand-ins of blocks.ts have no such part: there the ring goes on the whole gun.
  // The name of the hinged assembly also names the whole gun.
  const on = root.children.map(c => c.getObjectByName(p.on)).find(Boolean) ?? root
  // Old, dark brass. On the Tallyman the rings run back and forth with the slide, and new brass flashed with each shot where a wall holds the gun close to the eye.
  const shape = band(p),
    brass = new THREE.MeshStandardMaterial({ color: 0x755a2e, metalness: 1, roughness: 0.3 })
  brass.name = 'brass ring'
  const all = Array.from({ length: RINGS }, (_, i) => {
    const m = new THREE.Mesh(shape, brass)
    m.name = 'ring'
    m.position.set(0, p.y, p.from - i * p.step).sub(on.position)
    m.visible = false
    on.add(m)
    return m
  })
  const metal = new Map<THREE.MeshStandardMaterial, { rough: number; color: THREE.Color }>()
  return level => {
    const n = Math.min(level, RINGS)
    if (!metal.size)
      for (const c of root.children)
        if (!HANDS.has(c.name))
          c.traverse(o => {
            const m = o instanceof THREE.Mesh ? (o.material as THREE.MeshStandardMaterial) : null
            if (m && m.name !== brass.name && !metal.has(m))
              metal.set(m, { rough: m.roughness, color: m.color.clone() })
          })
    all.forEach((r, i) => {
      r.visible = i < n
    })
    for (const [m, was] of metal) {
      m.roughness = was.rough * OILED ** n
      m.color.copy(was.color).multiplyScalar(DARKER ** n)
    }
  }
}
const HANDS = new Set(['left', 'right', 'pinch', 'hand'])
