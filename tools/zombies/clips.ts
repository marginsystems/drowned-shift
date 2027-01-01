import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Cut, Frame, Loop } from './motion.ts'
import {
  STYLE100,
  UE,
  centre,
  closeLoop,
  findLoop,
  fit,
  forward,
  ground,
  pack,
  readBVH,
  readObject,
  readRig,
  rest,
  split,
  strideSpeed,
} from './motion.ts'

const [bvhDir, glbDir] = process.argv.slice(2),
  here = import.meta.dirname,
  out = join(here, '../../public/zombies'),
  rig = readRig(join(out, 'rig.json'))

globalThis.self ??= globalThis as Window & typeof globalThis

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  glb = async (f: string) => {
    const b = readFileSync(join(glbDir, f + '.glb'))
    return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  }

const bind = (await glb('model')).scene,
  cuts = Object.fromEntries(
    readFileSync(join(bvhDir, 'Frame_Cuts.csv'), 'utf8')
      .trim()
      .split('\n')
      .map((l): [string, string[]] => {
        const [a, ...r] = l.trim().split(',')
        return [a, r]
      }),
  ),
  col = Object.fromEntries(['BR', 'BW', 'FR', 'FW', 'ID', 'SR', 'SW', 'TR1'].map((k, i) => [k, i * 2]))

interface GaitOptions {
  run?: boolean
  least?: number
  min?: number
  max?: number
  mirror?: boolean
}

function gait(name: string, take: string, o: GaitOptions = {}): Cut {
  const [style, kind] = take.split('_'),
    src = readBVH(join(bvhDir, take + '.bvh')),
    [a, b] = [+cuts[style][col[kind]], +cuts[style][col[kind] + 1]]

  let best: (Loop & { frames: Frame[] }) | { score: number; frames?: undefined } = { score: Infinity }
  const len = o.run ? 150 : 240
  for (let f = a; f + len < b; f += o.run ? 60 : 150) {
    const frames = fit(rig, src, STYLE100, { from: f, to: f + len, mirror: o.mirror }),
      p = frames[0].p,
      m = frames[len >> 2].p,
      q = frames[len >> 1].p,
      d = Math.hypot(q.x - p.x, q.z - p.z),
      bow = Math.abs((m.x - p.x) * (q.z - p.z) - (m.z - p.z) * (q.x - p.x)) / Math.max(d, 1e-3)
    if (d < (o.least ?? 0.8) || bow > Math.max(0.12, d * 0.05)) continue
    const l = findLoop(rig, frames, { min: o.min ?? 0.9, max: o.max ?? 2.6 })
    if (l.from !== undefined && l.score < best.score) best = { ...l, frames }
  }
  if (!best.frames) throw new Error('no straight stretch in ' + take)
  const frames = forward(rig, closeLoop(rig, best.frames, best)),
    root = split(centre(frames))
  centre(frames)
  ground(rig, frames)
  console.log(
    name.padEnd(14),
    take.padEnd(18),
    'score',
    best.score.toFixed(2),
    'seconds',
    ((frames.length - 1) / 30).toFixed(2),
    'speed',
    ((root.at(-1)! / (frames.length - 1)) * 30).toFixed(2),
  )
  return { name, frames, root, loop: true }
}

function still(name: string, take: string): Cut {
  const style = take.split('_')[0],
    src = readBVH(join(bvhDir, take + '.bvh')),
    a = +cuts[style][col.ID],
    b = +cuts[style][col.ID + 1],
    frames = fit(rig, src, STYLE100, { from: a, to: Math.min(b, a + 60 * 13) })
  const l = findLoop(rig, frames, { min: 3, max: 5, step: 3 })
  if (l.from === undefined) throw new Error('no loop in ' + take)
  const f = forward(rig, closeLoop(rig, frames, l, 20), { face: true })
  ground(rig, f)
  centre(f)
  console.log(
    name.padEnd(14),
    take.padEnd(18),
    'score',
    l.score.toFixed(2),
    'seconds',
    ((f.length - 1) / 30).toFixed(2),
  )
  return { name, frames: f, loop: true }
}

interface KeyedOptions {
  from?: number
  to?: number
  mirror?: boolean
  back?: boolean
  loop?: boolean
  speed?: number
  close?: boolean
  root?: boolean
  lie?: boolean
  stand?: boolean
  marks?: Record<string, number>
}

async function keyed(name: string, file: string, o: KeyedOptions = {}): Promise<Cut> {
  const g = await glb(file),
    clip = g.animations[0],
    src = readObject(g.scene, clip, 30, 1, bind),
    last = src.frames - 1
  let frames = fit(rig, src, UE, {
    from: Math.round((o.from ?? 0) * 30),
    to: o.to ? Math.min(last, Math.round(o.to * 30)) : last,
    mirror: o.mirror,
  })
  let root: number[] | null = null
  if (o.back) frames.reverse()
  if (o.loop) {
    ground(rig, frames)
    const v = o.speed ?? strideSpeed(rig, frames)
    console.log('  stride', v.toFixed(2))
    root = frames.map((_, i) => (v * i) / 30)
    centre(frames)
    if (o.close) frames = closeLoop(rig, frames, { from: 0, to: frames.length - 1 }, 6)
  } else if (o.root) {
    forward(rig, frames)
    root = split(frames)
  }
  if (o.lie) rest(rig, frames)
  else if (o.stand !== false) ground(rig, frames)
  console.log(name.padEnd(14), file.padEnd(18), 'seconds', ((frames.length - 1) / 30).toFixed(2), o.loop ? 'loop' : '')
  return { name, frames, root, loop: !!o.loop, marks: o.marks }
}

const clips = [
  still('idle', 'Zombie_ID'),
  still('sway', 'Drunk_ID'),
  gait('walk_reach', 'Zombie_FW'),
  gait('walk_drag', 'DragLeftLeg_FW'),
  gait('walk_drag2', 'DragRightLeg_FW'),
  gait('walk_limp', 'LimpLeft_FW'),
  gait('walk_reel', 'Drunk_FW'),
  gait('run_reach', 'Zombie_FR', { run: true, min: 0.5, max: 1.5 }),
  gait('run_drag', 'DragLeftLeg_FR', { run: true, min: 0.5, max: 1.6 }),
  gait('run_limp', 'LimpRight_FR', { run: true, min: 0.5, max: 1.6 }),
  gait('run_reel', 'Drunk_FR', { run: true, min: 0.5, max: 1.6 }),
  await keyed('sprint', 'sprint', { loop: true }),
  await keyed('run_low', 'zombie-run', { loop: true }),
  await keyed('crawl', 'crawl', { loop: true, speed: 0.9, lie: true }),
  await keyed('rise', 'zombie-rise', { stand: false }),
  await keyed('climb', 'ledge-climb-up', { from: 1.0, lie: true }),
  await keyed('swipe', 'zombie-scratch'),
  await keyed('hook', 'melee-hook'),
  await keyed('slam', 'two-handed-overhead-slam'),
  await keyed('scream', 'zombie-yell'),
  await keyed('hit_chest', 'hit-chest'),
  await keyed('hit_head', 'hit-head'),
  await keyed('die_a', 'death-a'),
  await keyed('die_b', 'death-b'),
  await keyed('die_c', 'death-c'),
  await keyed('die_d', 'death-d'),
  await keyed('up_back', 'laytoidle', { lie: true }),
  await keyed('up_front', 'death-a', { back: true, lie: true }),
]

const swipe = { clip: 'swipe', hit: 0.3, end: 1.15 },
  slam = { clip: 'slam', hit: 0.82, end: 1.45 },
  hook = { clip: 'hook', hit: 0.2, end: 0.46 }

const cast = {
  idle: ['idle', 'sway'],
  walk: ['walk_reach', 'walk_drag', 'walk_drag2', 'walk_limp'],
  run: ['run_reach', 'run_limp'],
  sprint: ['sprint', 'run_low'],
  crawl: ['crawl'],
  stare: ['scream'],
  blow: { walk: [swipe, swipe, slam], run: [swipe, slam, hook], crawl: [] },
  flinch: { head: ['hit_head'], body: ['hit_chest'], knock: ['hit_chest'] },
  death: {
    forward: ['die_a'],
    backward: ['die_b', 'die_c', 'die_d'],
    left: ['die_a', 'die_c'],
    right: ['die_a', 'die_b'],
    head: ['die_b', 'die_d'],
  },
  up: ['up_back', 'up_front'],
  climb: { up: 'climb', from: 0.62, to: 1.02 },
}

const { bin, table } = pack(rig, clips)
table.cast = cast
writeFileSync(join(out, 'clips.bin'), bin)
writeFileSync(join(out, 'clips.json'), JSON.stringify(table))
console.log('clips.bin', (bin.length / 1e6).toFixed(2), 'MB', clips.length, 'clips')
