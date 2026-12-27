import * as THREE from 'three'
import { it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { stage } from './stage.ts'
const GA: Gait[] = ['walk', 'run', 'walk', 'sprint', 'run', 'run']
it('out', async () => { for (const own of [false, true]) for (const [name, at, dir] of [['middle', [3, 2.2], [1, -0.4]], ['middle', [3, 2.2], [-1, 0.5]], ['corner', [-6.5, -4.5], [1, 0.9]], ['by the door', [4.3, -1], [-1, -0.4]]] as [string, number[], number[]][]) { await new Promise(r => { setTimeout(r) }); const s = stage({ seed: 3, captured: own, boards: 0 }), ids = s.world.windows.map(w => w.id), p = s.player.position; p.set(at[0], 0, at[1]); let sent = 0, stood = 0; for (let i = 0; i < 1800; i++) { if (i % 12 === 0 && s.sim.alive < 24) { s.spawn(ids[sent % ids.length], GA[sent % GA.length], 1e6); sent++ } const x = p.x, z = p.z; s.step(); stood += Math.hypot(p.x - x, p.z - z) }
  const near = (r: number) => (s.sim.list as Drowned[]).filter(z => z.mode >= Mode.Chase && z.position.distanceTo(p) < r).length, n0 = near(1.3), n1 = near(2.5), from = p.clone(), line: string[] = [], d = new THREE.Vector3(dir[0], 0, dir[1]).normalize(), v = new THREE.Vector3(); let out = 0
  for (let i = 0; i < 300; i++) { const x = p.x, z = p.z; s.world.move(p, v.copy(d).multiplyScalar(4.2 * STEP), 0.32, 1.8); s.step(); if (i % 30 === 29) line.push(p.distanceTo(from).toFixed(1)); if (!out && p.distanceTo(from) > 2.2) out = i / 60; void x; void z }
  console.log('O', own ? 'captured' : 'free', name, `moved while standing ${(stood * 100).toFixed(1)} cm, ${n0} within 1.3 m, ${n1} within 2.5 m; 2.2 m away after ${out.toFixed(2)} s; way every half second ${line.join(' ')}`) } }, 300000)
