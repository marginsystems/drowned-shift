import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MAX_BOARDS, STEP } from '../../src/contract.ts'
import { dice, hall, hanging } from './hall.ts'

describe('boards', () => {
  it('hang as many as rules says after any order of events, in the mesh too', () => {
    const { fake, stations, quick: run } = hall()
    for (let seed = 1; seed <= 12; seed++) {
      const roll = dice(seed)
      if (seed % 2) stations.reset()
      for (let i = 0; i < 60; i++) {
        const id = ['w1', 'w2', 'w3'][Math.floor(roll() * 3)],
          what = roll()
        if (what < 0.5) {
          if (fake.rules.boards.get(id)! > 0) fake.tear(id, roll() < 0.5)
        } else if (what < 0.8) fake.fix(id)
        else if (what < 0.9) fake.rules.boards.set(id, Math.floor(roll() * 7))
        else if (what < 0.93) stations.reset()
        else {
          fake.rules.prompt = { id, kind: 'board', label: '', cost: 0, can: true, hold: 1 }
          fake.rules.progress = roll()
        }
        run(roll() * 0.3)
      }
      fake.rules.prompt = null
      fake.rules.progress = 0
      run(3)
      for (const [id, n] of fake.rules.boards) {
        expect(stations.boards.nailed(id), `seed ${seed} ${id}`).toBe(n)
        expect(hanging(fake, id), `mesh, seed ${seed} ${id}`).toBe(n)
      }
    }
  })
  it('agree at once after reset', () => {
    const { fake, stations } = hall()
    for (let i = 0; i < 4; i++) fake.tear('w1')
    stations.step(STEP)
    fake.rules.boards.set('w1', MAX_BOARDS)
    stations.reset()
    expect(hanging(fake, 'w1')).toBe(MAX_BOARDS)
  })
  it('show which plank goes next: one end of it comes off the wall, never into it, and goes back when nobody pulls any more', () => {
    const { fake, run } = hall()
    run(STEP)
    const mesh = fake.ctx.scene.getObjectByName('boards:w2')!.children[0] as THREE.Mesh,
      at = mesh.geometry.getAttribute('position'),
      each = at.count / MAX_BOARDS,
      w = fake.ctx.world.windows.find(x => x.id === 'w2')!
    const copy = () => Float32Array.from(at.array),
      still = copy()

    const off = (k: number) => {
      let far = 0,
        back = 0
      for (let i = k * each; i < (k + 1) * each; i++) {
        const x = at.getX(i) - still[i * 3],
          y = at.getY(i) - still[i * 3 + 1],
          z = at.getZ(i) - still[i * 3 + 2]
        far = Math.max(far, Math.hypot(x, y, z))
        back = Math.min(back, z)
      }
      return { far, back }
    }
    fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'walk', state: 'window', health: 100 })
    let most = 0,
      early = 0
    for (let i = 0; i < 130; i++) {
      run(STEP)
      const next = off(MAX_BOARDS - 1)
      most = Math.max(most, next.far)
      if (i < 30) early = most
      expect(next.back, 'into the wall').toBeGreaterThan(-0.02)
      for (let k = 0; k < MAX_BOARDS - 1; k++) expect(off(k).far, `plank ${k}`).toBeLessThan(0.015)
    }
    expect(early).toBeLessThan(0.09)
    expect(most).toBeGreaterThan(0.2)
    expect(most).toBeLessThan(0.45)
    fake.list.length = 0
    run(2)
    for (let k = 0; k < MAX_BOARDS; k++) expect(off(k).far).toBeLessThan(1e-3)
    expect(hanging(fake, 'w2')).toBe(MAX_BOARDS)
  })
  it('never jump: not when the one who pulls is gone in the middle of a pull, and not when the next plank is seized', () => {
    for (const gone of [1.3, 1.36, 1.42, 1.5]) {
      const { fake, run } = hall()
      run(STEP)
      const mesh = fake.ctx.scene.getObjectByName('boards:w2')!.children[0] as THREE.Mesh,
        at = mesh.geometry.getAttribute('position'),
        each = at.count / MAX_BOARDS,
        w = fake.ctx.world.windows.find(x => x.id === 'w2')!,
        still = Float32Array.from(at.array)
      const off = (k: number) => {
        let far = 0
        for (let i = k * each; i < (k + 1) * each; i++)
          far = Math.max(
            far,
            Math.hypot(at.getX(i) - still[i * 3], at.getY(i) - still[i * 3 + 1], at.getZ(i) - still[i * 3 + 2]),
          )
        return far
      }
      fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'walk', state: 'window', health: 100 })
      run(gone)
      let was = off(MAX_BOARDS - 1)
      expect(was, `after ${gone} s`).toBeGreaterThan(0.05)
      const one = fake.list.pop()!
      for (let i = 0; i < 40; i++) {
        run(STEP)
        const now = off(MAX_BOARDS - 1)
        expect(now, `after ${gone} s, step ${i}`).toBeLessThan(was + 1e-3)
        expect(was - now, `after ${gone} s, step ${i}`).toBeLessThan(0.25 * was + 2e-3)
        was = now
      }
      fake.list.push(one)
      run(1.4)
      fake.tear('w2')
      was = 0
      for (let i = 0; i < 20; i++) {
        run(STEP)
        const now = off(MAX_BOARDS - 2)
        expect(Math.abs(now - was), `the next one, step ${i}`).toBeLessThan(0.012)
        was = now
      }

      run(1.1)
      was = off(MAX_BOARDS - 2)
      expect(was, `after ${gone} s`).toBeGreaterThan(0.05)
      fake.fix('w2')
      let seen = false,
        before = 0
      for (let i = 0; i < 150; i++) {
        run(STEP)
        const now = off(MAX_BOARDS - 2)
        expect(Math.abs(now - was), `the one let go, step ${i}`).toBeLessThan(0.25 * was + 0.012)
        was = now
        if (!seen && hanging(fake, 'w2') < MAX_BOARDS) continue

        const top = off(MAX_BOARDS - 1)
        if (seen) expect(Math.abs(top - before), `the new one, step ${i}`).toBeLessThan(before < 0.004 ? 0.015 : 0.075)
        else expect(top, 'the new one at first').toBeLessThan(0.2)
        seen = true
        before = top
      }
      expect(seen).toBe(true)
      expect(was, 'only trembles with the window').toBeLessThan(0.008)
      expect(before).toBeGreaterThan(0.03)
    }
  })
  it('are pulled off to the last one by somebody who then climbs in, and are put back while the next one comes', () => {
    const { fake, stations, run } = hall(),
      w = fake.ctx.world.windows.find(x => x.id === 'w2')!
    run(STEP)
    fake.list.push({ id: 1, position: w.outside.clone(), yaw: 0, gait: 'run', state: 'window', health: 100 })
    for (let k = MAX_BOARDS - 1; k >= 0; k--) {
      run(1.9)
      fake.tear('w2')
      run(STEP)
      expect(stations.boards.nailed('w2')).toBe(k)
    }
    run(2)
    expect(hanging(fake, 'w2')).toBe(0)
    fake.fix('w2')
    run(1)
    expect(stations.boards.nailed('w2')).toBe(1)
    fake.tear('w2')
    run(1.5)
    fake.list.length = 0
    run(1)
    expect(stations.boards.nailed('w2')).toBe(0)
  })
  it('nail a plank up while use is held, and drop it when use is let go', () => {
    const { fake, stations, run } = hall()
    fake.tear('w2')
    run(2)
    fake.ctx.player.position.set(-6.4, 0, -5.4)
    const hold = (p: number) => {
      fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 1 }
      fake.rules.progress = p
      run(STEP)
    }
    for (let p = 0.02; p < 0.7; p += 0.02) hold(p)
    expect(stations.boards.work).not.toBeNull()
    expect(stations.boards.nailed('w2')).toBe(5)
    fake.rules.prompt = null
    fake.rules.progress = 0
    run(2.5)
    expect(stations.boards.work).toBeNull()
    expect(hanging(fake, 'w2')).toBe(5)
    for (let p = 0.02; p < 1; p += 0.02) hold(p)
    fake.rules.progress = 0
    fake.rules.prompt = null
    fake.fix('w2')
    run(0.3)
    expect(hanging(fake, 'w2')).toBe(6)
  })
})
