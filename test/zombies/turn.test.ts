// How the living ones move: they turn with weight, the shoulders after the hips, on feet that stay where they stand, and no change of clip stops what is moving.
import { describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { B, BODY, Fade, Pose } from '../../src/zombies/motion.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { ATTACK, GAITS, TURN } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), at = (v: number[], share: number) => v.sort((a, b) => a - b)[Math.floor(v.length * share)], rest = () => new Promise(r => { setTimeout(r) })
/** Which way a bone looks from above, in the world, and how level that is: 1 is flat. */
function heading(q: Float32Array, b: number) { const i = b * 4, x = 2 * (q[i] * q[i + 2] + q[i + 3] * q[i + 1]), z = 1 - 2 * (q[i] * q[i] + q[i + 1] * q[i + 1]); return { yaw: Math.atan2(x, z), flat: Math.hypot(x, z) } }
/** Hunters of one gait after a player who walks round the hall. */
async function hunt(own: boolean, gait: Gait, seeds: number, seconds: number, see: (z: Drowned, s: ReturnType<typeof stage>) => void) {
  for (let seed = 1; seed <= seeds; seed++) { await rest(); const s = stage({ seed, captured: own, walk: true, boards: 0 }); for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, gait, 1e9); s.run(seconds, () => { s.player.health = 100; for (const z of s.sim.list as Drowned[]) see(z, s) }) }
}

describe('a change of clip', () => {
  /** A bone that turns at this speed about X, one step and the next, into a clip that stands still. */
  const turned = (a: number) => { const p = new Pose(); for (let b = 0; b < BODY; b++) p.q[b * 4 + 3] = 1; p.q[B.spine1 * 4] = Math.sin(a / 2); p.q[B.spine1 * 4 + 3] = Math.cos(a / 2); return p }, angle = (p: Pose) => 2 * Math.atan2(p.q[B.spine1 * 4], p.q[B.spine1 * 4 + 3])
  it('goes on with the speed that a joint has, and comes to the new clip without a jump', () => {
    const speed = 2, f = new Fade(), next = turned(0); f.begin(turned(0.3), next, 0.3, turned(0.3 - speed * STEP), next, STEP); let was = 0.3, v = speed, jump = 0
    for (let i = 0; i < 30; i++) { const p = turned(0); f.apply(p, STEP); const a = angle(p), now = (a - was) / STEP; if (!i) expect(Math.abs(now - speed)).toBeLessThan(0.9); jump = Math.max(jump, Math.abs(now - v)); was = a; v = now }
    expect(was).toBeCloseTo(0, 4); expect(jump).toBeLessThan(0.9)
  })
  it('is only as long as it says, and does not carry a joint far', () => {
    const f = new Fade(), next = turned(0); f.begin(turned(0), next, 0.3, turned(-1), next, STEP); let most = 0; for (let i = 0; i < 19; i++) { const p = turned(0); f.apply(p, STEP); most = Math.max(most, Math.abs(angle(p))) } const p = turned(0); f.apply(p, STEP); expect(angle(p)).toBeCloseTo(0, 5); expect(most).toBeGreaterThan(0.1); expect(most).toBeLessThan(0.6)
  })
})

describe.each(captured ? [['free', false], ['captured', true]] as const : [['free', false]] as const)('with the %s motion', (_, own) => {
  it.each(['walk', 'run', 'sprint'] as const)('a turn gathers speed, the shoulders come after the hips, and a flat foot does not twist under it: %s', async gait => {
    const old = new Map<number, { yaw: number; rate: number; mode: number }>(), behind: number[] = [], twists: number[] = [], plants = new Map<string, { yaw: number; most: number }>(); let most = 0, fast = 0
    await hunt(own, gait, 3, 30, z => {
      const o = old.get(z.id); if (z.mode !== Mode.Chase) { old.delete(z.id); plants.delete(`${z.id} 0`); plants.delete(`${z.id} 1`); return }
      const rate = o ? wrap(z.yaw - o.yaw) / STEP : 0; if (o && o.mode > 1) { most = Math.max(most, Math.abs(rate - o.rate)); fast = Math.max(fast, Math.abs(rate)); if (Math.abs(rate) > GAITS[gait].turn * 0.5) behind.push(wrap(heading(z.wq, B.spine3).yaw - heading(z.wq, B.pelvis).yaw) * Math.sign(rate)) } old.set(z.id, { yaw: z.yaw, rate, mode: (o?.mode ?? 0) + 1 })
      for (let k = 0; k < 2; k++) { const key = `${z.id} ${k}`, h = heading(z.wq, k ? B.footR : B.footL), ball = z.wp[(k ? B.ballR : B.ballL) * 3 + 1] - z.position.y, ankle = z.wp[(k ? B.footR : B.footL) * 3 + 1] - z.position.y, p = plants.get(key); if (z.soles & 1 << k && !z.step[k] && ball < 0.05 && ankle < 0.13 && z.fadeIn.left <= 0) { const yaw = h.yaw; if (p) p.most = Math.max(p.most, Math.abs(wrap(yaw - p.yaw))); else plants.set(key, { yaw, most: 0 }) } else if (p) { twists.push(p.most * 57.3); plants.delete(key) } }
    })
    expect(fast).toBeGreaterThan(GAITS[gait].turn * 0.9); expect(most).toBeLessThan(TURN.can[gait] * STEP * 1.05)
    expect(behind.length).toBeGreaterThan(300); expect(at(behind, 0.5), 'shoulders ahead of the hips').toBeLessThan(-0.12); expect(twists.length).toBeGreaterThan(150); expect(at(twists, 0.5), 'degrees').toBeLessThan(1); expect(at(twists, 0.9), 'degrees').toBeLessThan(own && gait === 'walk' ? 16 : 3)
  }, 60000)
  it('a blow out of a run does not stop a foot that is in the air', async () => {
    const jerks: number[] = []; for (const gait of ['run', 'sprint'] as const) { const old = new Map<number, { p: number[]; v: number[]; since: number }>()
      await hunt(own, gait, 5, 30, z => { const p = [B.footL, B.footR].flatMap(b => [0, 1, 2].map(k => z.wp[b * 3 + k])), o = old.get(z.id), v = o ? p.map((a, k) => (a - o.p[k]) / STEP) : p.map(() => 0), since = z.mode === Mode.Attack ? (o?.since ?? 9) + 1 : -1; if (o && since >= 0 && since < 3) for (const k of [0, 3]) jerks.push(Math.hypot(v[k] - o.v[k], v[k + 1] - o.v[k + 1], v[k + 2] - o.v[k + 2])); old.set(z.id, { p, v, since }) }) }
    expect(jerks.length).toBeGreaterThan(600); expect(at(jerks, 0.95), 'm/s').toBeLessThan(own ? 4.8 : 3.4)
  }, 60000)
  it('a runner begins its blow further off, so that a step back in time is enough', async () => {
    let hit = 0; const from: number[] = [], still: number[] = []
    for (const back of [true, false]) for (let seed = 1; seed <= 16; seed++) { await rest(); const s = stage({ seed, captured: own, boards: 0 }); s.player.position.set(1, 0, 1); s.spawn('w1', 'run', 1e9); const z = s.sim.list[0] as Drowned; let t = -1, x = 0, w = 0
      for (let i = 0; i < 2400 && !(z.struck && t >= 0); i++) { s.player.health = 100; if (t >= 0.15 && back) { s.player.position.x += x * 3 * STEP; s.player.position.z += w * 3 * STEP } const was = s.stats.hurt; s.step(); if (z.mode === Mode.Attack && t < 0) { t = 0; const l = Math.hypot(x = s.player.position.x - z.position.x, w = s.player.position.z - z.position.z); x /= l; w /= l; from.push(l) } else if (t >= 0) t += STEP; if (s.stats.hurt > was) { if (back) hit++; else still.push(1) } } }
    expect(still.length, 'one who stands is hit').toBe(16); expect(hit, 'one who steps back').toBeLessThanOrEqual(1); expect(at(from, 0.5)).toBeGreaterThan(ATTACK.start + 0.05); expect(at(from, 0.999)).toBeLessThan(ATTACK.start + ATTACK.early + 0.05)
  }, 60000)
})

it('one that is put somewhere else has its feet under it, and no speed left', () => {
  const s = stage({ seed: 4, boards: 0 }); s.player.position.set(8, 0, 2.5); s.spawn('w1', 'walk', 1e9); const z = s.sim.list[0] as Drowned; for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step(); s.run(1)
  let flat = 0; for (const yaw of [2, -1.2, 0.4]) { z.position.set(-2, 0, 1); z.yaw = yaw; z.snap = true; s.step(); for (let k = 0; k < 2; k++) { const h = heading(z.wq, k ? B.footR : B.footL); if (h.flat > 0.5) { expect(Math.abs(wrap(z.heading[k] + Math.PI - h.yaw))).toBeLessThan(0.02); flat++ } } expect(Math.abs(z.lag) + Math.abs(z.bank)).toBeLessThan(0.05); s.run(0.4) } expect(flat).toBeGreaterThan(3)
})
