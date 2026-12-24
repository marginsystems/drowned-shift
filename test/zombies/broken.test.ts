import { describe, expect, it } from 'vitest'
import { B } from '../../src/zombies/motion.ts'
import { Mode } from '../../src/zombies/sim.ts'
import { WRONGS } from '../../src/zombies/wrong.ts'
import { captured, stage } from './stage.ts'

/** How far a bone is turned away from upright, in degrees. */
const slant = (q: Float32Array, b: number) => { const x = q[b * 4], z = q[b * 4 + 2]; return Math.acos(Math.max(-1, 1 - 2 * (x * x + z * z))) * 180 / Math.PI }

describe.each(captured ? [['free', false], ['captured', true]] as const : [['free', false]] as const)('broken, with the %s motion', (_n, own) => {
  it('none walks upright with a level head, and all six kinds come', () => {
    const kinds = new Set<number>(), slants: number[] = []
    for (let seed = 1; seed <= 4; seed++) { const s = stage({ seed, captured: own, walk: true, boards: 0 }); for (let k = 0; k < 6; k++) s.spawn(s.world.windows[k % 3].id, 'walk', 100); s.run(20, () => { s.player.health = 100; for (const z of s.sim.list) if (z.mode === Mode.Chase && z.since > 1) { kinds.add(z.wrong); slants.push(Math.max(slant(z.wq, B.head), slant(z.wq, B.spine3))) } }) }
    slants.sort((a, b) => a - b); expect(kinds.size).toBe(WRONGS.length); expect(slants[Math.floor(slants.length * 0.1)]).toBeGreaterThan(12); expect(slants[slants.length >> 1]).toBeGreaterThan(22)
  })
  it('at the window no arm comes through whole boards, and one feels its way in when two are off', () => {
    const s = stage({ seed: 3, captured: own, boards: 6 }), w = s.world.windows[0], ix = -Math.sin(w.yaw), iz = -Math.cos(w.yaw); s.spawn(w.id, 'walk', 100); let whole = -9, open = -9
    s.run(40, () => { const z = s.sim.list[0]; if (z.mode !== Mode.Pull) return; const n = s.rules.boards.get(w.id) ?? 0, finger = Math.max(...[B.middleL + 1, B.middleR + 1].map(b => (z.wp[b * 3] - w.position.x) * ix + (z.wp[b * 3 + 2] - w.position.z) * iz)); if (n === 6) whole = Math.max(whole, finger); if (n > 0 && n <= 4) open = Math.max(open, finger) })
    expect(whole).toBeGreaterThan(-0.2); expect(whole).toBeLessThan(0.12); expect(open).toBeGreaterThan(0.1)
  })
})
