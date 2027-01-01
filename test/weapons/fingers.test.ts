// Fingers that move, on the hands and the guns that are in the game.
import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { STEP, type Ctx, type WeaponId } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { grip, weigh, type Joints, type Limb } from '../../src/weapons/fingers.ts'
import { CARRY, GRIPS } from '../../src/weapons/grips.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { loadModels } from '../../src/weapons/models.ts'
import { assemble, type Model } from '../../src/weapons/rig.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'
import { every, gltf } from './files.ts'

const IDS = Object.keys(GUNS) as WeaponId[],
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  FAR = V(-0.4, -0.5, 0.3)
const models = new Map<WeaponId, Model>()
beforeAll(async () => {
  const made = await loadModels({ renderer: { capabilities: {} }, assets: { gltf: every } } as unknown as Ctx, IDS)
  for (const id of IDS) models.set(id, assemble(made.gun(id), HOLDS[id]!))
})
const hands = () =>
  [...models].flatMap(([id, m]) =>
    [...m.hands].map(([name, h]) => ({ id, name, h, carry: CARRY[id]?.[name as 'left'] })),
  )
/** How far the bones move the corners of the hand from where they were baked, the worst of them. */
function bent(h: Limb) {
  const p = V(),
    q = V()
  let far = 0
  for (const b of h.bones)
    for (const by of [
      [0, 0, 0],
      [0.05, 0.02, 0.05],
    ])
      far = Math.max(
        far,
        q
          .copy(p.set(by[0], by[1], by[2]))
          .applyMatrix4(b.matrixWorld)
          .distanceTo(p),
      )
  return far
}
/** Where the tip of a finger is, in the space of the gun: `f` 0 to 3 from the first to the little one, 4 the thumb. */
function tip(h: Limb, f: number, joints: Joints) {
  return V(...joints.chains[f][3])
    .sub(V(...joints.at))
    .applyMatrix4(h.bones[3 + f * 3].matrixWorld)
    .applyQuaternion(h.node.quaternion)
    .add(h.node.position)
}

/** The faces of a part, in the space of the gun. */
function solid(root: THREE.Object3D, name: string): THREE.Triangle[] {
  const out: THREE.Triangle[] = [],
    part = root.getObjectByName(name)!
  root.updateWorldMatrix(true, true)
  const back = root.matrixWorld.clone().invert()
  part.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const p = o.geometry.getAttribute('position'),
      n = o.geometry.getIndex()!,
      by = back.clone().multiply(o.matrixWorld)
    for (let i = 0; i < n.count; i += 3)
      out.push(
        new THREE.Triangle(
          ...([0, 1, 2].map(k =>
            V()
              .fromBufferAttribute(p, n.getX(i + k))
              .applyMatrix4(by),
          ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]),
        ),
      )
  })
  return out
}
/** How far a point is from it, below 0 inside. */
function off(thing: THREE.Triangle[], p: THREE.Vector3) {
  const c = V(),
    n = V()
  let best = Infinity,
    side = 0
  for (const t of thing) {
    const d = t.closestPointToPoint(p, c).distanceTo(p)
    if (d < best - 1e-7) {
      best = d
      side = t.getNormal(n).dot(c.sub(p))
    }
  }
  return side > 0 ? -best : best
}

describe('a hand', () => {
  it('has fingers on every gun, and is what was baked as long as it holds the gun', () => {
    expect(
      hands()
        .map(x => `${x.id} ${x.name}`)
        .sort(),
    ).toEqual([...IDS.flatMap(id => [`${id} left`, `${id} right`]), 'lever pinch', 'pump pinch'].sort())
    for (const { id, name, h, carry } of hands()) {
      const at = h.node.position.clone(),
        turn = h.node.quaternion.clone()
      h.press = 1
      h.frame(STEP, true, FAR, 0)
      if (!carry) expect(bent(h), `${id} ${name}`).toBeLessThan(1e-6)
      expect(h.node.position.distanceTo(at)).toBe(0)
      expect(h.node.quaternion.angleTo(turn)).toBeLessThan(1e-7)
      // Without the finger on the trigger, that one alone is a little ahead of it.
      h.press = 0
      h.frame(STEP, true, FAR, 0)
      if (carry) continue
      h.bones.forEach((b, i) => {
        const off = b.matrixWorld.elements.reduce((s, v, k) => s + Math.abs(v - (k % 5 ? 0 : 1)), 0)
        if (name === 'right' && i >= 1 && i <= 3) expect(off, `${id} ${i}`).toBeGreaterThan(0.01)
        else expect(off, `${id} ${name} ${i}`).toBeLessThan(1e-6)
      })
    }
  })
  it('hangs every corner on bones that add up to one, and none of it on two fingers', async () => {
    const { scene } = await every('weapons/hands.glb'),
      on = new Map<string, Set<number>>()
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      let n: THREE.Object3D = o
      while (!n.userData.joints && n.parent) n = n.parent
      const j = n.userData.joints as Joints | undefined
      expect(j, n.name).toBeDefined()
      const { index, weight } = weigh(o.geometry.getAttribute('position'), j!)
      let odd = 0,
        two = 0
      const used = on.get(n.name) ?? new Set<number>()
      on.set(n.name, used)
      for (let v = 0; v < index.length; v += 4) {
        let all = 0,
          finger = -1
        for (let i = 0; i < 4; i++) {
          const b = index[v + i],
            w = weight[v + i]
          all += w
          if (!w) continue
          used.add(b)
          if (b > 0 && b < 16) {
            const f = Math.floor((b - 1) / 3)
            if (finger >= 0 && f !== finger) two++
            finger = f
          }
        }
        if (all !== 255) odd++
      }
      expect(odd, n.name).toBe(0)
      expect(two, n.name).toBe(0)
    })
    expect(on.size).toBe(19)
    for (const [name, used] of on) expect(used.size, `${name} hangs on every bone`).toBe(17)
  })
  it('closes around what it takes: the fingers lie on it and not in it', () => {
    // The thing itself. The empty places stand for something, and the thumb that pushes the flare in has its fingers around the barrel.
    const THING: Record<string, string> = { lid: 'cover' }
    // How many fingers lie on it, where it is not three: a flat hand on something round has it in the middle.
    const FEW: Record<string, number> = { slap: 2 }
    for (const { id, name, h } of hands())
      for (const [what, g] of Object.entries(GRIPS[id]?.[name as 'left'] ?? {})) {
        if (what === 'twirl') continue // around nothing but the trigger, see below
        const r = h.by.get(what)!,
          j = h.node.userData.joints as Joints,
          m = models.get(id)!
        expect(r.to, `${id} ${what}: ${g.to}`).not.toBeNull()
        const at = h.node.position.clone(),
          turn = h.node.quaternion.clone()
        r.want = 1
        h.frame(STEP, true, FAR, 0)
        expect(h.node.position.distanceTo(at), `${id} ${what}: the way there`).toBeLessThan(0.42)
        const palm = grip(g.joints)
        expect(
          V(...j.wrist)
            .sub(V(...j.at))
            .applyQuaternion(h.node.quaternion)
            .add(h.node.position)
            .distanceTo(palm.place),
          `${id} ${what}`,
        ).toBeLessThan(1e-6)
        const thing = solid(
            m.root,
            what === 'push' ? 'barrel' : g.to === 'next' ? (id === 'flare' ? 'shell' : 'mag') : (THING[g.to] ?? g.to),
          ),
          far = [0, 1, 2, 3, 4].map(f => off(thing, tip(h, f, j)) * 1000)
        // A tip lies 8 to 10 mm deep in its finger: around 10 it touches. The bolts are drawn with two fingers, and a hand on the foot of a magazine has the grip between.
        const touch = far.filter(d => d < 22).length
        expect(touch, `${id} ${what}: ${far.map(Math.round)}`).toBeGreaterThanOrEqual(FEW[what] ?? 3)
        expect(Math.min(...far), `${id} ${what}: ${far.map(Math.round)}`).toBeGreaterThan(-1.5)
        r.want = 0
        h.node.position.copy(at)
        h.node.quaternion.copy(turn)
        h.frame(STEP, true, FAR, 0)
      }
  })
  it('goes back when it is called off half way, without a jump', () => {
    for (const { id, name, h } of hands())
      for (const r of h.reaches) {
        const home = h.node.position.clone(),
          turn = h.node.quaternion.clone(),
          step = () => {
            h.node.position.copy(home)
            h.node.quaternion.copy(turn)
            h.frame(STEP, false, FAR, 0)
            return h.node.position.clone()
          }
        r.want = 1
        let was = step()
        for (let i = 0; i < 3; i++) was = step()
        const all = was.distanceTo(home)
        expect(all, `${id} ${name}`).toBeGreaterThan(0.005)
        r.want = 0
        const next = step()
        expect(next.distanceTo(home)).toBeLessThan(all)
        expect(next.distanceTo(was), `${id} ${name}`).toBeLessThan(all * 0.5)
        for (let i = 0; i < 40; i++) step()
        expect(h.node.position.distanceTo(home), `${id} ${name}`).toBeLessThan(1e-4)
      }
  })
})

async function play(gun: WeaponId, mag: number, gltf = every) {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6),
    { ctx, keys } = s
  ;(ctx as { assets: unknown }).assets = { gltf }
  const me = (ctx.player = createPlayer(ctx) as Body),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  let stage = 'none',
    fired = 0
  ctx.bus.on('weapon:fire', () => {
    fired++
  })
  ctx.bus.on('weapon:reload', e => {
    stage = e.stage
  })
  const step = () => {
    ctx.now += STEP
    me.step(STEP)
    w.step(STEP)
    me.frame(STEP, 1)
    w.frame(STEP, 1)
    for (const k of ['reload', 'swap', 'melee', 'fire', 'aim'] as const) keys.input.pressed(k)
  }
  if (gun !== 'sidearm') w.give(gun)
  for (let i = 0; i < 120; i++) step()
  const slot = w.slots.find(x => x?.id === gun)!,
    root = ctx.scene.getObjectByName('gun in hand')!.children[0]!.children.find(c => c.name === gun)!
  slot.mag = mag
  return {
    ...s,
    w,
    step,
    slot,
    root,
    get stage() {
      return stage
    },
    get fired() {
      return fired
    },
  }
}
/** Where the hand is in the space of a part of the gun. */
const inside = (hand: THREE.Object3D, part: THREE.Object3D) => {
  hand.updateWorldMatrix(true, false)
  part.updateWorldMatrix(true, false)
  return V().setFromMatrixPosition(hand.matrixWorld).applyMatrix4(part.matrixWorld.clone().invert())
}

describe('a hand in the game', () => {
  // From when to when, in seconds from the start, a thing is in the hand for certain, and whether it comes into sight in it.
  const CARRIED: [WeaponId, string, string][] = [
    ['sidearm', 'mag', 'in'],
    ['carbine', 'mag', 'in'],
    ['smg', 'mag', 'in'],
    ['lmg', 'mag', 'in'],
    ['harpoon', 'round', 'in'],
    ['flare', 'shell', 'in'],
  ]
  for (const [id, thing] of CARRIED)
    it(`carries the ${thing} of the ${id} without a slip`, async () => {
      const p = await play(id, 0),
        r = GUNS[id].feel.reload
      if (r.kind !== 'mag') throw new Error('no magazine')
      const hand = p.root.getObjectByName('left')!,
        part = p.root.getObjectByName(thing)!
      p.keys.tap('reload')
      let t = 0
      const seen: THREE.Vector3[] = []
      // The new one comes from the belt in the first third of 'in', and by then the hand has it.
      for (; t < r.out + (r.in - r.out) * 0.3; t += STEP) {
        p.step()
        if (t > r.out + (r.in - r.out) * 0.1) seen.push(inside(hand, part))
      }
      expect(seen.length).toBeGreaterThan(3)
      for (const s of seen) expect(s.distanceTo(seen[0]), id).toBeLessThan(0.002)
    })
  for (const id of ['carbine', 'smg', 'lmg'] as const)
    it(`draws the bolt of the ${id} with the hand on it, and lets it run home`, async () => {
      const p = await play(id, 0),
        r = GUNS[id].feel.reload
      if (r.kind !== 'mag') throw new Error('no magazine')
      const hand = p.root.getObjectByName('right')!,
        bolt = p.root.getObjectByName('bolt')!,
        home = hand.position.clone()
      p.keys.tap('reload')
      let t = 0,
        most = 0,
        off = 0
      const on: THREE.Vector3[] = []
      for (; t < r.in + r.rack! * 0.8; t += STEP) {
        p.step()
        if (t > r.in + r.rack! * 0.5) {
          on.push(inside(hand, bolt))
          most = Math.max(most, bolt.position.z)
        }
      }
      for (const s of on) expect(s.distanceTo(on[0]), id).toBeLessThan(0.006)
      for (; t < r.in + r.rack! + 0.03; t += STEP) {
        p.step()
        off = Math.max(off, inside(hand, bolt).distanceTo(on[0]))
      }
      expect(most - bolt.position.z, id).toBeGreaterThan(0.05)
      expect(off, id).toBeGreaterThan(0.04)
      for (let i = 0; i < 90; i++) p.step()
      expect(hand.position.distanceTo(home), id).toBeLessThan(0.002)
    })
  it('pulls the trigger in the frame of the shot, and lets it go before the next one', async () => {
    for (const id of IDS) {
      const { stats } = GUNS[id],
        p = await play(id, stats.mag),
        mesh = p.root.getObjectByName('right')!
      let skin: THREE.SkinnedMesh | undefined
      mesh.traverse(o => {
        if (o instanceof THREE.SkinnedMesh) skin ??= o
      })
      const off = () =>
          skin!.skeleton.bones[2].matrixWorld.elements.reduce((s, v, i) => s + Math.abs(v - (i % 5 ? 0 : 1)), 0),
        loose = off()
      expect(loose, id).toBeGreaterThan(0.05)
      p.keys.press('fire')
      const n = p.fired
      for (let i = 0; i < 30 && p.fired === n; i++) p.step()
      expect(p.fired, id).toBe(n + 1)
      expect(off(), id).toBeLessThan(1e-6)
      if (stats.auto) {
        let most = 0
        for (let i = 0; i < 40; i++) {
          p.step()
          most = Math.max(most, off())
        }
        expect(most, `${id} stays on it`).toBeLessThan(1e-6)
        p.keys.clear()
        for (let i = 0; i < 40; i++) p.step()
        expect(off(), id).toBeGreaterThan(loose * 0.95)
      } else {
        p.keys.clear()
        for (let i = 1; i < Math.floor(60 / stats.rpm / STEP); i++) p.step()
        expect(off(), id).toBeGreaterThan(loose * 0.6)
      }
    }
  })
  it('is not missed: without the arms a gun is drawn alone, fires and is loaded', async () => {
    const withoutArms = async (path: string) => {
      if (path === 'weapons/arms.glb') throw new Error('404')
      return gltf(path)
    }
    for (const id of IDS) {
      const p = await play(id, 1, withoutArms)
      let most = 0
      p.root.traverse(o => {
        if (o instanceof THREE.Mesh) most = Math.max(most, (o.geometry as THREE.BufferGeometry).index?.count ?? 0)
      })
      expect(p.ctx.scene.getObjectByName('arms in the game'), id).toBeUndefined()
      expect(most / 3, `${id} is the model and not blocks`).toBeGreaterThan(1000)
      for (const name of ['left', 'right', 'pinch'])
        expect(p.root.getObjectByName(name), `${id} ${name}`).toBeUndefined()
      p.keys.press('fire')
      for (let i = 0; i < 30 && !p.fired; i++) p.step()
      p.keys.clear()
      expect(p.fired, id).toBe(1)
      for (let i = 0; i < 40; i++) p.step()
      p.keys.tap('reload')
      for (let i = 0; i < 900 && p.slot.mag < GUNS[id].stats.mag; i++) p.step()
      expect(p.slot.mag, id).toBe(GUNS[id].stats.mag)
    }
  }, 60000)
  it('a stand-in of blocks goes to the same things, stiff as it is', async () => {
    const { blocks } = await import('../../src/weapons/blocks.ts')
    for (const id of IDS) {
      const m = assemble(blocks(id), HOLDS[id]!)
      expect(m.hands.size).toBe(0)
      for (const [hand, takes] of Object.entries(GRIPS[id] ?? {}))
        for (const what in takes) {
          const s = m.stiff.get(hand)!.get(what)!
          if (takes[what].to && takes[what].to !== 'body') expect(s.to, `${id} ${what}`).toBeDefined()
          expect(s.by.length(), `${id} ${what}`).toBeLessThan(0.45)
        }
    }
  })
})
