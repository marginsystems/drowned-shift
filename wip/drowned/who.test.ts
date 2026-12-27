import * as THREE from 'three'
import { it } from 'vitest'
import { type Gait } from '../../src/contract.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { shapes, tip } from '../../src/zombies/hits.ts'
import { B } from '../../src/zombies/motion.ts'
import { overlaps } from './overlap.ts'
import { files, stage } from './stage.ts'
const NAME = ['rise', 'appr', 'pull', 'climb', 'chase', 'stare', 'attack', 'stagger', 'down', 'up', 'dying'], GA: Gait[] = ['walk', 'run', 'walk', 'sprint', 'run', 'run'], rig = files().rig
it('who', async () => { for (const own of [false, true]) { const h: Record<string, number> = {}, wl: Record<string, number> = {}; let n = 0
  for (const seed of [3, 4]) { await new Promise(r => { setTimeout(r) }); const s = stage({ seed, captured: own, boards: 0 }), ids = s.world.windows.map(w => w.id); let sent = 0; if (seed === 4) s.player.position.set(-6.4, 0, -4.4)
    for (let i = 0; i < 1800; i++) { if (i % 12 === 0 && s.sim.alive < 24) { s.spawn(ids[sent % ids.length], GA[sent % GA.length], 1e6); sent++ } s.step(); if (i < 300) continue
      const up = (s.sim.list as Drowned[]).filter(z => z.alive && z.mode >= Mode.Chase && !z.fall.on)
      for (const a of up) { for (const b of up) if (a.id < b.id && a.position.distanceTo(b.position) < 1.3) { const o = overlaps(); o.step([a, b], rig, { ...s.player, position: new THREE.Vector3(99, 0, 99), eye: (v: THREE.Vector3) => v.set(99, 0, 99) } as never, s.world); if (o.trunk.most > 0.06) { n++; const k = [a, b].map(z => `${NAME[z.mode]}${z.since < 0.7 ? '*' : ''} ${z.gait}${z.wall > 0 ? ' WALL' : ''}`).sort().join(' + '); h[k] = (h[k] ?? 0) + 1 } } }
      for (const z of up) for (const [b, to, , share] of shapes) { if (z.gone[b]) continue; const leg = b >= B.thighL && to >= 0, arm = [B.armL, B.foreL, B.armR, B.foreR].includes(b as never); if (!leg && !arm && b !== B.head) continue; const f = new THREE.Vector3().fromArray(z.wp, (leg ? B.pelvis : B.spine2) * 3), e = tip(z, rig.bodies[z.body], b, to, share), w = new THREE.Vector3(e[0], e[1], e[2]).sub(f), l = w.length(), t = s.world.ray(f, w.normalize(), l); if (t && t.normal.y < 0.5 && l - t.distance > 0.04) { const k = `${leg ? 'leg' : arm ? 'arm' : 'head'} ${NAME[z.mode]}${z.since < 0.7 ? '*' : ''} ${z.gait} at height ${(Math.round(t.point.y * 5) / 5).toFixed(1)}`; wl[k] = (wl[k] ?? 0) + 1 } } } }
  console.log('O', own, n); for (const m of [h, wl]) { console.log('O   --'); for (const [k, v] of Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('O    ', v, k) } } }, 600000)
