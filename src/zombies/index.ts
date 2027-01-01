// The drowned: loads their files, runs the simulation and draws it. The mind is in sim.ts, the bones in motion.ts.
import type * as THREE from 'three'
import { STEP, type Ctx, type Zombies } from '../contract.ts'
import { isPhone, releaseBytes } from '../core/phone.ts'
import { Drops, placesOf } from './drops.ts'
import { bodiesFrom, closeFrom } from './files.ts'
import { readSheet } from './fine.ts'
import { plainBody, plainCast, plainClips, plainRig } from './fallback.ts'
import { castOf, readClips, readRig, readSet, type ClipFile, type RigFile } from './motion.ts'
import { createSim, type Sim } from './sim.ts'
import { MAX } from './tuning.ts'
import { View } from './view.ts'

export function createZombies(ctx: Ctx): Zombies {
  // Until the files are here, and if they never come, the plain ones are used, so that nothing waits for them.
  const plain = plainClips()
  let sim: Sim = createSim(ctx, readRig(plainRig), readClips(plain.table, plain.bin), plainCast),
    view: View | null = null,
    drops: Drops | null = null,
    fine = false,
    whole = 0
  return {
    async init() {
      const phone = isPhone()
      const sheet = phone ? Promise.resolve(null) : ctx.assets.binary('zombies/detail.webp').then(readSheet),
        close = phone ? Promise.resolve(null) : ctx.assets.gltf('zombies/close.glb')
      sheet.catch(() => {})
      close.catch(() => {}) // They come along with the others, and nobody waits for them.
      try {
        const [rigFile, table, bin, { scene }] = await Promise.all([
          ctx.assets.json<RigFile>('zombies/rig.json'),
          ctx.assets.json<ClipFile>('zombies/clips.json'),
          ctx.assets.binary('zombies/clips.bin'),
          ctx.assets.gltf('zombies/bodies.glb'),
        ])
        const rig = readRig(rigFile),
          bodies = bodiesFrom(scene, rig.bodies.length, rigFile.lods)
        view = new View(rig, bodies, sim.shown.length)
        whole = rig.bodies.length
        drops = new Drops(
          rig.bodies,
          rig.bodies.map((b, i) => placesOf(b, bodies[i][0].geometry)),
        )
        drops.warm(ctx.quality !== 'low')
        view.group.add(drops.mesh)
        // The captured set, where there is one: its own clips for the parts it plays, and the free ones for the rest.
        const more = await ctx.assets.optional(
          () =>
            Promise.all([
              ctx.assets.json<ClipFile>('local/zombies/clips.json'),
              ctx.assets.binary('local/zombies/clips.bin'),
            ]),
          'zombies/clips.json',
        )
        const set = more && readSet(more[0], more[1], table.per)
        if (more && !set) console.warn('The local clips of the drowned are not whole, the free ones play')
        const clips = new Map([...readClips(plain.table, plain.bin), ...readClips(table, bin), ...(set ?? [])]),
          cast = castOf(plainCast, table.cast, clips)
        releaseBytes(ctx.assets, 'zombies/clips.bin')
        sim = createSim(ctx, rig, clips, more && set ? castOf(cast, more[0].cast, clips) : cast, cast)
      } catch (e) {
        console.warn('The drowned go without their files:', e instanceof Error ? e.message : e)
        drops = null
        view = new View(readRig(plainRig), plainBody(), sim.shown.length)
        whole = 0
      }
      const aniso = Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy()),
        sharp = (list: THREE.MeshStandardMaterial[]) => {
          for (const m of list) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = aniso
        }
      sharp(view.mats)
      view.ray = (from, dir, max) => ctx.world.ray(from, dir, max)
      const seen = view
      ctx.bus.on('quality', () => {
        seen.warm()
        drops?.warm(ctx.quality !== 'low')
        drops?.clear()
        if (ctx.quality === 'low') seen.free()
      }) // Other lights, other shaders.
      view.group.add(view.tears.mesh)
      ctx.scene.add(view.group)
      ctx.world.light(view.group)
      void sheet.then(
        t => {
          if (!t) return
          seen.sheet.value.dispose()
          seen.sheet.value = t
          fine = true
        },
        e => console.warn('The drowned go without their fine skin:', e instanceof Error ? e.message : e),
      )
      if (whole)
        void close
          .then(got => {
            if (!got) return
            const list = closeFrom(got.scene, whole)
            sharp(list.map(c => c.material))
            ctx.world.light(seen.refine(list))
          })
          .catch(e => console.warn('The drowned go without their close version:', e instanceof Error ? e.message : e))
    },
    reset() {
      view?.forgetContact()
      sim.reset()
      drops?.clear()
    },
    step(dt) {
      sim.step(dt)
      if (ctx.quality === 'low') drops?.clear()
      else drops?.step(sim.all, ctx.now, ctx.camera.position)
    },
    frame(_dt, alpha) {
      if (view) {
        view.closeOn = ctx.quality !== 'low'
        view.fineOn.value = fine && view.closeOn ? 1 : 0
      }
      view?.frame(
        ctx.settings.gore ? sim.shown : sim.all,
        alpha,
        ctx.camera,
        ctx.quality === 'low' ? 5 : 9,
        ctx.now - (1 - alpha) * STEP,
        ctx.settings.gore,
      )
      drops?.frame(ctx.now, alpha, ctx.camera.position)
    },
    max: MAX,
    get alive() {
      return sim.alive
    },
    get list() {
      return sim.list
    },
    spawn: (at, o) => sim.spawn(at, o),
    ray: (o, d, m) => sim.ray(o, d, m),
    near: (p, d, r, h) => sim.near(p, d, r, h),
    surfaceRay: (o, d, m) => view?.surfaceRay(sim.list, sim.tick, o, d, m) ?? null,
    damage(h, a, o) {
      view?.forgetContact()
      sim.damage(h, a, o)
    },
    blast(a, r, n, w) {
      sim.blast(a, r, n, w)
    },
    killAll(by) {
      sim.killAll(by)
    },
    pin(id, to, s) {
      sim.pin(id, to, s)
    },
    hurry() {
      sim.hurry()
    },
  }
}
