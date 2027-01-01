// Rounds that take time to arrive: the harpoon and the flare. Each step looks along the whole way it goes, so no speed takes one
// through a wall or a body. What is seen starts at the muzzle and joins the true line, which starts at the eye, within a moment.
import * as THREE from 'three'
import type { Ctx, ZombieHit } from '../contract.ts'
import type { Shot } from './shot.ts'
import { JOIN, createBreath } from './breath.ts'
import { FAR, damageAt } from './shot.ts'
import type { Gun } from './table.ts'

const MOST = 10
/** Seconds a harpoon stays where it stuck, and that a body is held by it. */
const STAY = 16,
  HOLD = 3.2
/** A body this near to the wall behind it is carried to the wall. */
const CARRY = 3.5
/** Seconds the flare burns on after it went up. */
const BURN = 2.6

interface Round {
  live: 'no' | 'flying' | 'stuck' | 'burning'
  gun: Gun
  at: THREE.Vector3
  before: THREE.Vector3
  v: THREE.Vector3
  aside: THREE.Vector3
  dir: THREE.Vector3
  age: number
  met: number[]
  last: ZombieHit | null
  mesh: THREE.Object3D | null
  shake: number
  /** Seconds it flew, up to where it stuck. */
  flew: number
}
export interface Looks {
  harpoon: () => THREE.Object3D
  flare: () => THREE.Object3D
}

/** How bright a flare burns with fewer flashes. In its red light a red gun that moves is a string of flashes in saturated red, for which the limit is lower. */
const CALM = 0.4
export function createFlight(ctx: Ctx, shot: Shot, looks: Looks) {
  const rounds: Round[] = [],
    ray = new THREE.Vector3(),
    out = new THREE.Vector3(),
    chest = new THREE.Vector3(),
    aim = new THREE.Vector3()
  const root = new THREE.Group()
  root.name = 'rounds in flight'
  // One light, dark between shots. It stands in the scene by itself and is never hidden: one light more or less, and every shader of the
  // room is built again. The rest is hidden in the menu.
  const glow = new THREE.PointLight(0xff6a44, 0, 13, 1.7)
  glow.name = 'flare light'
  // The mist of the last spear. The next one takes longer to load than it hangs.
  const breath = createBreath()
  let misty: Round | null = null
  root.add(breath.mesh)
  const meshes: Record<string, THREE.Object3D[]> = { harpoon: [], flare: [] }

  function mesh(id: string) {
    const free =
      meshes[id].find(m => !m.visible) ??
      (() => {
        const m = looks[id as keyof Looks]()
        m.visible = false
        meshes[id].push(m)
        root.add(m)
        return m
      })()
    free.visible = true
    return free
  }
  function drop(r: Round) {
    r.live = 'no'
    if (r.mesh) r.mesh.visible = false
    r.mesh = null
    r.last = null
  }

  function stick(r: Round, at: THREE.Vector3) {
    r.live = 'stuck'
    r.age = 0
    r.flew += r.at.distanceTo(at) / r.v.length()
    // It trembles, but not right in front of the eye: its thick end fills the picture there, and would flash.
    r.shake = Math.min(1, Math.max(0, (r.flew * r.v.length() - 0.5) / 2.5))
    r.at.copy(at).addScaledVector(r.dir, 0.06)
    r.before.copy(r.at)
  }
  function blow(r: Round, at: THREE.Vector3) {
    const b = r.gun.feel.flight!.blast!,
      player = ctx.player
    r.live = 'burning'
    r.age = 0
    r.at.copy(at)
    r.before.copy(at)
    if (r.mesh) r.mesh.visible = false
    ctx.zombies.blast(at, b.radius, b.damage, r.gun.stats.id)
    ctx.bus.emit('blast', { at: shot.ring().copy(at), radius: b.radius, weapon: r.gun.stats.id })
    const far = chest
      .copy(player.position)
      .setY(player.position.y + 1)
      .distanceTo(at)
    if (far < b.radius * 0.75) player.hurt(b.self * (1 - far / b.radius), shot.ring().copy(at))
    // Hardly at all: the room is bright red for as long as it burns, and each edge that jumps in that light counts as a flash. With fewer of them, not at all.
    if (!ctx.settings.fewerFlashes) player.shake(0.003 * Math.max(0, 1 - far / 16), 0.6)
  }

  function advance(r: Round, dt: number) {
    const f = r.gun.feel.flight!
    r.before.copy(r.at)
    r.age += dt
    r.v.y -= f.drop * dt
    const speed = r.v.length(),
      way = speed * dt
    r.dir.copy(r.v).multiplyScalar(1 / speed)
    const wall = ctx.world.ray(r.at, r.dir, way),
      reach = wall ? wall.distance : way
    for (const hit of ctx.zombies.ray(r.at, r.dir, reach)) {
      if (r.met.includes(hit.id)) continue
      const amount = damageAt(r.gun, hit.part, 0, r.met.length)
      r.met.push(hit.id)
      r.last = hit
      ctx.zombies.damage(hit, amount, {
        weapon: r.gun.stats.id,
        dir: shot.ring().copy(r.dir),
        push: r.gun.feel.push,
        by: 'gun',
      })
      if (f.blast) {
        blow(r, out.copy(hit.point).addScaledVector(r.dir, -0.05))
        return
      }
      if (r.met.length >= r.gun.stats.pierce) {
        ctx.zombies.pin?.(hit.id, shot.ring().copy(hit.point), HOLD)
        stick(r, hit.point)
        return
      }
    }
    if (wall) {
      ctx.bus.emit('weapon:impact', {
        point: shot.ring().copy(wall.point),
        normal: shot.ring().copy(wall.normal),
        surface: wall.surface,
        weapon: r.gun.stats.id,
      })
      if (f.blast) {
        blow(r, out.copy(wall.point).addScaledVector(wall.normal, 0.08))
        return
      }
      // The last one it went through goes along to the wall, when that is near.
      if (r.last && r.last.point.distanceTo(wall.point) < CARRY)
        ctx.zombies.pin?.(r.last.id, shot.ring().copy(wall.point).addScaledVector(wall.normal, 0.22), HOLD)
      stick(r, wall.point)
      return
    }
    r.at.addScaledVector(r.v, dt)
    r.flew += dt
    if (r.age > 4) drop(r)
  }

  return {
    root,
    glow,
    rounds,
    launch(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3, cone: number, muzzle: THREE.Vector3, aimed = 0) {
      let r = rounds.find(o => o.live === 'no')
      if (!r && rounds.length < MOST)
        rounds.push(
          (r = {
            live: 'no',
            gun,
            at: new THREE.Vector3(),
            before: new THREE.Vector3(),
            v: new THREE.Vector3(),
            aside: new THREE.Vector3(),
            dir: new THREE.Vector3(),
            age: 0,
            met: [],
            last: null,
            mesh: null,
            shake: 0,
            flew: 0,
          }),
        )
      if (!r) {
        r = rounds[0]
        for (const o of rounds) if (o.live !== 'flying' && (r.live === 'flying' || o.age > r.age)) r = o
        drop(r)
      }
      shot.bend(ray, dir, cone, Math.sqrt(ctx.random()), ctx.random())
      r.live = 'flying'
      r.gun = gun
      r.age = 0
      r.met.length = 0
      r.last = null
      r.shake = 0
      r.flew = 0
      r.at.copy(origin)
      r.before.copy(origin)
      r.dir.copy(ray)
      r.v.copy(ray).multiplyScalar(gun.feel.flight!.speed)
      r.aside.subVectors(muzzle, origin)
      r.mesh = mesh(gun.stats.id)
      if (misty === r) {
        breath.clear()
        misty = null
      }
      if (!gun.feel.flight!.blast) {
        misty = r
        breath.fire(ctx.now, origin, r.v, r.aside, gun.feel.flight!.drop, aimed)
      }
    },
    clear() {
      for (const r of rounds) drop(r)
      glow.intensity = 0
      breath.clear()
      misty = null
    },
    step(dt: number) {
      for (const r of rounds) {
        if (r.live === 'flying') advance(r, dt)
        else if (r.live === 'stuck') {
          r.age += dt
          r.before.copy(r.at)
          r.shake *= Math.exp(-dt * 5)
          if (r.age > STAY) drop(r)
        } else if (r.live === 'burning') {
          r.age += dt
          r.before.copy(r.at)
          if (r.age > BURN) drop(r)
        }
      }
    },
    /** @param now simulation time of this picture. */
    frame(now: number, alpha: number) {
      let power = 0
      const calm = ctx.settings.fewerFlashes
      for (const r of rounds) {
        if (r.live === 'no') continue
        out.lerpVectors(r.before, r.at, alpha)
        if (r.live === 'flying') out.addScaledVector(r.aside, Math.exp(-(r.age - (1 - alpha) / 60) * JOIN))
        if (r.mesh && r.live !== 'burning') {
          r.mesh.position.copy(out)
          r.mesh.lookAt(aim.copy(out).add(r.dir))
          if (r.live === 'stuck') {
            r.mesh.rotateX(Math.sin(r.age * 95) * 0.05 * r.shake)
            r.mesh.rotateY(Math.sin(r.age * 81 + 1) * 0.04 * r.shake)
            const s = r.age > STAY - 0.5 ? Math.max(0.001, (STAY - r.age) * 2) : 1
            r.mesh.scale.setScalar(s)
          } else r.mesh.scale.setScalar(1)
        }
        if (r.gun.feel.flight!.blast) {
          // It spits rather than shines: two waves that never meet. With fewer flashes it burns quietly, and where it hits it only burns out.
          const spit = calm ? CALM : 0.82 + 0.1 * Math.sin(now * 47) + 0.08 * Math.sin(now * 31 + 1)
          const p =
            r.live === 'flying' ? 16 * spit : (r.age < 0.09 && !calm ? 95 : 22 * (1 - r.age / BURN) ** 1.5) * spit
          if (p > power) {
            power = p
            glow.position.copy(out).y += r.live === 'burning' ? 0.25 : 0
          }
        }
      }
      glow.intensity = power
      if (misty)
        breath.frame(
          now,
          ctx.camera.position,
          misty.live === 'flying' ? Math.max(0, misty.flew - (1 - alpha) / 60) : misty.flew,
          misty.live !== 'flying',
        )
    },
    /** Out of every picture and built before the first shot. */
    warm() {
      ctx.world.light(breath.mesh)
      for (const id of Object.keys(meshes)) mesh(id).visible = false
    },
  }
}
export { FAR }
