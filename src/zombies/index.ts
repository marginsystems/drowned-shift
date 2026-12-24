// The drowned: loads their files, runs the simulation and draws it. The mind is in sim.ts, the bones in motion.ts.
import type { Ctx, Zombies } from '../contract.ts'
import { bodiesFrom } from './files.ts'
import { plainBody, plainClips, plainRig } from './fallback.ts'
import { readClips, readRig, type ClipFile, type RigFile } from './motion.ts'
import { createSim, type Sim } from './sim.ts'
import { MAX, SLOTS } from './tuning.ts'
import { View } from './view.ts'

export function createZombies(ctx: Ctx): Zombies {
  // Until the files are here, and if they never come, the plain ones are used, so that nothing waits for them.
  const plain = plainClips()
  let sim: Sim = createSim(ctx, readRig(plainRig), readClips(plain.table, plain.bin)), view: View | null = null
  return {
    async init() {
      try {
        const [rigFile, table, bin, { scene }] = await Promise.all([ctx.assets.json<RigFile>('zombies/rig.json'), ctx.assets.json<ClipFile>('zombies/clips.json'), ctx.assets.binary('zombies/clips.bin'), ctx.assets.gltf('zombies/bodies.glb')])
        const rig = readRig(rigFile); view = new View(rig, bodiesFrom(scene, rig.bodies.length, rigFile.lods), SLOTS); sim = createSim(ctx, rig, readClips(table, bin))
      } catch (e) { console.warn('The drowned go without their files:', e instanceof Error ? e.message : e); view = new View(readRig(plainRig), plainBody(), SLOTS) }
      const aniso = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); for (const m of view.mats) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = aniso
      ctx.scene.add(view.group); ctx.world.light(view.group)
    },
    reset() { sim.reset() },
    step(dt) { sim.step(dt) },
    frame(_dt, alpha) { view?.frame(sim.all, alpha, ctx.camera, ctx.quality === 'low' ? 5 : 9, ctx.now) },
    max: MAX,
    get alive() { return sim.alive }, get list() { return sim.list },
    spawn: (at, o) => sim.spawn(at, o), ray: (o, d, m) => sim.ray(o, d, m), near: (p, d, r, h) => sim.near(p, d, r, h),
    damage(h, a, o) { sim.damage(h, a, o) }, blast(a, r, n, w) { sim.blast(a, r, n, w) }, killAll(by) { sim.killAll(by) }, pin(id, to, s) { sim.pin(id, to, s) }, hurry() { sim.hurry() },
  }
}
