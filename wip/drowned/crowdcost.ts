import { stage, files } from './stage.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
const GA = ['walk', 'run', 'walk', 'sprint', 'run', 'run'] as never[]
const out: number[] = [], mem: number[] = []
for (const [x, z] of [[3, 2.2], [-6.4, -4.4]]) for (const seed of [3, 4]) { const s = stage({ seed, boards: 0, captured: process.env.OWN === '1' }), ids = s.world.windows.map(w => w.id); s.player.position.set(x, 0, z); let sent = 0
  for (let i = 0; i < 2400; i++) { if (i % 12 === 0 && s.sim.alive < 24) { s.spawn(ids[sent % ids.length], GA[sent % 6], 1e6); sent++ } s.step() }
  const up = (s.sim.list as Drowned[]).filter(z => z.mode >= Mode.Chase).length; for (let i = 0; i < 1800; i++) s.step(); gc!(); const m = process.memoryUsage().heapUsed, t = performance.now(); for (let i = 0; i < 1800; i++) s.step(); const t1 = performance.now(); mem.push((process.memoryUsage().heapUsed - m) / 1800); out.push((t1 - t) / 1800); void up }
console.log('CROWD ms a step', out.map(v => v.toFixed(3)).join(' '), 'mean', (out.reduce((a, b) => a + b) / out.length).toFixed(3), 'bytes a step', mem.map(v => v.toFixed(0)).join(' '))
