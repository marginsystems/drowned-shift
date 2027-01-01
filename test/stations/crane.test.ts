import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { CRANE, crateWay, flap, hookWay, knock } from '../../src/stations/crane.ts'
import { createStations } from '../../src/stations/index.ts'
import { grade, NET, parade, sitUp, TEASE } from '../../src/stations/salvage.ts'
import { ribbon } from '../../src/stations/build.ts'
import { readShapes } from '../../src/stations/sculpt.ts'
import { createFake } from './fake.ts'
import { dice, hall } from './hall.ts'

const fake = createFake(),
  stations = createStations(fake.ctx)
fake.ctx.stations = stations
const scene = fake.ctx.scene,
  find = (name: string) => scene.getObjectByName(name)!
function start(paid = 900) {
  fake.clear()
  stations.reset()
  fake.ctx.bus.emit('buy', { kind: 'crate', id: 'crate-1', cost: paid, at: new THREE.Vector3() })
  return stations.crane!
}
const run = (seconds: number, each?: () => void) => {
  for (let i = Math.round(seconds / STEP); i--;) {
    fake.run(stations, STEP)
    each?.()
  }
}
const LONG = { lift: 2.4, roll: 3.2, offer: 10, taken: 1.6, sunk: 1.6, move: 4 } as const
const play = (stage: keyof typeof LONG, weapon?: WeaponId, each?: () => void) => {
  fake.crate(stage, {
    weapon,
    seconds: LONG[stage],
    at: stage === 'move' ? fake.ctx.world.crates[1].position : undefined,
  })
  run(LONG[stage], each)
}
const light = () => {
  const l = find('crane:light') as THREE.PointLight
  return [l.intensity, ...l.position.toArray(), ...l.color.toArray()]
}

describe('a pull of the crane', () => {
  it('teases in the same way whatever is in the crate, until the lid goes over', () => {
    const seen = ([null, 'pump', 'lever', 'carbine'] as const).map(id => {
      const crane = start(),
        out: number[][] = []
      play('lift')
      fake.crate('roll', { weapon: id ?? undefined, seconds: LONG.roll })
      run(LONG.roll * TEASE.over - STEP, () => {
        expect(crane.lid).toBeLessThanOrEqual(CRANE.lever)
        expect(crane.drowned).toBe(false)
        const c = find('crate'),
          l = find('crate-lid'),
          j = find('jacks')
        out.push([
          crane.lid,
          crane.glow,
          crane.lamp,
          l.rotation.x,
          j.position.y,
          ...c.parent!.position.toArray(),
          c.parent!.rotation.z,
          ...light(),
          find('weed').visible ? 1 : 0,
        ])
      })
      expect(crane.lid).toBe(CRANE.lever)
      run(0.7)
      expect(crane.lid).toBeGreaterThan(0.9)
      return out
    })
    expect(seen[0].length).toBeGreaterThan(50)
    for (const s of seen) expect(s).toEqual(seen[0])
  })
  it('knocks three times from inside, and is still again before the lid goes over', () => {
    for (const k of TEASE.knocks) {
      let most = 0
      for (let t = 0; t < 0.1; t += STEP) most = Math.max(most, Math.abs(knock(k * 3.2 + t, 3.2)))
      expect(most).toBeGreaterThan(0.4)
    }
    expect(knock(0, 3.2)).toBe(0)
    expect(Math.abs(knock(TEASE.over * 3.2 + 0.2, 3.2))).toBe(0)
  })
  it('brings up a few finds, each slower than the one before, and then the one that stays', () => {
    let last = -1,
      from = 0
    const long: number[] = []
    for (let k = 0; k <= 1; k += 0.0005) {
      const { i, u } = parade(k)
      expect(u >= 0 && u <= 1).toBe(true)
      if (i !== last) {
        if (last >= 0) long.push(k - from)
        from = k
        last = i
      }
    }
    expect(long).toHaveLength(TEASE.many)
    for (let i = 1; i < long.length; i++) expect(long[i]).toBeGreaterThan(long[i - 1])
    expect(parade(TEASE.first - 0.01).i).toBe(-1)
    expect(parade(TEASE.last + 0.01).i).toBe(-1)
  })
  it('ends by what the walls sell and what was paid', () => {
    expect([
      grade(fake.ctx, 'carbine', 900),
      grade(fake.ctx, 'smg', 900),
      grade(fake.ctx, 'pump', 900),
      grade(fake.ctx, 'lever', 900),
      grade(fake.ctx, 'pump', 950),
    ]).toEqual(['great', 'good', 'good', 'poor', 'poor'])
    const high = (id: WeaponId) => {
      const crane = start()
      play('lift')
      play('roll', id)
      fake.crate('offer', { weapon: id, seconds: 10 })
      run(1)
      return { grade: crane.grade, glow: crane.glow, y: find('weed').parent!.position.y, weed: find('weed').visible }
    }
    const great = high('carbine'),
      good = high('smg'),
      poor = high('lever')
    expect([great.grade, good.grade, poor.grade]).toEqual(['great', 'good', 'poor'])
    expect([great.weed, good.weed, poor.weed]).toEqual([false, false, true])
    expect(great.y).toBeGreaterThan(good.y + 0.1)
    expect(good.y).toBeGreaterThan(poor.y + 0.1)
    expect(great.glow).toBeGreaterThan(good.glow * 1.4)
    expect(good.glow).toBeGreaterThan(poor.glow * 1.4)
  })
  it('never flickers: each light goes up once and down once, and takes its time', () => {
    for (const id of ['carbine', 'smg', 'lever', undefined] as const) {
      const crane = start()
      run(STEP)
      const was = { glow: crane.glow, lamp: crane.lamp },
        way = { glow: 0, lamp: 0 },
        turns = { glow: 0, lamp: 0 }
      let before = light(),
        jumped = 0
      const look = () => {
        for (const k of ['glow', 'lamp'] as const) {
          const d = crane[k] - was[k]
          expect(Math.abs(d), `${id} ${k}`).toBeLessThanOrEqual(STEP / 0.3)
          if (d && Math.sign(d) !== way[k]) {
            way[k] = Math.sign(d)
            turns[k]++
          }
          was[k] = crane[k]
        }

        const now = light(),
          far = Math.hypot(now[1] - before[1], now[2] - before[2], now[3] - before[3])
        if (far > 0.3) jumped = Math.max(jumped, now[0], before[0])
        before = now
      }
      play('lift', undefined, look)
      play('roll', id, look)
      if (id) {
        play('offer', id, look)
        play('sunk', id, look)
      } else {
        play('sunk', undefined, look)
        fake.crate('move', { seconds: 4, at: fake.ctx.world.crates[1].position })
        run(1.2, look)
      }
      expect(turns.glow, `${id}`).toBeLessThanOrEqual(2)
      expect(turns.lamp, `${id}`).toBeLessThanOrEqual(2)
      expect(jumped, `${id}`).toBeLessThan(0.7)
    }
  })
  it('carries off in a net who was in the crate, over the floor and through the curtain, and only then', () => {
    const crane = start(),
      net = find('net'),
      { hatch } = CRANE,
      a = fake.ctx.world.crates[0],
      b = fake.ctx.world.crates[1]
    play('lift')
    play('roll')
    expect(crane.netted).toBe(false)
    play('sunk')
    expect(crane.crate).toBe(CRANE.dip)
    expect(crane.netted).toBe(false)
    let up = 0,
      away = 0,
      out = 0
    fake.crate('move', { seconds: LONG.move, at: b.position })
    run(7, () => {
      if (!crane.netted) return
      const { x, y } = net.position,
        low = y - NET.long,
        root = find('crane')
      expect(root.position.x).toBe(a.position.x)

      if (low < 0.6) {
        up++
        expect(Math.abs(x - hatch.x) + NET.wide).toBeLessThan(hatch.w / 2)
        expect(find('flap').rotation.z).toBeGreaterThan(1.3)
      } else away++
      if (Math.abs(x - hatch.x) > 0.3) {
        out = Math.min(out, x)
        expect(low).toBeGreaterThan(0.6)
        expect(net.position.y).toBeLessThan(CRANE.rail)
      }
    })
    expect(up).toBeGreaterThan(10)
    expect(away).toBeGreaterThan(60)
    expect(out).toBeLessThan(-3)
    expect([crane.netted, crane.moving, crane.drowned, crane.crate]).toEqual([false, false, false, 0])
    expect(stations.crateAt).toBe(b)

    start()
    play('lift')
    play('roll', 'smg')
    play('offer', 'smg')
    play('sunk', 'smg')
    run(1)
    expect(crane.crate).toBe(0)
    fake.crate('move', { seconds: 4, at: b.position })
    run(1, () => expect(crane.netted).toBe(false))

    start()
    play('lift')
    play('roll')
    play('sunk')
    fake.crate('move', { seconds: 4, at: b.position })
    run(1)
    expect(crane.netted).toBe(true)
    stations.reset()
    expect(crane.netted).toBe(false)
    expect(stations.crateAt).toBe(a)
  })
  it('holds who sits up in the crate: nothing of him goes through the floor or a wall, only over the edge', () => {
    const file = readFileSync('public/stations/sculpt.bin'),
      { p } = readShapes(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)).get('drowned')!,
      { w, h, d } = CRANE.crate,
      one = new THREE.Object3D(),
      v = new THREE.Vector3()
    let out = 0,
      where = ''
    for (let r = 0; r <= 1; r += 0.02) {
      sitUp(one, h, r)
      one.updateMatrix()
      for (let i = 0; i < p.length; i += 3) {
        v.fromArray(p, i).applyMatrix4(one.matrix)
        if (v.y > h - 0.01) continue

        const far = Math.max(
          0.022 - v.y,
          Math.abs(v.x) - w / 2 + 0.022,
          v.z < d / 2 ? Math.abs(v.z) - d / 2 + 0.022 : r < 0.6 ? v.z : 0,
        )
        if (far > out) {
          out = far
          where = `${r.toFixed(2)}: ${v
            .toArray()
            .map(n => n.toFixed(3))
            .join()}`
        }
      }
      if (r === 0) {
        let top = 0
        for (let i = 0; i < p.length; i += 3) top = Math.max(top, v.fromArray(p, i).applyMatrix4(one.matrix).y)
        expect(top, 'lies low').toBeLessThan(h + 0.1)
      }
    }
    expect(out, where).toBeLessThanOrEqual(0)
  })
  it('keeps every find inside the crate until it is over the rim, and hangs the last one on two lines that reach it', () => {
    const { h, w, d } = CRANE.crate,
      box = new THREE.Box3(),
      c = new THREE.Vector3(),
      inner = new THREE.Matrix4()
    for (const id of ['carbine', 'smg', 'lever', 'pump'] as const) {
      start()
      play('lift')
      const load = find('crate').parent!,
        holder = find('weed').parent!,
        lines = load.children.filter(o => o.name === 'line'),
        nooses = holder.children.filter(o => o.name === 'noose')
      expect([lines.length, nooses.length]).toEqual([2, 2])
      let hung = 0
      const look = () => {
        scene.updateMatrixWorld(true)
        inner.copy(load.matrixWorld).invert()
        for (const g of holder.children)
          if (g.visible && !['weed', 'noose'].includes(g.name))
            g.traverse(o => {
              const m = o as THREE.Mesh
              if (!m.isMesh) return
              const at = m.geometry.getAttribute('position')
              box.makeEmpty()
              for (let i = 0; i < at.count; i++) {
                c.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).applyMatrix4(inner)
                if (c.y < h) box.expandByPoint(c)
              }
              if (!box.isEmpty()) {
                expect(Math.max(-box.min.z, box.max.z), `${id} to the front or the back`).toBeLessThan(d / 2 - 0.02)
                expect(Math.max(-box.min.x, box.max.x), `${id} to a side`).toBeLessThan(w / 2 - 0.02)
              }
            })
        const on = lines.filter(l => l.visible)
        expect(nooses.map(n => n.visible)).toEqual(lines.map(l => l.visible))
        if (!on.length) return
        hung++
        for (const [i, l] of lines.entries()) {
          const end = l.localToWorld(new THREE.Vector3(0, -1, 0)),
            loop = nooses[i].localToWorld(new THREE.Vector3(0, 1, 0))
          expect(end.distanceTo(loop), `${id}, line ${i}`).toBeLessThan(0.012)
          expect(l.scale.y, `${id} does not touch the spreader`).toBeGreaterThan(0.1)
        }
      }
      play('roll', id, look)
      play('offer', id, look)
      expect(hung, id).toBeGreaterThan(500)
      fake.crate('taken', { weapon: id, seconds: 1.6 })
      run(0.1)
      expect([...lines, ...nooses].some(o => o.visible)).toBe(false)
    }
  })
  it('lets a hand come over the rim before anybody sits up, only for somebody drowned, and it is gone before the lid is shut', () => {
    const hand = () => find('crate-hand').visible
    start()
    play('lift', undefined, () => expect(hand()).toBe(false))
    play('roll', 'smg', () => expect(hand()).toBe(false))
    const crane = start()
    let first = 0,
      shut = 0
    play('lift')
    fake.crate('roll', { seconds: LONG.roll })
    const began = fake.ctx.now,
      low = new THREE.Vector3()
    let sits = 0
    run(LONG.roll, () => {
      if (hand()) first ||= fake.ctx.now
      const one = find('drowned')
      if (one.visible) {
        if (!low.lengthSq()) low.copy(one.position)
        else if (!sits && one.position.distanceTo(low) > 0.004) sits = fake.ctx.now
      }
    })
    expect(first).toBeGreaterThan(0)
    expect(hand()).toBe(true)
    expect(sits, 'the hand comes first').toBeGreaterThan(first)

    expect((sits - began) / LONG.roll).toBeGreaterThan(TEASE.sits - 0.01)
    expect((sits - began) / LONG.roll).toBeLessThan(TEASE.sits + 0.05)
    expect(TEASE.sits).toBe(0.46)
    fake.crate('sunk', { seconds: 1.6 })
    run(1.6, () => {
      if (hand()) expect(crane.lid).toBeGreaterThan(0.4)
      else shut++
    })
    expect(shut).toBeGreaterThan(60)
  })
  it('shows water only while the crate is out of the sea, and none of it when nothing goes on', () => {
    const power = () => stations.crane!.water
    start()
    run(1)
    expect(power()).toBe(0)
    play('lift')
    expect(power()).toBeGreaterThan(0)
    play('roll', 'smg')
    expect(power()).toBeGreaterThan(0.5)
    play('offer', 'smg')
    fake.crate('sunk', { weapon: 'smg', seconds: 1.6 })
    run(12)
    expect(power()).toBe(0)
    start()
    play('lift')
    play('roll', 'smg')
    stations.reset()
    run(STEP)
    expect(power()).toBe(0)
  })
  it('does not wait for a move that never comes', () => {
    const crane = start()
    play('lift')
    play('roll')
    play('sunk')
    expect(crane.crate).toBe(CRANE.dip)
    run(3)
    expect(crane.crate).toBe(0)
  })
})

it('weed looks the way that its light falls on it', () => {
  const V = (a: readonly number[], i: number) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]),
    {
      p,
      n,
      i: ix,
    } = ribbon(
      [
        [0, 1, 0],
        [0.02, 0.6, 0.01],
        [-0.01, 0.3, 0],
        [0, 0, 0],
      ],
      0.03,
      [0, 0, 1],
    )
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = ix.slice(t, t + 3),
      out = V(p, b)
        .sub(V(p, a))
        .cross(V(p, c).sub(V(p, a)))
    expect(out.dot(V(n, a)), `face ${t / 3}`).toBeGreaterThan(0)
  }
})

describe('the salvage crane', () => {
  it('opens the hatch before anything goes through it, and never jumps on its way', () => {
    const { hatch, crate, dip, rest, spread, hook } = CRANE
    let y0 = rest,
      x0 = crateWay(0).x,
      a0 = 0
    for (let s = 0; s <= 1; s += 0.001) {
      const a = flap(s),
        y = hookWay(s, rest),
        { x, y: low } = crateWay(s),
        half = hatch.w / 2

      if (y - 0.08 < half * Math.sin(a) && s < dip)
        expect(half * (1 - Math.cos(a)), `hook at ${s}`).toBeGreaterThan(0.07)
      if (y < 0) expect(a, `open at ${s}`).toBeGreaterThan(Math.PI / 2)
      if (s >= dip) expect(a).toBe(1.72)
      if (low < half)
        expect(
          Math.abs(x - hatch.x) + crate.w / 2 + 0.05 < half || x - hatch.x > half + crate.w / 2 + 0.1,
          `crate at ${s}`,
        ).toBe(true)
      expect(Math.abs(y - y0), `hook moves at ${s}`).toBeLessThan(0.02)
      expect(Math.abs(x - x0)).toBeLessThan(0.02)
      expect(a - a0).toBeLessThan(0.03)
      y0 = y
      x0 = x
      a0 = a
    }

    expect(crateWay(dip).y + crate.h + spread + hook + 0.06).toBeLessThan(0)
    expect(flap(0)).toBe(0)
    expect(rest - 0.06).toBeGreaterThan(hatch.w / 2)
  })
  it('hangs straight while it is in the hatch, however it swung before', () => {
    const { fake, stations, run } = hall(),
      hook = fake.ctx.scene.getObjectByName('hook')!,
      { hatch } = CRANE
    let far = 0,
      seen = 0
    for (const [stage, seconds] of [
      ['lift', 2.4],
      ['roll', 3.2],
      ['taken', 3.4],
      ['lift', 1.2],
      ['sunk', 2.6],
    ] as const) {
      fake.crate(stage, { seconds })
      for (let t = 0; t < seconds; t += STEP) {
        run(STEP)
        if (hook.position.y < 0.5) {
          seen++
          far = Math.max(far, Math.abs(hook.position.x - hatch.x))
        }
      }
    }
    expect(stations.crane!.crate).toBe(0)
    expect(seen).toBeGreaterThan(60)
    expect(far).toBeLessThan(0.12)
  })
  it('lands the crate in the time rules gives, opens it and leaves one weapon', () => {
    const { fake, stations, run } = hall(),
      crane = stations.crane!
    fake.crate('lift', { seconds: 3 })
    run(3)
    expect(crane.crate).toBe(1)
    expect(crane.lid).toBe(0)
    fake.crate('roll', { weapon: 'lever', seconds: 3 })
    run(3)
    expect(crane.lid).toBe(1)
    fake.crate('offer', { weapon: 'lever', seconds: 8 })
    run(1)
    expect(crane.shown).toBe('lever')
    expect(crane.drowned).toBe(false)
    fake.crate('taken', { weapon: 'lever' })
    run(STEP)
    expect(crane.shown).toBeNull()
    run(4)
    expect(crane.crate).toBe(0)
    expect(crane.lid).toBe(0)
  })
  it('shows somebody drowned, sinks the crate and moves to the spot rules names', () => {
    const { fake, stations, run } = hall(),
      crane = stations.crane!,
      [a, b] = fake.ctx.world.crates
    expect(stations.crateAt).toBe(a)
    fake.crate('lift', { seconds: 3 })
    run(3)
    fake.crate('roll', { seconds: 3 })
    run(2)
    expect(crane.drowned).toBe(true)
    expect(crane.shown).toBeNull()
    fake.crate('sunk', { seconds: 2.5 })
    run(2.5)
    fake.crate('move', { seconds: 5, at: b.position })
    expect(stations.crateAt).toBe(b)
    run(8)
    expect(crane.moving).toBe(false)
    expect(crane.drowned).toBe(false)
    expect(stations.crateAt).toBe(b)
    expect(fake.ctx.scene.getObjectByName('crane')!.position.x).toBe(b.position.x)
  })
  it('gets to where rules is, whatever order the stages come in', () => {
    const stages = ['lift', 'roll', 'offer', 'taken', 'sunk', 'move'] as const
    const { fake, stations, quick: run } = hall(),
      crane = stations.crane!,
      spots = fake.ctx.world.crates
    for (let seed = 1; seed <= 15; seed++) {
      const roll = dice(seed)
      for (let i = 0; i < 14; i++) {
        const stage = stages[Math.floor(roll() * 6)]
        fake.crate(stage, {
          weapon: roll() < 0.7 ? 'smg' : undefined,
          seconds: 0.3 + roll() * 4,
          at: spots[Math.floor(roll() * 2)].position,
        })
        run(roll() * 2.5)
      }
      fake.crate('taken', { weapon: 'smg' })
      run(9)
      expect([crane.crate, crane.lid, crane.shown, crane.drowned, crane.moving], `seed ${seed}`).toEqual([
        0,
        0,
        null,
        false,
        false,
      ])
      fake.crate('lift', { seconds: 2 })
      run(2)
      fake.crate('roll', { weapon: 'smg', seconds: 2 })
      run(2)
      fake.crate('offer', { weapon: 'smg', seconds: 5 })
      run(0.5)
      expect([crane.crate, crane.lid, crane.shown], `seed ${seed}`).toEqual([1, 1, 'smg'])
      const root = fake.ctx.scene.getObjectByName('crane')!
      expect(root.position.x).toBe(stations.crateAt.position.x)
      stations.reset()
      expect([crane.crate, crane.lid, crane.moving, stations.crateAt]).toEqual([0, 0, false, spots[0]])
    }
  })
})
