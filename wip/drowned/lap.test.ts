import * as THREE from 'three'
import { it } from 'vitest'
import { STEP, type Gait, type Ctx } from '../../src/contract.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { createWorld } from '../../src/world/index.ts'
import { overlaps } from './overlap.ts'
import { files, stage } from './stage.ts'
const rig = files().rig, GA: Gait[] = ['walk', 'run', 'walk', 'sprint', 'run', 'run'], V3 = THREE.Vector3
type Way = 'stands' | 'walks' | 'rams' | 'corner'
/** 24 up at once and a player who stands, walks round, or runs right at the thickest of them. */
export function play(seed: number, own: boolean, way: Way, seconds: number) {
  const s = stage({ seed, captured: own, boards: 0 }), o = overlaps(), ids = s.world.windows.map(w => w.id), p = s.player.position, route = [[0, 1], [3.5, -3], [8, 2.5], [11, -3], [7, -3], [3, 2], [-3, -2.5], [-3, 2]]; let sent = 0, leg = 0, held = 0, tried = 0, pushed = 0, jerk = 0, slip = 0, slips = 0; if (way === 'corner') p.set(-6.4, 0, -4.4)
  const was = new Map<number, number[]>(), acc: number[] = [], v = new V3()
  for (let i = 0; i < seconds * 60; i++) {
    if (i % 12 === 0 && s.sim.alive < 24) { s.spawn(ids[sent % ids.length], GA[sent % GA.length], 1e6); sent++ }
    if ((way === 'walks' || way === 'rams') && i > 600) { let t = route[leg % route.length]; if (way === 'rams') { const n = (s.sim.list as Drowned[]).filter(z => z.mode >= Mode.Chase); let c = 0; for (const z of n) { const k = n.filter(y => y.position.distanceTo(z.position) < 1.5).length; if (k > c && z.position.distanceTo(p) > 0.8) { c = k; t = [z.position.x, z.position.z] } } } const d = Math.hypot(t[0] - p.x, t[1] - p.z), speed = way === 'rams' ? 4.2 : 3.2; if (d < 0.3) leg++; else { const q = s.world.path(p, new V3(t[0], 0, t[1]))[0] ?? new V3(t[0], 0, t[1]), x = q.x - p.x, z = q.z - p.z, l = Math.hypot(x, z) || 1, bx = p.x, bz = p.z; s.world.move(p, v.set(x / l * speed * STEP, 0, z / l * speed * STEP), 0.32, 1.8); tried += speed * STEP; held += Math.hypot(p.x - bx, p.z - bz) } }
    const px = p.x, pz = p.z; s.step(); pushed += Math.hypot(p.x - px, p.z - pz)
    if (i > 300) o.step(s.sim.list as Drowned[], rig, s.player, s.world)
    for (const z of s.sim.list as Drowned[]) { if (z.mode < Mode.Chase || !z.alive) { was.delete(z.id); continue } const b = was.get(z.id), x = z.position.x, w = z.position.z; if (b) { const vx = (x - b[0]) * 60, vz = (w - b[1]) * 60; if (b.length > 2) { const a = Math.hypot(vx - b[2], vz - b[3]); acc.push(a) } const s1 = Math.sin(z.yaw), c1 = Math.cos(z.yaw), across = Math.abs(vx * c1 - vz * s1); slip += across / 60; slips += 1 / 60; was.set(z.id, [x, w, vx, vz]) } else was.set(z.id, [x, w]) }
  }
  acc.sort((a, b) => a - b); return { o, s, line: `sideways ${(slip / slips).toFixed(3)} m/s, change of speed in a step 50/95/99.9 %: ${[0.5, 0.95, 0.999].map(q => acc[Math.floor(acc.length * q)]?.toFixed(2)).join(' ')} m/s, blows ${s.stats.hurt}, player gets ${tried ? (100 * (held - pushed) / tried).toFixed(0) : '-'} % of the way`, }
}
it('lap', async () => { for (const own of (process.env.OWN ?? '0,1').split(',').map(v => v === '1')) for (const way of (process.env.WAYS ?? 'stands,walks,rams,corner').split(',') as Way[]) { await new Promise(r => { setTimeout(r) }); const sum = play(3, own, way, Number(process.env.SEC ?? 40)); console.log('O', own ? 'captured' : 'free', way, sum.line); for (const t of sum.o.all) console.log('O    ', String(t)) } }, 600000)
void createWorld; void ({} as Ctx)
