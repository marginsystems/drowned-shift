// Fits motion from any humanoid skeleton (BVH, glTF, FBX) to the bones of the drowned. Used by clips.ts here and by the
// build script of the private motion.
//
// The game keeps one convention: in the bind pose every bone's world rotation is the identity, so a clip stores only how
// far each bone turned away from the bind pose, in the body's own axes (left is +X, up is +Y, forward is +Z).
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import type { ClipFile, RigFile } from '../../src/zombies/motion.ts'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion()
export const BODY = 23 // bones that clips drive: everything before the fingers

/** The bones of the drowned. rest: where the joints of the first body are in the bind pose. index: name -> number. */
export interface Rig extends RigFile {
  rest: THREE.Vector3[]
  index: Record<string, number>
}
/** One picture of a take: where the pelvis is, and the world rotation of each bone. */
export interface Frame {
  p: THREE.Vector3
  w: THREE.Quaternion[]
}

export function readRig(path: string): Rig {
  const j = JSON.parse(readFileSync(path, 'utf8')) as RigFile,
    rest = j.bodies[0].joints.map(p => V(...(p as [number, number, number])))
  return { ...j, rest, index: Object.fromEntries(j.bones.map((b, i) => [b, i])) }
}

// ------------------------------------------------------------ sources
// A source is { fps, frames, bones: Map name -> index, rest: { p: Vector3[], q: Quaternion[] }, at(frame, p[], q[]) } in metres.
export interface Source {
  fps: number
  frames: number
  bones: Map<string, number>
  rest: { p: THREE.Vector3[]; q: THREE.Quaternion[] }
  at(frame: number, p: THREE.Vector3[], q: THREE.Quaternion[]): void
}
export function readBVH(path: string, scale = 0.01): Source {
  const text = readFileSync(path, 'utf8'),
    cut = text.indexOf('MOTION'),
    head = text.slice(0, cut).split('\n'),
    names: string[] = [],
    parent: number[] = [],
    offset: THREE.Vector3[] = [],
    chans: string[][] = [],
    stack: number[] = []
  let end = false
  for (const raw of head) {
    const w = raw.trim().split(/\s+/)
    if (w[0] === 'ROOT' || w[0] === 'JOINT') {
      names.push(w[1])
      parent.push(stack.length ? stack.at(-1)! : -1)
      stack.push(names.length - 1)
    } else if (w[0] === 'End') {
      end = true
      names.push(names[stack.at(-1)!] + '_end')
      parent.push(stack.at(-1)!)
      stack.push(names.length - 1)
      chans[names.length - 1] = []
    } else if (w[0] === 'OFFSET') offset[stack.at(-1)!] = V(+w[1], +w[2], +w[3]).multiplyScalar(scale)
    else if (w[0] === 'CHANNELS') chans[stack.at(-1)!] = w.slice(2)
    else if (w[0] === '}') {
      stack.pop()
      end = false
    }
  }
  void end
  const body = text.slice(cut).split('\n'),
    frames = +body[1].split(':')[1],
    fps = Math.round(1 / +body[2].split(':')[1]),
    n = chans.reduce((a, c) => a + c.length, 0),
    data = new Float32Array(frames * n)
  for (let f = 0; f < frames; f++) {
    const w = body[f + 3].trim().split(/\s+/)
    for (let k = 0; k < n; k++) data[f * n + k] = +w[k]
  }
  const rp: THREE.Vector3[] = [],
    rq: THREE.Quaternion[] = []
  names.forEach((_, i) => {
    rp[i] = parent[i] < 0 ? V() : rp[parent[i]].clone().add(offset[i])
    rq[i] = Q()
  })
  const axis = { X: V(1), Y: V(0, 1), Z: V(0, 0, 1) },
    q = Q()
  return {
    fps,
    frames,
    bones: new Map(names.map((b, i) => [b, i])),
    rest: { p: rp, q: rq },
    at(f, p, r) {
      let k = f * n
      for (let i = 0; i < names.length; i++) {
        const l = V().copy(offset[i])
        r[i] = Q()
        for (const c of chans[i]) {
          const x = data[k++]
          if (c.endsWith('position')) l[c[0].toLowerCase() as 'x' | 'y' | 'z'] = x * scale
          else r[i].multiply(q.setFromAxisAngle(axis[c[0] as 'X' | 'Y' | 'Z'], (x * Math.PI) / 180))
        }
        if (parent[i] < 0) p[i] = l
        else {
          p[i] = l.applyQuaternion(r[parent[i]]).add(p[parent[i]])
          r[i].premultiply(r[parent[i]])
        }
      }
    },
  }
}

// Anything three.js can load: a root object and one clip. The bind pose is the pose the file opens in, unless rest is given.
export function readObject(
  root: THREE.Object3D,
  clip: THREE.AnimationClip,
  fps = 30,
  scale = 1,
  restRoot = root,
): Source {
  const nodes: THREE.Object3D[] = [],
    take = (from: THREE.Object3D, p: THREE.Vector3[], q: THREE.Quaternion[]) => {
      from.updateMatrixWorld(true)
      const s = V()
      names.forEach((b, i) => {
        const o = from.getObjectByName(b)
        p[i] = V()
        q[i] = Q()
        ;(o ?? from).matrixWorld.decompose(p[i], q[i], s)
        p[i].multiplyScalar(scale)
      })
    }
  root.traverse(o => {
    if (o.name && ((o as THREE.Bone).isBone || !(o as THREE.Mesh).isMesh)) nodes.push(o)
  })
  const names = nodes.map(o => o.name),
    rest: Source['rest'] = { p: [], q: [] }
  take(restRoot, rest.p, rest.q)
  const mixer = new THREE.AnimationMixer(root),
    act = mixer.clipAction(clip)
  act.setLoop(THREE.LoopOnce, 1)
  act.clampWhenFinished = true
  act.play()
  return {
    fps,
    frames: Math.max(2, Math.round(clip.duration * fps) + 1),
    bones: new Map(names.map((b, i) => [b, i])),
    rest,
    at(f, p, q) {
      mixer.setTime(Math.min(f / fps, clip.duration - 1e-5))
      take(root, p, q)
    },
  }
}

// ------------------------------------------------------------ maps: our bone -> theirs
export const UE: Record<string, string> = Object.fromEntries(
  [
    'pelvis',
    'spine_01',
    'spine_02',
    'spine_03',
    'neck_01',
    'head',
    ...['l', 'r'].flatMap(s =>
      ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'].map(b => `${b}_${s}`),
    ),
  ].map(b => [b, b]),
)
const sided = (l: string, r: string, f: (side: string) => Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    [
      ['l', l],
      ['r', r],
    ].flatMap(([s, t]) => Object.entries(f(t)).map(([a, b]) => [`${a}_${s}`, b])),
  )
export const STYLE100: Record<string, string> = {
  pelvis: 'Hips',
  spine_01: 'Chest',
  spine_02: 'Chest2',
  spine_03: 'Chest4',
  neck_01: 'Neck',
  head: 'Head',
  ...sided('Left', 'Right', t => ({
    clavicle: t + 'Collar',
    upperarm: t + 'Shoulder',
    lowerarm: t + 'Elbow',
    hand: t + 'Wrist',
    thigh: t + 'Hip',
    calf: t + 'Knee',
    foot: t + 'Ankle',
    ball: t + 'Toe',
  })),
}
export const MIXAMO: Record<string, string> = {
  pelvis: 'mixamorigHips',
  spine_01: 'mixamorigSpine',
  spine_02: 'mixamorigSpine1',
  spine_03: 'mixamorigSpine2',
  neck_01: 'mixamorigNeck',
  head: 'mixamorigHead',
  ...sided('Left', 'Right', t => ({
    clavicle: `mixamorig${t}Shoulder`,
    upperarm: `mixamorig${t}Arm`,
    lowerarm: `mixamorig${t}ForeArm`,
    hand: `mixamorig${t}Hand`,
    thigh: `mixamorig${t}UpLeg`,
    calf: `mixamorig${t}Leg`,
    foot: `mixamorig${t}Foot`,
    ball: `mixamorig${t}ToeBase`,
  })),
}

// ------------------------------------------------------------ fitting
const NEXT: Record<string, string> = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' }
/** World rotations away from the bind pose and the pelvis position, for the frames from..to at 30 fps. */
export function fit(
  rig: Rig,
  src: Source,
  map: Record<string, string>,
  {
    from = 0,
    to = src.frames - 1,
    fps = 30,
    mirror = false,
  }: { from?: number; to?: number; fps?: number; mirror?: boolean | undefined } = {},
): Frame[] {
  const n = BODY,
    at = (b: string) => rig.index[b],
    ours = (b: string) => rig.rest[at(b)],
    theirs = (b: string) => src.bones.get(map[b])!
  for (const b of Object.keys(map)) if (theirs(b) === undefined) throw new Error('missing bone ' + map[b])
  // Turn that takes our limb onto theirs while both stand in their bind poses.
  const align: Record<string, THREE.Quaternion> = {}
  for (const [b, i] of Object.entries(map)) {
    void i
    const [part, s] = b.split('_'),
      next = NEXT[part] && `${NEXT[part]}_${s}`
    align[b] = Q()
    if (next)
      align[b].setFromUnitVectors(
        ours(next).clone().sub(ours(b)).normalize(),
        src.rest.p[theirs(next)].clone().sub(src.rest.p[theirs(b)]).normalize(),
      )
  }
  align.hand_l = align.lowerarm_l.clone()
  align.hand_r = align.lowerarm_r.clone()
  const inv = Object.fromEntries(Object.keys(map).map(b => [b, src.rest.q[theirs(b)].clone().invert()]))
  const low = Math.min(...['ball_l', 'ball_r', 'foot_l', 'foot_r'].map(b => src.rest.p[theirs(b)].y)),
    hip = src.rest.p[theirs('thigh_l')].y,
    ankle = src.rest.p[theirs('foot_l')].y
  const reach = hip - ankle,
    our = ours('thigh_l').y - ours('foot_l').y,
    k = our / reach
  const count = Math.max(2, Math.round(((to - from) / src.fps) * fps) + 1),
    out: Frame[] = []
  const p: THREE.Vector3[] = [],
    q: THREE.Quaternion[] = [],
    p2: THREE.Vector3[] = [],
    q2: THREE.Quaternion[] = []
  for (let f = 0; f < count; f++) {
    const x = Math.min(to, from + (f / fps) * src.fps),
      a = Math.floor(x),
      t = x - a
    src.at(a, p, q)
    if (t > 1e-4 && a < src.frames - 1) {
      src.at(a + 1, p2, q2)
      for (let i = 0; i < p.length; i++) {
        p[i].lerp(p2[i], t)
        q[i].slerp(q2[i], t)
      }
    }
    const w = Array.from({ length: n }, Q)
    for (const b of Object.keys(map)) w[at(b)].copy(q[theirs(b)]).multiply(inv[b]).multiply(align[b])
    w[at('jaw')].copy(w[at('head')])
    // Pelvis: height above the ankles is kept as a share of the leg, so that a crouch stays a crouch.
    const pel = p[theirs('pelvis')].clone(),
      rel = pel.clone().sub(src.rest.p[theirs('pelvis')]).multiplyScalar(k),
      P = V(rel.x, ours('pelvis').y + rel.y, rel.z)
    const frame = { p: P, w }
    // The feet go where theirs went: solve each leg for the scaled ankle.
    for (const s of ['l', 'r']) {
      const theirAnkle = p[theirs('foot_' + s)],
        hipT = p[theirs('thigh_' + s)],
        hipO = joint(rig, frame, at('thigh_' + s)),
        goal = hipO.clone().add(theirAnkle.clone().sub(hipT).multiplyScalar(k))
      goal.y = ours('foot_' + s).y + (theirAnkle.y - ankle) * k + 0
      leg(rig, frame, s, goal)
    }
    out.push(frame)
  }
  void low
  if (mirror) out.forEach(f => flip(rig, f))
  return out
}
function flip(rig: Rig, f: Frame) {
  const w = f.w.map(q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w))
  f.p.x *= -1
  rig.bones.slice(0, BODY).forEach((b, i) => {
    const o = b.endsWith('_l') ? b.slice(0, -1) + 'r' : b.endsWith('_r') ? b.slice(0, -1) + 'l' : b
    f.w[i] = w[rig.index[o]]
  })
}
/** World position of one joint in a frame. */
export function joint(rig: Rig, f: Frame, i: number): THREE.Vector3 {
  if (i === 0) return f.p.clone()
  const p = rig.parent[i]
  return joint(rig, f, p).add(rig.rest[i].clone().sub(rig.rest[p]).applyQuaternion(f.w[p]))
}
/** Two-bone solve: turns thigh and calf so that the ankle reaches goal, keeping the plane of the knee. */
export function leg(rig: Rig, f: Frame, s: string, goal: THREE.Vector3) {
  const ix = (b: string) => rig.index[b + '_' + s],
    T = ix('thigh'),
    C = ix('calf'),
    F = ix('foot'),
    h = joint(rig, f, T),
    k = joint(rig, f, C),
    a = joint(rig, f, F),
    l1 = k.distanceTo(h),
    l2 = a.distanceTo(k)
  const to = goal.clone().sub(h),
    d = Math.min(to.length(), (l1 + l2) * 0.9995)
  to.normalize()
  const now = a.clone().sub(h).normalize(),
    swing = Q().setFromUnitVectors(now, to)
  f.w[T].premultiply(swing)
  f.w[C].premultiply(swing)
  const k1 = joint(rig, f, C),
    a1 = joint(rig, f, F),
    bend = k1.clone().sub(h),
    side = bend.clone().addScaledVector(to, -bend.dot(to))
  if (side.lengthSq() < 1e-8) side.set(0, 0, 1).applyQuaternion(f.w[T])
  side.normalize()
  const c = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1),
    knee = h
      .clone()
      .addScaledVector(to, c * l1)
      .addScaledVector(side, Math.sqrt(1 - c * c) * l1)
  f.w[T].premultiply(Q().setFromUnitVectors(k1.sub(h).normalize(), knee.clone().sub(h).normalize()))
  const a2 = joint(rig, f, F),
    k2 = joint(rig, f, C)
  void a1
  f.w[C].premultiply(
    Q().setFromUnitVectors(a2.sub(k2).normalize(), h.clone().addScaledVector(to, d).sub(k2).normalize()),
  )
}

// ------------------------------------------------------------ cleaning
const heading = (q: THREE.Quaternion) => {
  const f = V(0, 0, 1).applyQuaternion(q)
  return Math.atan2(f.x, f.z)
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  up = V(0, 1, 0)
/** Turns the take so that it travels along +Z, and starts at the origin. face: by where it looks, not by where it goes. */
export function forward(_rig: Rig, frames: Frame[], { face = false }: { face?: boolean } = {}) {
  const n = frames.length,
    a = frames[0].p,
    b = frames[n - 1].p,
    travel = Math.hypot(b.x - a.x, b.z - a.z)
  const yaw =
    !face && travel > 0.5
      ? Math.atan2(b.x - a.x, b.z - a.z)
      : frames.reduce((s, f) => s + Math.sin(heading(f.w[0])), 0) === 0
        ? 0
        : Math.atan2(
            frames.reduce((s, f) => s + Math.sin(heading(f.w[0])), 0),
            frames.reduce((s, f) => s + Math.cos(heading(f.w[0])), 0),
          )
  const r = Q().setFromAxisAngle(up, -yaw),
    o = V(a.x, 0, a.z)
  for (const f of frames) {
    f.p.sub(o).applyQuaternion(r)
    f.w.forEach(q => q.premultiply(r))
  }
  return frames
}
const FEATURE = [
  'pelvis',
  'neck_01',
  'head',
  'hand_l',
  'hand_r',
  'calf_l',
  'calf_r',
  'foot_l',
  'foot_r',
  'ball_l',
  'ball_r',
]
/** Where a loop begins and ends, in frames. The less the score, the better the two fit. */
export interface Loop {
  score: number
  from: number
  to: number
}
/** Best place to cut a loop: the two ends look and move alike, and the way between is straight. */
export function findLoop(
  rig: Rig,
  frames: Frame[],
  { min = 0.8, max = 2.6, fps = 30, step = 2 } = {},
): Loop | { score: number; from?: undefined } {
  const ids = FEATURE.map(b => rig.index[b]),
    pts = frames.map(f => {
      const y = heading(f.w[0]),
        r = Q().setFromAxisAngle(up, -y)
      return ids.map(i => {
        const p = joint(rig, f, i)
        p.x -= f.p.x
        p.z -= f.p.z
        return p.applyQuaternion(r)
      })
    }),
    yaw = frames.map(f => heading(f.w[0]))
  let best: Loop | { score: number; from?: undefined } = { score: Infinity }
  for (let i = 1; i < frames.length - min * fps - 2; i += step)
    for (let j = i + Math.round(min * fps); j < Math.min(frames.length - 1, i + max * fps); j++) {
      let s = 0
      for (let k = 0; k < ids.length; k++) {
        s += pts[i][k].distanceTo(pts[j][k])
        if (s > best.score) break
        const a = V().subVectors(pts[i + 1][k], pts[i - 1][k]),
          b = V().subVectors(pts[j + 1][k], pts[j - 1][k])
        s += a.distanceTo(b) * 1.5
      }
      s += Math.abs(wrap(yaw[i] - yaw[j])) * 3
      if (s < best.score) best = { score: s, from: i, to: j }
    }
  return best
}
/** Cuts frames from..to and bends the end onto the start, so that the last frame equals the first plus the travel. */
export function closeLoop(_rig: Rig, frames: Frame[], { from, to }: { from: number; to: number }, ease = 9): Frame[] {
  const cut = frames.slice(from, to + 1).map(f => ({ p: f.p.clone(), w: f.w.map(q => q.clone()) })),
    n = cut.length - 1,
    first = cut[0],
    last = cut[n]
  const dy = wrap(heading(last.w[0]) - heading(first.w[0]))
  // Slow drift of the heading, spread over the loop.
  cut.forEach((f, i) => {
    const r = Q().setFromAxisAngle(up, (-dy * i) / n)
    f.w.forEach(q => q.premultiply(r))
  })
  const off = last.w.map((q, i) => {
      void q
      return first.w[i].clone().multiply(cut[n].w[i].clone().invert())
    }),
    h = first.p.y - last.p.y,
    side = first.p.x - last.p.x
  for (let i = 0; i <= n; i++) {
    const t = Math.max(0, (i - (n - ease)) / ease),
      e = t * t * (3 - 2 * t)
    cut[i].w.forEach((q, b) => q.premultiply(Q().slerp(off[b], e)))
    cut[i].p.y += h * e
    cut[i].p.x += side * (i / n)
  }
  return cut
}
/** Takes the travel along Z (and X for one-shots) out of the pose and returns it as a curve in metres. */
export function split(frames: Frame[], { sway = true } = {}) {
  const n = frames.length,
    x0 = frames[0].p.x,
    z = frames.map(f => f.p.z),
    total = z[n - 1] - z[0]
  // The body leans and catches up within a step: the root moves with the pelvis, smoothed over about a third of a second.
  const root = z.map((_, i) => {
    let s = 0,
      w = 0
    for (let k = -5; k <= 5; k++) {
      let j = i + k,
        add = 0
      if (Math.abs(total) > 0.3) {
        while (j < 0) {
          j += n - 1
          add -= total
        }
        while (j > n - 1) {
          j -= n - 1
          add += total
        }
      } else j = Math.min(n - 1, Math.max(0, j))
      const g = Math.exp((-k * k) / 10)
      s += (z[j] + add) * g
      w += g
    }
    return s / w
  })
  const r0 = root[0]
  frames.forEach((f, i) => {
    f.p.z -= root[i]
    if (!sway) f.p.x -= x0
  })
  return root.map(r => r - r0)
}
/** Puts the middle of a loop over the root, so that the body stands where the game thinks it stands. */
export function centre(frames: Frame[]) {
  const n = frames.length,
    x = frames.reduce((s, f) => s + f.p.x, 0) / n,
    z = frames.reduce((s, f) => s + f.p.z, 0) / n
  for (const f of frames) {
    f.p.x -= x
    f.p.z -= z
  }
  return frames
}
/** Metres a second at which a gait that was keyed on the spot walks: how fast the standing sole slides back. */
export function strideSpeed(rig: Rig, frames: Frame[]) {
  let s = 0,
    n = 0
  for (let i = 1; i < frames.length; i++)
    for (const k of ['l', 'r']) {
      const b = rig.index['ball_' + k],
        a = joint(rig, frames[i - 1], b),
        c = joint(rig, frames[i], b)
      if (Math.min(a.y, c.y) - rig.rest[b].y < 0.035 && c.z < a.z) {
        s += (a.z - c.z) * 30
        n++
      }
    }
  return n ? s / n : 0
}
/** Keeps the soles on the floor: lifts what is under it, and in clips that stand, sets the lowest sole to it. */
export function ground(rig: Rig, frames: Frame[], { stand = true } = {}) {
  const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map(b => rig.index[b])
  let low = Infinity
  for (const f of frames) for (const i of feet) low = Math.min(low, joint(rig, f, i).y - rig.rest[i].y)
  if (stand)
    frames.forEach(f => {
      f.p.y -= low
    })
  return low
}
/** Each frame on its own: the lowest joint touches the floor. For what lies, crawls or crouches. */
export function rest(rig: Rig, frames: Frame[], pad = 0.055) {
  const ids = [
    'foot_l',
    'foot_r',
    'ball_l',
    'ball_r',
    'calf_l',
    'calf_r',
    'hand_l',
    'hand_r',
    'pelvis',
    'spine_02',
  ].map(b => rig.index[b])
  const y = frames.map(f => Math.min(...ids.map(i => joint(rig, f, i).y)))
  frames.forEach((f, i) => {
    let s = 0,
      w = 0
    for (let k = -2; k <= 2; k++) {
      const j = Math.min(y.length - 1, Math.max(0, i + k))
      s += y[j]
      w++
    }
    f.p.y -= s / w - pad
  })
}

// ------------------------------------------------------------ file
/** One clip to write. root: how far the travel is at each frame, in metres. */
export interface Cut {
  name: string
  frames: Frame[]
  root?: number[] | null
  loop?: boolean
  marks?: Record<string, number> | undefined
}
/** clips: { name, frames, root: number[], loop, marks } -> clips.bin and its table. Rotations are local, 16 bit. */
export function pack(rig: Rig, clips: Cut[]): { bin: Buffer; table: ClipFile } {
  const bytes: Buffer[] = [],
    table: ClipFile['clips'] = [],
    per = 3 + BODY * 4 + 2
  let at = 0
  for (const c of clips) {
    const n = c.frames.length,
      a = new Int16Array(n * per)
    let prev: THREE.Quaternion[] | null = null
    c.frames.forEach((f, i) => {
      const o = i * per
      a[o] = Math.round(f.p.x * 8192)
      a[o + 1] = Math.round(f.p.y * 8192)
      a[o + 2] = Math.round(f.p.z * 8192)
      const loc = f.w.map((q, b) => (rig.parent[b] < 0 ? q.clone() : f.w[rig.parent[b]].clone().invert().multiply(q)))
      loc.forEach((q, b) => {
        q.normalize()
        if (prev && prev[b].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
        a.set(
          [q.x, q.y, q.z, q.w].map(v => Math.round(v * 32767)),
          o + 3 + b * 4,
        )
      })
      prev = loc
      a[o + per - 2] = Math.round((c.root?.[i] ?? 0) * 4096)
      a[o + per - 1] = contact(rig, c, i)
    })
    table.push({
      name: c.name,
      at,
      frames: n,
      loop: !!c.loop,
      travel: +(c.root?.at(-1) ?? 0).toFixed(4),
      ...(c.marks ? { marks: c.marks } : {}),
    })
    at += a.length
    bytes.push(Buffer.from(a.buffer))
  }
  return { bin: Buffer.concat(bytes), table: { fps: 30, bones: BODY, per, clips: table } }
}
/** Bit 1: the left sole stands, bit 2: the right. It is near the floor and, with the travel added back, does not move. */
function contact(rig: Rig, c: Cut, i: number) {
  let bits = 0
  const n = c.frames.length
  ;['l', 'r'].forEach((s, k) => {
    const b = rig.index['ball_' + s],
      a = rig.index['foot_' + s],
      j0 = Math.max(0, i - 1),
      j1 = Math.min(n - 1, i + 1),
      p0 = joint(rig, c.frames[j0], b),
      p1 = joint(rig, c.frames[j1], b),
      p = joint(rig, c.frames[i], b),
      h = Math.min(p.y - rig.rest[b].y, joint(rig, c.frames[i], a).y - rig.rest[a].y)
    const v = Math.hypot(p1.x - p0.x, p1.z + (c.root?.[j1] ?? 0) - p0.z - (c.root?.[j0] ?? 0)) / ((j1 - j0) / 30)
    if (h < 0.045 && v < 0.42) bits |= 1 << k
  })
  return bits
}
