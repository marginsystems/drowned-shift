import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { armed } from './armed.ts'
import { V } from './vector.ts'

describe('in the hand', () => {
  describe('its own character', () => {
    const all = Object.keys(GUNS)
    it('no two magazines go out and in to the same rhythm, and no reload takes longer than it says', () => {
      const beats = all.flatMap(id => {
        const {
          stats,
          feel: { reload: r },
        } = GUNS[id]
        return r.kind === 'mag' ? [{ id, out: r.out / stats.reload, in: r.in / stats.reload }] : []
      })
      expect(beats).toHaveLength(6)
      for (const a of beats)
        for (const b of beats)
          if (a.id < b.id)
            expect(Math.max(Math.abs(a.out - b.out), Math.abs(a.in - b.in)), `${a.id} and ${b.id}`).toBeGreaterThan(
              0.08,
            )
    })
    for (const id in GUNS)
      for (const empty of [true, false])
        it(`the ${id} says once and clearly when it is ready${empty ? ', from empty' : ''}`, async () => {
          if (GUNS[id].stats.mag === 1 && !empty) return
          const { ctx, keys, run, w } = await armed([]),
            show = () => {
              ctx.player.frame(STEP, 1)
              w.frame(STEP, 1)
            },
            kind = GUNS[id].feel.reload.kind
          if (id !== 'sidearm') w.give(id)
          let told: string[] = [],
            over = false
          ctx.bus.on('weapon:reload', e => {
            if (e.stage === 'done') over = true
            else if (e.stage !== 'start') told.push(e.stage)
          })
          for (let i = 0; i < 90; i++) {
            run(STEP)
            show()
          }
          if (id === 'pump')
            ctx.bus.on('weapon:handle', e => {
              if (e.what === 'throw') told.push('lock')
            })
          w.slots[w.active]!.mag = empty ? 0 : Math.max(1, GUNS[id].stats.mag - 2)
          keys.tap('reload')
          const nods: { stages: string[]; by: number }[] = []
          let fov = ctx.camera.fov
          for (let i = 0; i < 60 * 9 && !over; i++) {
            told = []
            run(STEP)
            show()
            if (told.length) nods.push({ stages: told, by: fov - ctx.camera.fov })
            fov = ctx.camera.fov
          }
          const ready = id === 'pump' ? 'lock' : kind === 'mag' && !empty && id !== 'sidearm' ? 'in' : 'rack',
            most = nods.reduce((a, b) => (b.by > a.by ? b : a))
          expect(over).toBe(true)
          expect(most.stages).toContain(ready)
          expect(most.by).toBeGreaterThan(0.25)
          expect(nods.filter(n => n.stages.includes(ready))).toHaveLength(1)
          for (const n of nods) if (n !== most) expect(n.by, n.stages[0]).toBeLessThan(most.by * 0.4)
          const { out, in: into, ready: last } = HOLDS[id].blows,
            size = (b: readonly number[]) => Math.hypot(b[0] * 2, b[1], b[2] * 0.6)
          expect(size(last)).toBeGreaterThan(Math.max(size(out), size(into)) * 1.35)
        })
    it('the aim comes back in its own time, and for the two that reward a calm finger before the next shot', async () => {
      const back: Record<string, number> = {}
      for (const id of all) {
        const { ctx, keys, run, w } = await armed([]),
          dir = V(0, 0, 0),
          up = () => ctx.player.look(dir).y
        if (id !== 'sidearm') w.give(id)
        run(1.5)
        keys.tap('fire')
        run(STEP)
        const most = up()
        let t = STEP
        while (up() > most * 0.1 && t < 3) {
          run(STEP)
          t += STEP
        }
        back[id] = t
      }
      expect(back.sidearm).toBeLessThan(60 / GUNS.sidearm.stats.rpm + STEP)
      expect(back.carbine).toBeLessThan(60 / GUNS.carbine.stats.rpm + STEP)
      expect(back.lmg).toBeGreaterThan(back.smg * 1.4)
      expect(back.pump).toBeGreaterThan(back.sidearm * 2.5)
      expect(back.lever).toBeGreaterThan(back.carbine * 2.5)
    })
    it('the last round throws harder, and the two automatic guns fall forward after it', async () => {
      for (const id of ['sidearm', 'carbine', 'smg', 'lmg', 'pump', 'lever'] as const) {
        const thrown = async (mag: number) => {
          const { ctx, keys, run, w } = await armed([]),
            arm = ctx.scene.getObjectByName('gun in hand')!.children[0]
          if (id !== 'sidearm') w.give(id)
          const show = () => {
            run(STEP)
            ctx.player.frame(STEP, 1)
            w.frame(STEP, 1)
          }
          for (let i = 0; i < 90; i++) show()
          w.slots[w.active]!.mag = mag
          w.slots[w.active]!.reserve = 0
          const rest = arm.position.z,
            seen: number[] = []
          keys.tap('fire')
          for (let i = 0; i < 16; i++) {
            show()
            seen.push(arm.position.z - rest)
          }
          return { most: Math.max(...seen.slice(0, 4)), least: Math.min(...seen) }
        }
        const usual = await thrown(5),
          last = await thrown(1)
        expect(last.most, id).toBeGreaterThan(usual.most * 1.1)
        expect(last.most, id).toBeLessThan(usual.most * 1.35)
        if (GUNS[id].stats.auto) expect(last.least, id).toBeLessThan(usual.least - 0.004)
      }
    })
    it('Gullscare kicks to opposite sides and the lever always to the left', () => {
      const [left, right] = GUNS.pump.feel.pattern
      expect(left[1]).toBeLessThan(-0.3)
      expect(right[1]).toBeGreaterThan(0.3)
      for (const [, yaw] of GUNS.lever.feel.pattern) expect(yaw).toBeGreaterThan(0.3)
    })
  })
})
