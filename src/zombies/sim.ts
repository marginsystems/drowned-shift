// The life of the drowned: rise, window, chase, attack, death. No drawing, no clock, no Math.random: it runs in Node.
import * as THREE from 'three'
import type { Ctx, Events, Gait, HitPart, Stations, WindowSpot, Zombies, ZombieHit, ZombieView } from '../contract.ts'
import { STEP } from '../contract.ts'
import { Clasp, clasp, follow, lean } from './clasp.ts'
import { choose, start as startDeath, Way, type Case } from './death.ts'
import { P } from './points.ts'
import { begin as startFall, BONE, fall, faceUp, Fall, type Hurt } from './fall.ts'
import { Heft } from './heft.ts'
import { Heap, held as lies, wake } from './heap.ts'
import { B, BODY, BONES, Fade, Pose, conj, limb, match, mul, place, rotate, sample, solve, travel, type Blow, type Body, type Cast, type Clip, type Rig, long, turn } from './motion.ts'
import { boneAt, part, reachOf, sweep, thick, tip } from './hits.ts'
import { APART, ARMS, ATTACK, BROKEN, CLAW, CORPSE, SWIPE, DEAD, DEATH, DOWN, FACE, FAN, GAITS, GRIP, HEIGHT, LISTEN, MAX, PLANKS, POUR, POURED, QUICKER, RADIUS, RATE, RISE, SILL, SLOTS, SPRING, STAGGER, STRIDE, STUCK, TURN, WINDOW, WOUND } from './tuning.ts'
import { LOOKS } from './outfits.ts'
import { type Doing, Face } from './face.ts'
import { Swings } from './swing.ts'
import { attend, eyes, luck, prop, rouse } from './scare.ts'
import { twist, WRONGS } from './wrong.ts'
import { Kind, Wounds } from './wounds.ts'

export type SimCtx = Pick<Ctx, 'bus' | 'now' | 'random' | 'world' | 'player' | 'rules'> & { stations?: Pick<Stations, 'grip'> }
export const enum Mode { Rise, Approach, Pull, Climb, Chase, Stare, Attack, Stagger, Down, Up, Dying }
const VIEW = ['outside', 'outside', 'window', 'window', 'chase', 'chase', 'attack', 'stagger', 'stagger', 'stagger', 'dying'] as const
const WAYS = 48

interface Win { spot: WindowSpot; ix: number; iz: number; sx: number; sz: number; from: number; front: (Drowned | null)[]; climber: Drowned | null; pitch: number; deep: number; high: Float32Array; users: number }

export class Drowned implements ZombieView {
  id = 0; position = new THREE.Vector3(); yaw = 0; gait: Gait = 'walk'; state: ZombieView['state'] = 'gone'; health = 0
  mode = Mode.Dying; since = 0; full = 1; damage = 34; body = -1; size = 1; seed = 0; speed = 1; quick = 1
  // motion
  clip!: Clip; at = 0; rate = 1; fadeIn = new Fade(); shown = new Pose(); was = new Pose(); layer = new Float32Array(BODY * 3)
  wq = new Float32Array(BONES * 4); wp = new Float32Array(BONES * 3); pq = new Float32Array(BONES * 4); pp = new Float32Array(BONES * 3); snap = true
  spring = new Float32Array(BODY * 3); fling = new Float32Array(BODY * 3); dip = 0; dipping = 0
  look = 0; tilt = 0; raise = 0; across = 0; twitchAt = 0; curlL = 0.5; curlR = 0.5; soles = 0; plant = new Float32Array(6); planted = new Float32Array(2); step = new Float32Array(2); vy = 0
  /** How fast it turns (radians a second) and in which step it last did, how far its shoulders are behind its hips, how far it leans into the turn and ahead, its speed as two springs follow it, and which way each foot that stands points, in the world. */
  veer = 0; veered = 0; lag = 0; bank = 0; ahead = 0; soon = 0; late = 0; heading = new Float32Array(2); leadX = 0; leadZ = 0
  hands = 0; handX = 0; handY = 0; handZ = 0; grip = 0; gripX = 0; gripY = 0; gripZ = 0; elbows = new Float32Array(36); heft = new Heft(); bent = new Float32Array(6); free = new Float32Array(6); pace = 0; going = 0; slip = new Float32Array(BONES * 3); slips = 0; grope = 0; gropeX = 0; gropeY = 0; gropeZ = 0; palm = false; faceX = 0; faceY = 0; faceZ = 0
  /** What is broken in it, on which side, and how much of that shows now. */
  outfit = 0; wrong = 0; mirror = false; shows = 0; lane = 0
  /** How much of the storm outside lies on it. */
  moon = 1
  /** Where the eyes look, in the space of the head: to its left and up, in radians. And the point in the world that the head follows. */
  gaze = new Float32Array(2); see = new Float32Array(3)
  /** Its hands on a plank. And how high its head is without what the body does for them. */
  clasp = new Clasp(); brow = 0; holds = false
  face = new Face(); swings = new Swings()
  /** Where it was a step ago and which way it faced, how fast it went and turned: x, z, yaw, and the speeds of those. */
  went = new Float32Array(6)
  /** Listening: 1 about to, 2 at it. How far its head is tilted, until when it is in more of a hurry, and whether it has seen you yet. */
  hark = 0; cock = 0; keen = 0; seen = false
  /** Seconds since its hand is on its way to the sill, before the body. And whether you have caught it at that: then it comes the ordinary way. */
  creep = 0; caught = false
  /** Playing dead: 1 it lies there, 2 it has you. Seconds since then, and how much of the arm follows. */
  feign = 0; grab = 0; grabs = 0
  // mind
  way = new Float32Array(WAYS * 3); ways = 0; leg = 0; wayAt = 0; left = 0; direct = false
  win: Win | null = null; spotIx = -1; rowX = 0; until = 0; struck = false; wind = 0; nextBlow = 0; stared = false; stareAt = 0; staggerAt = -9; growlAt = 0; pulled = 0
  markX = 0; markY = 0; markZ = 0; markAt = 0; from = new THREE.Vector3()
  hurtLeg = [0, 0]; gone = new Float32Array(BONES); lost = 0; fade = 0; wet = 1; pushX = 0; pushZ = 0; deadAt = 0; downAt = 0; pinned = 0; pin = new THREE.Vector3(); struckBy = new THREE.Vector3(0, 0, 1)
  fall = new Fall(); nextTear = 0; wounds = new Wounds(); over = false; lift = 0
  /** Turned about the hips, which are at this height: how it hangs over a sill. */
  perched = false; pitch = 0; perch = 0; pourY = 0; pourP = 0; hoist = 0; blows: Blow | null = null
  get alive() { return this.mode !== Mode.Dying }
}
const NEW = new Drowned()
/** Where a blast tears: a bone, and the joint it runs to. */
const TEARS: [number, number][] = [[B.spine2, B.neck], [B.thighL, B.calfL], [B.thighR, B.calfR], [B.pelvis, B.spine2], [B.armL, B.foreL], [B.armR, B.foreR], [B.calfL, B.footL], [B.calfR, B.footR]]
/** Makes one that is used again like a new one, in everything it has and without a new object: a list of what to clear would miss the next thing that is added. */
function renew<T extends object>(old: T, from: T) {
  for (const k in from) { const a = old[k], b = from[k]; if (b instanceof Float32Array) (a as Float32Array).set(b); else if (b && typeof b === 'object') renew(a as object, b); else old[k] = b }
}

const DOING: Doing = { alive: true, attack: false, stare: false, hurt: false, feign: false, pace: 0 }
/** What is heard when it comes down: the trunk with the first of its points, the hands, the knees. The event is used again and again. */
const LANDS = [[P.pelvis, P.chest, P.armL, P.armR, P.thighL, P.thighR], [P.handL], [P.handR], [P.calfL], [P.calfR]], LAND: Events['zombie:land'] = { id: 0, part: 'body', at: new THREE.Vector3(), surface: 'concrete', speed: 0 }
const V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), NEXT = new Pose(), THEN = new Pose(), TQ = new Float32Array(BONES * 4), TP = new Float32Array(BONES * 3), HURT: Hurt = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, push: 0 }
/** No change of speed in one step counts for more than this. */
const jerk = (v: number) => Math.min(ARMS.most, Math.max(-ARMS.most, v))
const wrap = (a: number) => a > Math.PI ? a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI)) : a < -Math.PI ? a + 2 * Math.PI * Math.ceil((-a - Math.PI) / (2 * Math.PI)) : a
const SPINE = [B.spine1, B.spine2, B.spine3], SHARE = [0.3, 0.35, 0.35]
const NECK = [B.spine3, B.neck, B.head], BEND = [0.16, 0.4, 0.44] // what carries the face, and how much of its turn each takes
const smooth = (u: number) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u) }
const span = (r: [number, number], k: number) => r[0] + (r[1] - r[0]) * k
const SPRUNG = [B.spine1, B.spine2, B.spine3, B.neck, B.head, B.armL, B.armR, B.foreL, B.foreR, B.thighL, B.thighR, B.calfL, B.calfR]

/** `even`: the set whose gaits set the pace, when `cast` brings others. Whoever has the other clips gets the same game. */
export function createSim(ctx: SimCtx, rig: Rig, clips: Map<string, Clip>, cast: Cast, even: Cast = cast) {
  const all = Array.from({ length: SLOTS }, () => new Drowned()), list: Drowned[] = [], wins = new Map<string, Win>()
  const heap = new Heap(), ways = new Uint8Array(2), CASE: Case = { part: 'chest', going: 0, behind: false, last: false } // the last two ways to die
  let ids = 0, alive = 0, tick = 0, blowAt = 0, harkAt = LISTEN.first, harker: Drowned | null = null, feignAt = CORPSE.first, corpse: Drowned | null = null // each of the two is one at a time
  const pool = Array.from({ length: 96 }, () => new THREE.Vector3()); let pi = 0
  const point = (x: number, y: number, z: number) => pool[pi++ % pool.length].set(x, y, z)
  const clip = (n: string) => clips.get(n) ?? clips.get('idle')!
  const chance = (p: number) => ctx.random() < p, between = (r: [number, number]) => span(r, ctx.random())

  // ---------------------------------------------------------- clips
  function play(z: Drowned, name: string, seconds: number, at = 0, rate = 1) { const c = clip(name); sample(c, at, NEXT); sample(c, at + STEP * rate, THEN); z.fadeIn.begin(z.shown, NEXT, seconds, z.was, THEN, STEP); z.clip = c; z.at = at; z.rate = rate }
  const oneOf = <T>(a: T[]) => a[Math.floor(ctx.random() * a.length)]
  function gaitClip(z: Drowned, from = cast) { const names = from[z.gait]; return names[Math.floor(z.seed * 977) % names.length] }
  /** The pace at which this clip covers the ground as fast as the body goes already. */
  function kept(z: Drowned, c: Clip) { const own = c.speed * z.size * rig.bodies[z.body].hip; return own > 0.05 ? Math.min(RATE[1], z.going / own) : 1 }
  /** How long the strides are that this one has in the even set, against those of c. How fast and how slow it can go, and how soon it is that fast or stands, are measured in those: a gait with longer strides must not bring it sooner. */
  function like(z: Drowned, c: Clip) { return c.speed > 0.05 && cast !== even ? clip(gaitClip(z, even)).speed / c.speed : 1 }
  /** Goes on, or into, the gait at about this many metres a second. What slows or hurries it takes a moment to do so. */
  const PACE = 8 * STEP, BRAKE = 14, start = TURN.start
  function stride(z: Drowned, speed: number, fade = 0.28) {
    const name = z.clip.travel > 0.05 && z.clip.loop && cast[z.gait].includes(z.clip.name) ? z.clip.name : gaitClip(z), c = clip(name)
    const fresh = z.clip !== c; if (fresh) { z.pace = kept(z, c); play(z, name, fade, c.loop ? match(c, z.shown) : 0, z.pace) }
    const l = like(z, c), own = c.speed * z.size * rig.bodies[z.body].hip, to = Math.min(RATE[1], RATE[1] * l, Math.max(RATE[0] * l, own > 0.05 ? speed / own : 1)), step = PACE * l; z.pace += Math.max(-step, Math.min(start[z.gait] * STEP * l, to - z.pace)); z.rate = z.pace * (1 + BROKEN[z.gait].lurch * Math.sin(ctx.now * 1.7 + z.seed * 60) * Math.sin(ctx.now * 0.73 + z.seed * 170))
  }
  function stand(z: Drowned, fade = 0.35) { const c = z.gait === 'crawl', n = c ? gaitClip(z) : cast.idle[Math.floor(z.seed * 631) % cast.idle.length]; if (z.clip !== clip(n)) play(z, n, fade, z.seed * 2); if (c) z.rate = z.pace = 0; else z.rate = 1 }
  function enter(z: Drowned, m: Mode) { z.mode = m; z.since = 0; z.state = VIEW[m] }
  function growl(z: Drowned, mood: 'idle' | 'chase' | 'attack' | 'hurt' | 'scream') { z.face.say(mood); z.growlAt = ctx.now + 2.5 + ctx.random() * 6; ctx.bus.emit('zombie:growl', { id: z.id, at: point(z.wp[B.head * 3], z.wp[B.head * 3 + 1], z.wp[B.head * 3 + 2]), mood }) }

  // ---------------------------------------------------------- windows
  function windowOf(s: WindowSpot): Win {
    let w = wins.get(s.id); if (w) return w
    const ix = -Math.sin(s.yaw), iz = -Math.cos(s.yaw), n = Math.max(1, Math.min(3, Math.floor((s.width + 0.15) / WINDOW.gap)))
    w = { spot: s, ix, iz, sx: iz, sz: -ix, from: Math.max(1, (s.position.x - s.outside.x) * ix + (s.position.z - s.outside.z) * iz), front: Array.from({ length: n }, () => null), climber: null, pitch: 0.2, deep: 0.12, high: new Float32Array(17), users: 0 }
    const top = ctx.world.ray(V.set(s.position.x, s.position.y + s.sill + 0.2, s.position.z), D.set(0, 1, 0), 2.4); w.pitch = (top ? top.distance + 0.2 : 1.25) / PLANKS.length
    const side = s.width / 2 + 0.12, wall = ctx.world.ray(V.set(s.position.x + ix * 0.9 + iz * side, s.position.y + s.sill + 0.5, s.position.z + iz * 0.9 - ix * side), D.set(-ix, 0, -iz), 1.2); if (wall) w.deep = Math.max(0, 0.9 - wall.distance) // to the face that the planks are nailed to
    // The ground on the way in: looked up once, so that they walk on it and not on a straight line.
    for (let i = 0; i <= 16; i++) { const u = i / 16, d = w.from * (1 - u) + WINDOW.front * u, line = s.outside.y + (s.position.y - s.outside.y) * u, h = ctx.world.ray(V.set(s.position.x - ix * d, line + 1, s.position.z - iz * d), D.set(0, -1, 0), 2.4); w.high[i] = h ? h.point.y : line }
    wins.set(s.id, w); return w
  }
  const ground = (w: Win, d: number) => { const u = Math.min(1, Math.max(0, (w.from - d) / Math.max(0.01, w.from - WINDOW.front))) * 16, i = Math.min(15, u | 0); return w.high[i] + (w.high[i + 1] - w.high[i]) * (u - i) }
  const boards = (w: Win) => ctx.rules.boards.get(w.spot.id) ?? 0
  const slotX = (w: Win, k: number) => (k - (w.front.length - 1) / 2) * WINDOW.gap
  function leaveWindow(z: Drowned) { const w = z.win; if (!w) return; if (z.spotIx >= 0 && w.front[z.spotIx] === z) w.front[z.spotIx] = null; if (w.climber === z) w.climber = null; w.users--; z.win = null; z.spotIx = -1 }
  function begin(z: Drowned, s: WindowSpot) {
    const w = windowOf(s); leaveWindow(z); z.win = w; w.users++; z.rowX = (ctx.random() - 0.5) * Math.min(3, Math.max(1, s.width + 1))
    const back = ctx.random() * 0.8; z.position.set(s.position.x - w.ix * (w.from + back) + w.sx * z.rowX, s.outside.y - RISE.under, s.position.z - w.iz * (w.from + back) + w.sz * z.rowX)
    z.yaw = s.yaw + (ctx.random() - 0.5) * 0.7; z.until = between(RISE.seconds); z.stareAt = 0.35 + ctx.random() * 0.2; z.wind = between(RISE.stare); z.markAt = ctx.now; z.snap = true; z.ways = 0
    enter(z, Mode.Rise)
  }

  function spawn(at: WindowSpot, o: { health: number; gait: Gait; damage: number }): number | null {
    if (alive >= MAX) return null
    let z = all.find(a => a.body < 0)
    if (!z) { const dead = list.filter(a => !a.alive).sort((a, b) => a.deadAt - b.deadAt)[0]; if (!dead) return null; free(dead); z = dead }
    const g = GAITS[o.gait]
    renew(z, NEW); z.id = ++ids; z.gait = o.gait; z.health = z.full = o.health; z.damage = o.damage; z.seed = ctx.random(); z.body = figure(); z.size = 0.92 + ctx.random() * 0.14
    z.quick = Math.min(QUICKER.most, 1 + QUICKER.perTide * Math.max(0, ctx.rules.tide - 1)); z.speed = between(g.speed) * z.quick
    z.layer.fill(0); z.spring.fill(0); z.fling.fill(0); z.gone.fill(0); z.dip = z.dipping = 0; z.look = z.raise = z.across = 0; z.tilt = (ctx.random() - 0.5) * 0.9; z.twitchAt = ctx.now + ctx.random() * 3; z.grope = 0; z.wrong = unlike(z, WRONGS.length, Math.floor(z.seed * 311), o => o.wrong); z.outfit = unlike(z, LOOKS, Math.floor(z.seed * 523), o => o.outfit); z.mirror = (Math.floor(z.seed * 1999) & 1) === 1; z.shows = BROKEN[z.gait].shows; z.lane = 0; z.moon = 1; z.lost = 0; z.hurtLeg[0] = z.hurtLeg[1] = 0; z.fade = 0; z.wet = 1; z.hands = z.grip = z.pitch = z.slips = 0; z.vy = 0
    z.pushX = z.pushZ = 0; z.stared = o.gait === 'walk'; z.struck = false; z.nextBlow = 0; z.staggerAt = -9; z.planted.fill(0); z.step.fill(0); z.soles = 0; z.growlAt = ctx.now + 1 + ctx.random() * 4; z.pulled = 0; z.win = null; z.spotIx = -1; z.fadeIn.left = 0; z.pinned = 0; z.fall.on = false; z.wounds.clear(); z.nextTear = 0; z.gaze.fill(0); z.face.reset(z.seed); z.see.fill(-99); z.hark = z.cock = z.keen = z.creep = z.feign = z.grab = z.grabs = 0; z.seen = z.caught = false
    z.clip = clip(gaitClip(z)); z.at = z.seed * z.clip.seconds; z.rate = 0.6; z.pace = z.going = 0; z.bent.fill(-9); z.curlL = z.curlR = 0.5; sample(z.clip, z.at, z.shown)
    begin(z, at); list.push(z); alive++; pose(z, 0)
    ctx.bus.emit('zombie:spawn', { id: z.id, gait: z.gait, at: point(z.position.x, at.outside.y, z.position.z) }); return z.id
  }
  /** One of n that no other of the same body has just now, or the one that fewest have. */
  function unlike(z: Drowned, n: number, from: number, of: (o: Drowned) => number) {
    let best = from % n, few = Infinity
    for (let i = 0; i < n; i++) { const k = (from + i) % n; let same = 0; for (const o of list) if (o !== z && o.body === z.body && of(o) === k) same += o.alive ? 2 : 1; if (same < few) { few = same; best = k } }
    return best
  }
  /** Which figure comes next: one of those of whom the fewest are about. Two of the same beside each other look like copies. */
  function figure() {
    const n = rig.bodies.length, from = Math.floor(ctx.random() * n); let best = from, few = Infinity
    for (let i = 0; i < n; i++) { const b = (from + i) % n; let same = 0; for (const o of list) if (o.body === b) same++; if (same < few) { few = same; best = b } }
    return best
  }
  function free(z: Drowned) { leaveWindow(z); z.body = -1; z.fall.on = false; z.state = 'gone'; z.over = z.perched = false; z.lift = 0; const i = list.indexOf(z); if (i >= 0) { list[i] = list[list.length - 1]; list.pop() } }

  // ---------------------------------------------------------- moving
  /** A body has weight: it gathers speed as it turns, and brakes before it is there. */
  function turnTo(z: Drowned, yaw: number, most: number) {
    const d = wrap(yaw - z.yaw), far = Math.abs(d), can = nimble(z); z.veered = tick
    const to = Math.sign(d) * Math.min(most / STEP, Math.sqrt(1.6 * can * far), far / STEP); z.veer += Math.max(-can * STEP, Math.min(can * STEP, to - z.veer)); z.yaw = wrap(z.yaw + z.veer * STEP); return far
  }
  /** How fast its turning can change, in radians a second, every second. */
  function nimble(z: Drowned) { return TURN.can[z.gait] * (z.mode === Mode.Attack ? TURN.blow : 1) }
  /** Nothing turns it in this step: it swings out. */
  function coast(z: Drowned) { const on = z.alive && !z.fall.on && !z.perched && !z.snap && z.mode >= Mode.Chase && z.mode <= Mode.Stagger, v = on ? Math.max(0, Math.abs(z.veer) - nimble(z) * STEP) : 0; z.veer = Math.sign(z.veer) * v; if (v > 0) z.yaw = wrap(z.yaw + z.veer * STEP) }
  const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz)
  /** What the clip walks in this step. */
  function walked(z: Drowned, dt: number) { return Math.max(0, travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at)) * z.size * rig.bodies[z.body].hip }

  /** They keep apart, the one nearer to the player goes first, and none stands inside the player. */
  function apart(dt: number) {
    for (const z of list) { z.pushX *= 0.6; z.pushZ *= 0.6 }
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.alive || a.mode === Mode.Rise || a.mode === Mode.Climb) continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (!b.alive || b.mode === Mode.Rise || b.mode === Mode.Climb || Math.abs(a.position.y - b.position.y) > 1.2) continue
        let x = a.position.x - b.position.x, z = a.position.z - b.position.z, d = long(x, z); if (d > APART.body) continue
        if (d < 1e-3) { x = a.id & 1 ? 1 : -1; z = 0.3; d = 1 }
        const deep = 1 - Math.min(d, APART.body) / APART.body, f = deep * (1 + 3 * deep) * APART.push / d, first = a.mode === Mode.Attack ? 0.1 : b.mode === Mode.Attack ? 0.9 : a.left < b.left ? 0.25 : 0.75
        // A little to the side as well, so that two never lean on each other head on.
        const s = a.id < b.id ? 0.35 : -0.35; a.pushX += (x + z * s) * f * first; a.pushZ += (z - x * s) * f * first; b.pushX -= (x + z * s) * f * (1 - first); b.pushZ -= (z - x * s) * f * (1 - first)
      }
      const p = ctx.player.position, x = a.position.x - p.x, z = a.position.z - p.z, d = long(x, z)
      if (d < APART.player && d > 1e-3 && Math.abs(a.position.y - p.y) < 1.4) { const f = (APART.player - d) / APART.player * 3 / d; a.pushX += x * f; a.pushZ += z * f }
      const l = long(a.pushX, a.pushZ); if (l > APART.most) { a.pushX *= APART.most / l; a.pushZ *= APART.most / l }
    }
    void dt
  }
  function go(z: Drowned, ahead: number, dt: number) {
    const s = Math.sin(z.yaw), c = Math.cos(z.yaw), x = z.position.x, w = z.position.z; z.vy = Math.max(-6, z.vy - 9.8 * dt)
    D.set(-s * ahead + z.pushX * dt, Math.min(z.vy, -1.2) * dt, -c * ahead + z.pushZ * dt); const m = ctx.world.move(z.position, D, RADIUS, HEIGHT); if (m.ground) z.vy = 0; z.going = Math.max(0, Math.min(ahead, long(z.position.x - x - z.pushX * dt, z.position.z - w - z.pushZ * dt))) / dt; return m // a shove by another is not its own speed
  }
  /** Nobody stops dead out of a run. It slows down on its legs first, and stands when they hardly move any more. */
  function halt(z: Drowned, dt: number, fade = 0.35) { if (z.clip.travel > 0.05 && z.clip.loop && z.pace > 0.25 * like(z, z.clip)) { z.rate = z.pace -= PACE * like(z, z.clip); go(z, walked(z, dt), dt); return false } stand(z, fade); go(z, 0, dt); return true }
  /** How far a blow out of a run still carries it in this step. */
  function out(z: Drowned, dt: number) { return Math.max(0, z.going - BRAKE * dt) * dt }
  function findWay(z: Drowned) {
    const p = ctx.player.position; z.wayAt = ctx.now + 0.25
    const dx = p.x - z.position.x, dz = p.z - z.position.z, d = long(dx, dz), level = Math.abs(p.y - z.position.y) < 0.6
    z.direct = false
    if (level && d < 7 && d > 0.01) {
      // Room for the shoulders on both sides, at the knee: then there is no need for a way.
      const sx = -dz / d * RADIUS, sz = dx / d * RADIUS; D.set(dx / d, 0, dz / d)
      z.direct = !ctx.world.ray(V.set(z.position.x + sx, z.position.y + 0.35, z.position.z + sz), D, d) && !ctx.world.ray(V.set(z.position.x - sx, z.position.y + 0.35, z.position.z - sz), D, d) && !ctx.world.ray(V.set(z.position.x, z.position.y + 1.2, z.position.z), D, d)
    }
    z.lane = 0
    if (z.direct) { z.way[0] = p.x; z.way[1] = p.y; z.way[2] = p.z; z.ways = 1; z.leg = 0; z.left = d; return }
    const pts = ctx.world.path(z.position, p); z.ways = Math.min(WAYS, pts.length); z.leg = 0; let x = z.position.x, y = z.position.y, w = z.position.z; z.left = 0
    for (let i = 0; i < z.ways; i++) { const q = pts[i]; z.way[i * 3] = q.x; z.way[i * 3 + 1] = q.y; z.way[i * 3 + 2] = q.z; z.left += long(q.x - x, q.y - y, q.z - w); x = q.x; y = q.y; w = q.z }
    if (!z.ways) z.left = d + 30
  }
  function inDoor(z: Drowned) { for (const d of ctx.world.doors) if (long(d.position.x - z.position.x, d.position.z - z.position.z) < 1.7) return true; for (const w of ctx.world.windows) if (long(w.inside.x - z.position.x, w.inside.z - z.position.z) < 1.1) return true; return false }
  function hidden(x: number, y: number, zz: number) {
    const e = ctx.player.eye(V); W.set(x - e.x, y + 1.2 - e.y, zz - e.z); const d = W.length(); if (d < 5) return false
    W.multiplyScalar(1 / d); const l = ctx.player.look(D); if (l.dot(W) < 0.35) return true; return !!ctx.world.ray(e, W, d - 0.3)
  }
  /** Has it come anywhere? If not for too long, it goes back into the sea and comes in somewhere else. */
  function watch(z: Drowned) {
    const p = z.position; if (long(p.x - z.markX, p.y - z.markY, p.z - z.markZ) > STUCK.moved || z.mode === Mode.Attack) { z.markX = p.x; z.markY = p.y; z.markZ = p.z; z.markAt = ctx.now; return }
    const t = ctx.now - z.markAt; if (t < STUCK.seconds || !(hidden(p.x, p.y, p.z) || t > STUCK.seen)) return
    let best: WindowSpot | null = null, score = Infinity
    for (const s of ctx.world.windows) { if (!ctx.world.path(s.inside, ctx.player.position).length) continue; const w = windowOf(s), o = s.outside, v = w.users * 3 + (hidden(o.x, o.y, o.z) ? 0 : 8) + long(o.x - ctx.player.position.x, o.z - ctx.player.position.z) * 0.1; if (v < score) { score = v; best = s } }
    z.markAt = ctx.now; if (best) { begin(z, best); play(z, gaitClip(z), 0) }
  }

  // ---------------------------------------------------------- the modes
  /** How far beside the straight way this one goes, so that a crowd comes abreast. As much as there is room for. */
  function lane(z: Drowned, x: number, w: number, far: number) {
    if (far < 1.4) return 1e-6
    let l = ((z.seed * 7919 % 1) * 2 - 1 + FAN.sway * Math.sin(ctx.now * 0.45 + z.seed * 90)) * Math.min(FAN.wide / far, FAN.share), near = FAN.ahead, ix = x / far, iz = w / far
    // Somebody right in front of it: past them, on the side where it already is.
    for (const o of list) { if (o === z || !o.alive || o.left >= z.left || o.mode < Mode.Chase) continue; const ox = o.position.x - z.position.x, oz = o.position.z - z.position.z, along = ox * ix + oz * iz, off = oz * ix - ox * iz; if (along > 0.2 && along < near && Math.abs(off) < FAN.off) { near = along; const d = long(ox, oz), past = (off > 0 || off === 0 && z.mirror ? -1 : 1) * (FAN.off + 0.15); l = Math.max(-FAN.turn, Math.min(FAN.turn, (off + past) / Math.max(0.5, along))) } if (near < 0.3) break }
    for (let k = 0; k < 2; k++, l *= 0.4) {
      const tx = x - w * l, tz = w + x * l, d = long(tx, tz), side = Math.sign(l) * RADIUS; D.set(tx / d, 0, tz / d); V.set(z.position.x - D.z * side, z.position.y + 0.35, z.position.z + D.x * side)
      if (!ctx.world.ray(V, D, Math.min(d, 3) + RADIUS)) return l
    }
    return 1e-6
  }
  function rise(z: Drowned, dt: number) {
    const w = z.win!, s = w.spot, u = z.since / z.until
    // First the eyes, then a stare, then the rest.
    const up = z.stareAt; let h: number
    if (u < up) h = smooth(u / up) * 0.24; else if (z.wind > 0) { z.wind -= dt; z.since -= dt; h = 0.24 } else h = 0.24 + 0.76 * smooth((u - up) / (1 - up))
    stride(z, z.speed * 0.45); z.rate *= z.wind > 0 && u >= up ? 0.25 : 1
    const d = (s.position.x - z.position.x) * w.ix + (s.position.z - z.position.z) * w.iz, y = ground(w, d); z.position.y = y - RISE.under * (1 - h); if (z.wind <= 0) { const a = walked(z, dt) * h; z.position.x -= Math.sin(z.yaw) * a; z.position.z -= Math.cos(z.yaw) * a }
    z.look = Math.min(1, z.look + dt); if (u >= 1) { z.position.y = y; enter(z, Mode.Approach); z.markAt = ctx.now }
  }
  function approach(z: Drowned, dt: number) {
    const w = z.win!, s = w.spot
    if (z.spotIx < 0) { let best = -1, near = Infinity; w.front.forEach((o, k) => { if (!o) { const d = Math.abs(slotX(w, k) - z.rowX) * 0.4 + Math.abs(slotX(w, k)) + k * 0.01; if (d < near) { near = d; best = k } } }); if (best >= 0) { z.spotIx = best; w.front[best] = z } }
    const off = z.spotIx >= 0 ? slotX(w, z.spotIx) : z.rowX * 0.8, back = WINDOW.front + (z.spotIx >= 0 ? 0 : WINDOW.queue) + (z.gait === 'crawl' ? 0.2 : 0) /* its arms lie in front of it */, tx = s.position.x - w.ix * back + w.sx * off, tz = s.position.z - w.iz * back + w.sz * off
    const dx = tx - z.position.x, dz = tz - z.position.z, d = long(dx, dz), slow = Math.min(1, 0.35 + d * 0.7)
    // The slip is no window: there is nothing to climb, so they walk on in.
    if ((s.open || s.sill < 0.25) && boards(w) === 0 && d < 0.5) { leaveWindow(z); chase(z, true); return }
    if (d > 0.09) { stride(z, z.speed * slow); turnTo(z, yawTo(dx, dz), dt * GAITS[z.gait].turn); const a = Math.min(d, walked(z, dt)); z.going = a / dt; z.position.x += dx / d * a + (z.spotIx < 0 ? z.pushX * dt : 0); z.position.z += dz / d * a + (z.spotIx < 0 ? z.pushZ * dt : 0) } else { stand(z); z.going = 0; turnTo(z, s.yaw, dt * 3) }
    z.position.y = ground(w, (s.position.x - z.position.x) * w.ix + (s.position.z - z.position.z) * w.iz); z.look = Math.min(1, z.look + dt)
    if (z.spotIx >= 0 && d <= 0.09 && Math.abs(wrap(s.yaw - z.yaw)) < 0.25) { enter(z, Mode.Pull); z.until = 0; z.pulled = -1; z.hoist = 0 }
  }
  function pull(z: Drowned, dt: number) {
    const w = z.win!, s = w.spot, n = boards(w), g = GAITS[z.gait], p = ctx.player.position; z.holds = false; if (z.creep !== 0 && creep(z, w, dt)) return
    stand(z); turnTo(z, s.yaw, dt * 3); z.look = Math.min(1, z.look + dt * 2); const low = haul(z, w, dt); feel(z, w, -dt * 5)
    const in1 = (p.x - s.position.x) * w.ix + (p.z - s.position.z) * w.iz, across = Math.abs((p.x - s.position.x) * w.sx + (p.z - s.position.z) * w.sz), near = in1 > -0.2 && in1 < WINDOW.through && across < s.width / 2 + 0.7 && Math.abs(p.y - s.position.y) < 1.2
    const off = slotX(w, z.spotIx), hx = s.position.x + w.sx * off, hz = s.position.z + w.sz * off
    if (n === 0 || near) z.clasp.since = Math.max(z.clasp.since, GRIP.next) // no plank after this one: it stands up again, or goes for you
    if (n === 0 && !w.climber && !near) { let first = true; for (const o of w.front) if (o && o !== z && o.mode === Mode.Pull && o.id < z.id) first = false; if (first) { w.climber = z; if (creeps(z, w)) { z.creep = STEP; z.until = between(SILL.hold); z.palm = inside(z, w, B.armR) > inside(z, w, B.armL); z.look = 1 } else enterWindow(z); return } }
    if (near && n < 6) { // Hands through the gap.
      if (z.pulled !== 1) { z.pulled = 1; z.until = z.since + g.windup * 1.2; z.struck = false; growl(z, 'attack') }
      const t = z.until - z.since, out = t > 0 ? 0.25 + 0.2 * Math.sin(z.since * 9 + z.seed * 9) : 0.85 * smooth(-t / 0.12) * (1 - smooth((-t - 0.3) / 0.4)) + 0.2; z.hands = Math.min(1, z.hands + dt * 5)
      z.handX = hx + w.ix * out + (p.x - hx) * 0.2; z.handY = s.position.y + s.sill + 0.42 + 0.1 * Math.sin(z.since * 5); z.handZ = hz + w.iz * out + (p.z - hz) * 0.2; z.curlL = z.curlR = t > 0 ? 0.25 : 0.9
      if (t < -0.12 && !z.struck) { z.struck = true; strike(z, WINDOW.through + 0.45) }
      if (t < -0.75) z.pulled = -1
      return
    }
    if (n > 0) { // One plank: grip, strain, off.
      if (z.pulled !== 0) { z.pulled = 0; z.since = 0; z.until = g.board / z.quick * (0.85 + ctx.random() * 0.3) }
      const u = z.since / z.until, grip = smooth(u / 0.25), strain = u > 0.3 ? smooth((u - 0.3) / 0.5) : 0, jerk = strain * Math.sin(z.since * 23 + z.seed * 40) * 0.045, slot = PLANKS[n - 1], edge = s.position.y + s.sill + (slot > 3 ? slot * w.pitch - 0.09 : (slot + 1) * w.pitch + 0.065), at = w.deep - 0.015 - strain * 0.035 - jerk * 0.6 // the wrist outside, the fingers over the edge that lies free
      const held = z.gait === 'crawl' ? null : ctx.stations?.grip?.(z.id) ?? null; z.holds = held !== null
      z.hands = z.gait === 'crawl' ? 1 : grip; z.handX = hx + w.ix * at; z.handY = edge - strain * 0.02; z.handZ = hz + w.iz * at; z.curlL = z.curlR = 0.15 + grip * 0.55 + strain * 0.3
      if (n <= 4 && u < 0.8 && low < 0.12) { // Two are off: one arm comes in and feels for whoever is there.
        const out = w.deep + 0.12 + 0.34 * smooth(0.5 + 0.5 * Math.sin(z.since * 2.3 + z.seed * 30)), sway = 0.12 * Math.sin(z.since * 1.7 + z.seed * 11), most = s.width / 2 - 0.12; if (held && Math.abs(held.on[0] - held.on[1]) === 1) z.palm = held.on[1] === 0; else if (z.grope < 0.1) z.palm = ctx.stations?.grip ? (z.id & 1) === 1 : z.mirror // the one that does not hold
        const aside = Math.max(-most, Math.min(most, off + sway - (z.palm ? 0.3 : -0.3))) // past its face, not before it
        feel(z, w, dt * 7.5); z.gropeX = s.position.x + w.ix * out + w.sx * aside; z.gropeZ = s.position.z + w.iz * out + w.sz * aside; z.gropeY = s.position.y + s.sill + 3.1 * w.pitch + 0.07 * Math.sin(z.since * 3.1 + z.seed * 5); if (z.palm) z.curlR = 0.3 + 0.3 * Math.sin(z.since * 4); else z.curlL = 0.3 + 0.3 * Math.sin(z.since * 4)
      }
      z.fling[B.spine2 * 3] -= strain * dt * 14; if (u >= 1) { ctx.rules.breakBoard(s.id, point(-w.ix, 0.25, -w.iz)); z.pulled = -1; z.hands = 0.5; z.fling[B.spine1 * 3] -= 3.2; z.fling[B.spine3 * 3 + 1] += (z.seed - 0.5) * 6 }
    } else if (z.gait === 'crawl') { z.hands = 1; z.handX = hx; z.handY = s.position.y + s.sill + 0.04; z.handZ = hz } // it holds on to the sill, or its arms would lie in the wall
    else z.hands = Math.max(0, z.hands - dt * 4)
  }
  /** The arm that feels its way in, and the body that leans after it. It sinks back by itself. */
  function feel(z: Drowned, w: Win, by: number) { const was = z.grope; z.grope = Math.max(0, Math.min(1, was + by)); z.position.x += w.ix * (z.grope - was) * WINDOW.nearer; z.position.z += w.iz * (z.grope - was) * WINDOW.nearer }
  /** It hauls itself up on the ledge until its eyes are in the gap the first plank leaves, and puts its face into the opening. Returns how much is missing. */
  function haul(z: Drowned, w: Win, dt: number) {
    if (z.gait === 'crawl') return 1
    const s = w.spot, y = ground(w, WINDOW.front), eyes = z.brow + 0.09 * z.size, by = s.position.y + s.sill + w.pitch * (boards(w) === 5 ? 3.55 : 3) - eyes
    z.hoist = Math.max(0, Math.min(WINDOW.hoist, z.hoist + Math.max(-0.5, Math.min(0.9, by * 4)) * dt * z.quick)); z.position.y = y + z.hoist
    const lean = WINDOW.lean * (1 - 0.8 * smooth(by * 5)) * Math.min(1, z.since * 1.5 + z.hoist * 4) * (1 + WINDOW.further * z.grope); z.fling[B.spine1 * 3] += lean; z.fling[B.spine2 * 3] += lean; z.fling[B.spine3 * 3 + 1] += (z.mirror ? 0.5 : -0.5) * z.grope; z.fling[B.spine2 * 3 + 2] += Math.sin(ctx.now * 1.1 + z.seed * 40) * 0.12; return by
  }
  /** Are you so close inside a window that one sees over its sill what is behind the wall? */
  function atSill(w: Win) { const s = w.spot, p = ctx.player.position, x = p.x - s.position.x, z = p.z - s.position.z, deep = x * w.ix + z * w.iz; return deep > -0.2 && deep < WINDOW.through + 0.3 && Math.abs(x * w.sx + z * w.sz) < s.width / 2 + 0.7 }
  /** How far one of its joints is inside a window. And a step towards it, and up, from the ground there (y). */
  function inside(z: Drowned, w: Win, b: number) { const s = w.spot.position; return (z.wp[b * 3] - s.x) * w.ix + (z.wp[b * 3 + 2] - s.z) * w.iz }
  function sidle(z: Drowned, w: Win, y: number, by: number, up: number) { z.position.x += w.ix * by; z.position.z += w.iz * by; z.position.y += up; z.hoist = Math.max(0, z.position.y - y) }
  /** Does this one send its hand in first? Only over a sill that hides the rest of it, and only where you can see it. */
  function creeps(z: Drowned, w: Win) { const s = w.spot, p = ctx.player.position; return z.gait !== 'crawl' && !z.caught && !atSill(w) && s.sill > 0.6 && luck(z, 6113) < SILL.share && ctx.player.alive && Math.abs(p.y - s.inside.y) < 1.5 && long(p.x - s.position.x, p.z - s.position.z) < SILL.seen }
  /** It goes down behind the wall, close to it. One hand comes over the sill, slaps down and lies there. Then the head comes up behind it, slowly, the other hand, and all of it.
   *  You at the window, or a new board, and it is up again at once and does what it does there anyway. */
  function creep(z: Drowned, w: Win, dt: number) {
    const s = w.spot, y = ground(w, WINDOW.front), at = (z.position.x - s.position.x) * w.ix + (z.position.z - s.position.z) * w.iz, top = s.position.y + s.sill; stand(z); turnTo(z, s.yaw, dt * 3)
    if (z.creep < 0) { const f = -WINDOW.front - at, u = y - z.position.y, k = 3.4 * dt; z.grope = Math.max(0, z.grope - dt * 6); z.hands = Math.max(0, z.hands - dt * 6); sidle(z, w, y, Math.max(-k, Math.min(k, f)), Math.max(-k, Math.min(k, u))); if (Math.abs(f) < 0.01 && Math.abs(u) < 0.01) z.creep = 0; return true }
    const t = z.creep += dt, end = SILL.slap + z.until
    if (boards(w) > 0 || atSill(w)) { z.creep = -1; z.caught = true; w.climber = null; return true }
    const wp = z.wp
    const down = smooth(t / SILL.sink) * (1 - smooth((t - end) / SILL.rise)), rise = Math.max(0, (t - end) / SILL.rise), side = z.palm ? 1 : -1, near = Math.max(inside(z, w, B.armL), inside(z, w, B.armR), inside(z, w, B.head) - 0.08, inside(z, w, B.spine3) + 0.1), low = Math.min(top - SILL.arm - wp[(z.palm ? B.armR : B.armL) * 3 + 1], top - SILL.under - wp[B.head * 3 + 1])
    sidle(z, w, y, Math.max(-1.6, Math.min(1.6, (-SILL.off - 0.12 * smooth((t - end + 0.15) / 0.3) - near) * 7)) * dt * smooth(t / 0.2), down > 0.02 ? Math.max(-3.2, Math.min(3.2, low * 9)) * down * dt + (y - z.position.y) * (1 - down) * Math.min(1, dt * 4) : (y - z.position.y) * Math.min(1, dt * 8))
    // The shoulder of that arm goes up and forward with it.
    z.fling[B.spine3 * 3 + 1] += 0.5 * side * z.grope; z.fling[B.spine2 * 3 + 2] -= 0.45 * side * z.grope; z.fling[B.spine3 * 3 + 2] -= 0.45 * side * z.grope
    // That hand: up outside, over the edge, down. The other one waits below, and comes up when the head does, along the wall: through its own shoulder there is no way.
    const u = smooth((t - SILL.sink * 0.6) / (SILL.slap - SILL.sink * 0.6 - 0.12)), slap = smooth((t - SILL.slap + 0.12) / 0.12), mid = slotX(w, z.spotIx) * 0.8, off = mid - 0.17 * side, d = -0.34 + 0.25 * smooth((u - 0.45) / 0.55)
    z.grope = Math.max(z.grope, u); z.gropeX = s.position.x + w.ix * d + w.sx * off; z.gropeY = top - 0.42 * (1 - smooth(u / 0.6)) + 0.15 * u * (1 - slap) + 0.04 * slap; z.gropeZ = s.position.z + w.iz * d + w.sz * off
    const over = -0.15 + 0.2 * smooth((rise - 0.5) / 0.5); if (t < SILL.sink * 0.55) z.hands = Math.max(0, z.hands - dt * 6) // it lets go of the last board first
    else { z.hands = Math.min(1, z.hands + dt * 3.5); z.handX = s.position.x + w.ix * over + w.sx * mid; z.handZ = s.position.z + w.iz * over + w.sz * mid; z.handY = top - 0.85 + smooth(rise / 0.6) - 0.11 * smooth((rise - 0.7) / 0.3) }
    const curl = 0.05 + 0.3 * slap + 0.22 * slap * Math.max(0, Math.sin(t * 5 + z.seed * 9)); z.curlL = z.curlR = curl
    if (t >= SILL.slap && t - dt < SILL.slap) ctx.bus.emit('zombie:step', { id: z.id, at: point(z.gropeX, top, z.gropeZ), gait: 'walk' })
    if (t >= end && t - dt < end) growl(z, 'idle')
    if (rise >= 1) { z.creep = 0; enterWindow(z); z.until *= SILL.quick; if (!z.perched) z.rate /= SILL.quick }
    return true
  }
  /** Two ways in. Slow ones hang over the sill and pour in headfirst, fast ones spring onto it and are inside. */
  function enterWindow(z: Drowned) {
    const g = GAITS[z.gait], c = cast.climb; z.from.copy(z.position); enter(z, Mode.Climb); z.over = false; z.perched = !chance(SPRING[z.gait])
    if (!z.perched) { const up = clip(c.up), a = c.from ?? 0, b = c.to ?? up.seconds; z.until = 0.45 * g.climb / z.quick; play(z, c.up, 0.26, a, (b - a) / z.until); return }
    // It lies on the sill like a crawler on the floor, and is turned about its hips: as it stood or lay at first, head down at the end.
    z.until = g.climb / z.quick; z.perch = z.pourY = z.wp[1]; z.pitch = z.pourP = z.gait === 'crawl' ? 0 : POUR[0][3]; TQ[0] = Math.sin(-z.pitch / 2); TQ[1] = TQ[2] = 0; TQ[3] = Math.cos(z.pitch / 2); mul(TQ, 0, z.shown.q, 0, z.shown.q, 0); mul(TQ, 0, z.was.q, 0, z.was.q, 0); play(z, oneOf(cast.crawl), 0.5, ctx.random() * 2, 1.4); if (chance(0.6)) growl(z, 'chase')
  }
  function climb(z: Drowned, dt: number) {
    if (z.over) { outOf(z, dt); return }
    const w = z.win!, s = w.spot, u = Math.min(1, z.since / z.until), top = s.position.y + s.sill; z.look = Math.min(1, z.look + dt); turnTo(z, s.yaw, dt * 4)
    const f = (z.from.x - s.position.x) * w.ix + (z.from.z - s.position.z) * w.iz, x = ((z.from.x - s.position.x) * w.sx + (z.from.z - s.position.z) * w.sz) * (1 - 0.8 * smooth(u / 0.6)); let d: number
    if (z.perched) {
      d = keyed(u, 1, f); z.pitch = z.pourP + (keyed(u, 3, POUR[0][3]) - z.pourP) * smooth(u / 0.13); /* one that lies there first rears up along the wall, not through it */ const y = keyed(u, 2, z.pourY - top); z.perch = top + y; z.look = Math.min(z.look, u < 0.4 ? 1 : 0.4)
      z.position.set(s.position.x + w.ix * d + w.sx * x, z.from.y + (s.inside.y - z.from.y) * smooth(u), s.position.z + w.iz * d + w.sz * x)
    } else { const go = smooth(u); d = f + (-0.04 - f) * go; z.position.set(s.position.x + w.ix * d + w.sx * x, z.from.y + (top - z.from.y) * Math.sin(Math.min(1, u * 1.15) * Math.PI / 2), s.position.z + w.iz * d + w.sz * x) }
    const hold = smooth(u / (z.gait === 'crawl' ? 0.04 : 0.16)) * (1 - smooth((u - (z.perched ? 0.42 : 0.6)) / 0.18)); z.hands = hold; z.handX = s.position.x + w.ix * 0.05 + w.sx * x; z.handY = top + 0.04; z.handZ = s.position.z + w.iz * 0.05 + w.sz * x; z.curlL = z.curlR = 0.35 + hold * 0.3
    if (u < 1) return
    if (z.perched) { // The weight takes it down onto the floor, in a heap.
      z.hands = 0; leaveWindow(z); const a = z.yaw + Math.PI, h = hits[hi++ % hits.length]; h.id = z.id; h.point.set(z.wp[0], z.wp[1], z.wp[2]); knock(z, h, V.set(Math.sin(a), -0.5, Math.cos(a)), 0.9, 0.3, between(POURED)); z.perched = false; return
    }
    z.over = true; z.since = 0; z.wind = d; z.hands = 0
    if (!cast.climb.over) { play(z, gaitClip(z), 0.3); z.vy = 0.8; return }
    const y = z.position.y; play(z, cast.climb.over, 0.22, 0, 1.6 * z.quick); z.position.y = s.inside.y; z.lift = high(z); z.fadeIn.p[1] += (y - s.inside.y - z.lift) / (rig.bodies[z.body].hip * z.size)
  }
  /** A smooth curve through the keys of POUR. first: what the first key is for this one. */
  function keyed(u: number, col: 1 | 2 | 3, first: number) {
    const n = POUR.length, v = (i: number) => i <= 0 ? first : POUR[Math.min(n - 1, i)][col]; let i = 0; while (i < n - 2 && u > POUR[i + 1][0]) i++
    const a = POUR[i][0], b = POUR[i + 1][0], t = (u - a) / (b - a), slope = (k: number) => k <= 0 ? 0 : k >= n - 1 ? (v(n - 1) - v(n - 2)) / (POUR[n - 1][0] - POUR[n - 2][0]) : (v(k + 1) - v(k - 1)) / (POUR[k + 1][0] - POUR[k - 1][0]), t2 = t * t, t3 = t2 * t
    return v(i) * (2 * t3 - 3 * t2 + 1) + slope(i) * (b - a) * (t3 - 2 * t2 + t) + v(i + 1) * (3 * t2 - 2 * t3) + slope(i + 1) * (b - a) * (t3 - t2)
  }
  /** How much higher or lower this sill is than the one the clip was made for. */
  const high = (z: Drowned) => { const s = z.win!.spot; return s.position.y + s.sill - s.inside.y - (cast.climb.sill ?? s.sill) }
  function outOf(z: Drowned, dt: number) {
    if (!cast.climb.over) { // Without a clip for it: off the sill and into the run.
      const w = z.win!, s = w.spot, v = 2.3 * dt; z.vy -= 9.8 * dt; z.wind += v; z.look = Math.min(1, z.look + dt)
      if (z.wind < 0.45) { z.position.x += w.ix * v; z.position.z += w.iz * v; z.position.y = Math.max(s.position.y + s.sill, z.position.y + z.vy * dt); return }
      const m = ctx.world.move(z.position, D.set(w.ix * v, z.vy * dt, w.iz * v), RADIUS, HEIGHT); if (m.ground || z.position.y <= s.inside.y) { leaveWindow(z); z.over = false; z.vy = 0; z.dipping += 4.5; z.going = v / dt; chase(z, true) } return
    }
    const w = z.win!, s = w.spot, t = z.at + dt * z.rate, way = cast.climb.way ?? 1, d = z.wind + travel(z.clip, t) * way, x = (z.position.x - s.position.x) * w.sx + (z.position.z - s.position.z) * w.sz; z.look = Math.min(1, z.look + dt); z.hands = Math.max(0, z.hands - dt * 7); z.curlL = z.curlR = 0.3; z.lift = high(z) * (1 - smooth((d - z.wind - 0.2) / 0.8))
    const tx = s.position.x + w.ix * d + w.sx * x, tz = s.position.z + w.iz * d + w.sz * x, now = (z.position.x - s.position.x) * w.ix + (z.position.z - s.position.z) * w.iz, ix = z.position.x, iz = z.position.z
    if (now > 0.45) ctx.world.move(z.position, D.set(tx - ix, -1.2 * dt, tz - iz), RADIUS, HEIGHT); else { z.position.x = tx; z.position.z = tz }
    if (d > 1 && w.climber === z) { w.climber = null; if (z.spotIx >= 0) { w.front[z.spotIx] = null; z.spotIx = -1 } }
    if (t >= z.clip.seconds * (z.gait === 'walk' ? 0.97 : 0.8)) { leaveWindow(z); z.over = false; z.lift = 0; z.vy = 0; z.hands = 0; z.going = Math.max(0, travel(z.clip, t) - travel(z.clip, z.at)) * way / dt; settle(z); chase(z, true) }
  }
  /** Moves the root in steps that no wall is thinner than. */
  function shift(z: Drowned, x: number, w: number, down = 0.01) { const n = Math.max(1, Math.ceil(long(x, w) / 0.12)); for (let i = 0; i < n; i++) ctx.world.move(z.position, D.set(x / n, -down / n, w / n), RADIUS, HEIGHT) }
  /** Puts the root under the hips, for clips that end somewhere else than they began, and goes on with the gait. The picture does not move. */
  function settle(z: Drowned) { const n = gaitClip(z); const a = z.yaw + Math.PI, s = Math.sin(a), c = Math.cos(a), x = z.shown.p[0] * z.size, w = z.shown.p[2] * z.size, px = z.position.x, pz = z.position.z; shift(z, x * c + w * s, w * c - x * s); const dx = z.position.x - px, dz = z.position.z - pz; const ux = (dx * c - dz * s) / z.size, uz = (dx * s + dz * c) / z.size; z.shown.p[0] -= ux; z.shown.p[2] -= uz; z.was.p[0] -= ux; z.was.p[2] -= uz; play(z, n, 0.35, match(clip(n), z.shown)); z.pace = kept(z, z.clip) }
  function chase(z: Drowned, fresh = false) { enter(z, Mode.Chase); z.wayAt = 0; if (fresh) { z.markAt = ctx.now; z.stareAt = ctx.now + 6 + ctx.random() * 14 } }
  function hunt(z: Drowned, dt: number) {
    const p = ctx.player.position, g = GAITS[z.gait], dx = p.x - z.position.x, dz = p.z - z.position.z, d = long(dx, dz), level = Math.abs(p.y - z.position.y) < ATTACK.high; z.look = Math.min(1, z.look + dt * 1.5); z.hands = 0; z.curlL += (0.5 - z.curlL) * 4 * dt; z.curlR += (0.5 - z.curlR) * 4 * dt
    if (ctx.now >= z.wayAt) findWay(z)
    if (z.hark === 1) { if (d < 2.6) z.hark = 0; else { if (halt(z, dt, 0.4)) { enter(z, Mode.Stare); z.hark = 2; z.until = between(LISTEN.still) } return } }
    // It sees you when nothing is between you and you are ahead of it: its eyes are clouded, and what is to the side it only hears.
    else if (!z.seen && ((tick + z.id) % 8 === 0 || !z.stared || ctx.now > z.stareAt) && d < LISTEN.far && !inDoor(z)) { const open = sees(z), away = Math.abs(wrap(yawTo(dx, dz) - z.yaw)) > LISTEN.side; z.seen = open && !away; if (!z.seen && (open || d < LISTEN.heard) && harks(z, d)) return }
    // Fast ones do not start fast: they stop, look, then run. Slow ones stop to look now and then. Never in a doorway.
    if (!ctx.player.alive) { halt(z, dt); turnTo(z, yawTo(dx, dz), dt); return }
    if (((!z.stared && d > 3.2) || ctx.now > z.stareAt) && d > 2.4 && !inDoor(z)) { if (!halt(z, dt, 0.22)) return; z.stareAt = ctx.now + 9 + ctx.random() * 16; z.seen = true; z.until = z.stared ? 0.5 + ctx.random() * 0.9 : 0.8 + ctx.random() * 0.8; enter(z, Mode.Stare); if (!z.stared && z.gait !== 'crawl' && chance(0.4)) { const n = oneOf(cast.stare); play(z, n, 0.25, 0, 1.25); z.until = clip(n).loop ? z.until : clip(n).seconds / 1.25 * 0.9; z.stared = true; growl(z, 'scream') } return }
    if (level && d < ATTACK.start * (z.gait === 'crawl' ? 0.95 : 1) + Math.min(ATTACK.early, z.going * z.going / BRAKE * 0.4) /* room to brake */ && ctx.now >= z.nextBlow && ctx.now >= blowAt && swinging() < ATTACK.atOnce && Math.abs(wrap(yawTo(dx, dz) - z.yaw)) < 0.8 && clear(z)) { attack(z); go(z, out(z, dt), dt); return }
    let tx = p.x, tz = p.z
    while (z.leg < z.ways) { tx = z.way[z.leg * 3]; tz = z.way[z.leg * 3 + 2]; if (z.leg === z.ways - 1 || long(tx - z.position.x, tz - z.position.z) > 0.3) break; z.leg++ }
    let wx = tx - z.position.x, wz = tz - z.position.z; const far = long(wx, wz)
    if (z.lane === 0) z.lane = lane(z, wx, wz, far)
    if (far > 1) { const l = z.lane * Math.min(1, (far - 1) * 0.7); tx = wx; wx -= wz * l; wz += tx * l }
    const turn = wx * wx + wz * wz > 1e-4 ? turnTo(z, yawTo(wx, wz), dt * g.turn) : 0
    // The one behind waits half a step for the one in front, and passes when there is room.
    let speed = z.speed * (turn > 1.2 ? 0.35 : 1) * (ctx.now < z.keen ? LISTEN.keen : 1); if (level && d < 1 && z.nextBlow > ctx.now) speed *= 0.3
    for (const o of list) { if (o === z || !o.alive || o.left >= z.left || o.mode < Mode.Chase) continue; const ox = o.position.x - z.position.x, oz = o.position.z - z.position.z, od = long(ox, oz); if (od < 0.85 && ox * -Math.sin(z.yaw) + oz * -Math.cos(z.yaw) > od * 0.7) { speed = Math.min(speed, Math.max(0.35, o.speed * 0.85)); break } }
    // Out of a run it brakes in time to stand there, and does not start again for a hand's width.
    if (level && d < (z.clip.travel > 0.05 ? 0.9 + z.going * z.pace / like(z, z.clip) / 16 : 0.95)) halt(z, dt, 0.3); else { stride(z, speed); go(z, walked(z, dt) * Math.max(0.25, Math.cos(Math.min(1.5, turn))), dt) }
    if (ctx.now > z.growlAt) growl(z, d < 6 ? 'chase' : 'idle')
  }
  function sees(z: Drowned) { const h = B.head * 3, e = ctx.player.eye(V); D.set(e.x - z.wp[h], e.y - z.wp[h + 1], e.z - z.wp[h + 2]); const l = D.length(); return l < 1e-3 || !ctx.world.ray(V.set(z.wp[h], z.wp[h + 1], z.wp[h + 2]), D.multiplyScalar(1 / l), l) }
  /** Is it this one that stops and listens? One at a time, and nobody when only a few are left: then you want them to come. */
  function harks(z: Drowned, d: number) { if (harker || ctx.now < harkAt || alive < LISTEN.up || d < LISTEN.near || z.gait === 'crawl' || luck(z, 5077) >= LISTEN.share) return false; harker = z; z.hark = 1; return true }
  /** Quite still, the ear to you. Then the face is on you, and it comes. */
  function listen(z: Drowned, dt: number) {
    const p = ctx.player.position, snap = z.since - z.until; z.pushX *= LISTEN.firm; z.pushZ *= LISTEN.firm; go(z, 0, dt); stand(z); z.rate = 0.12
    if (snap < 0) { z.look = Math.max(0, z.look - dt * 4); z.cock = Math.min(1, z.cock + dt * 2.2); z.twitchAt = Math.max(z.twitchAt, ctx.now + 0.5); if (long(p.x - z.position.x, p.z - z.position.z) < 2.2) z.until = z.since; return }
    if (snap <= dt) growl(z, z.gait === 'walk' ? 'chase' : 'scream')
    z.look = 1; z.cock = Math.max(0, z.cock - dt * 7); turnTo(z, yawTo(p.x - z.position.x, p.z - z.position.z), dt * 5)
    if (snap > LISTEN.snap) { z.hark = 0; z.keen = ctx.now + LISTEN.after; z.stared = true; chase(z); z.stareAt = ctx.now + 9 + ctx.random() * 16 }
  }
  function stare(z: Drowned, dt: number) {
    if (z.hark) { listen(z, dt); return }
    const p = ctx.player.position, roar = cast.stare.includes(z.clip.name); go(z, 0, dt); if (!roar) stand(z); turnTo(z, yawTo(p.x - z.position.x, p.z - z.position.z), dt * (roar ? 2 : 1.1)); z.look = Math.min(1, z.look + dt * 3)
    if (z.since > z.until || long(p.x - z.position.x, p.z - z.position.z) < 2) { const first = !z.stared; z.stared = true; if (first) growl(z, 'scream'); chase(z) }
  }
  /** Nothing solid between its chest and the player's. */
  function clear(z: Drowned) { const p = ctx.player.position; V.set(z.position.x, z.position.y + 1.1, z.position.z); D.set(p.x - V.x, p.y + 1.1 - V.y, p.z - V.z); const l = D.length(); return l < 1e-3 || !ctx.world.ray(V, D.multiplyScalar(1 / l), l) }
  function swinging() { let n = 0; for (const z of list) if (z.mode === Mode.Attack && !z.struck) n++; return n }
  function attack(z: Drowned) {
    enter(z, Mode.Attack); blowAt = ctx.now + ATTACK.apart; z.struck = false; z.wind = GAITS[z.gait].windup / z.quick * (0.9 + ctx.random() * 0.25); const set = z.gait === 'walk' ? cast.blow.walk : z.gait === 'crawl' ? cast.blow.crawl : cast.blow.run
    z.blows = set.length ? oneOf(set) : null; if (z.blows) play(z, z.blows.clip, 0.22, 0, z.blows.hit / z.wind); growl(z, 'attack')
  }
  function fight(z: Drowned, dt: number) {
    const p = ctx.player.position, dx = p.x - z.position.x, dz = p.z - z.position.z, d = long(dx, dz), b = z.blows; z.look = 1
    // It aims until just before the blow lands: a step aside at the right moment is a dodge.
    if (z.since < z.wind * 0.72) turnTo(z, yawTo(dx, dz), dt * 3.4)
    const own = b && z.clip.travel ? travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at) : 0
    const room = Math.sqrt(2 * BRAKE * Math.max(0, d - ATTACK.stand)) * dt; go(z, d > ATTACK.stand ? Math.min(room, Math.max(own, out(z, dt), z.since < z.wind * 1.15 ? ATTACK.lunge[z.gait] * dt * smooth(z.since / z.wind * 1.6) : 0)) : out(z, dt) || Math.min(0, own), dt); if (b) swipe(z, dt); else { stand(z); claw(z, dt) }
    if (!z.struck && z.since >= z.wind) { z.struck = true; if (b) z.rate = ATTACK.after; strike(z, ATTACK.reach) }
    if (z.since > z.wind + (b ? (b.end - b.hit) / ATTACK.after : 0.7)) { z.nextBlow = ctx.now + between(ATTACK.pause); chase(z) }
  }
  /** The clips strike low, where one does not see it. The hand that is up is led on to where your face was when it stopped aiming, across it and down: one sees that coming, and a step aside gets out of its way. */
  function swipe(z: Drowned, dt: number) {
    const u = z.since / z.wind; if (u < SWIPE.from) { z.grope = Math.max(0, z.grope - dt * 5); z.palm = z.wp[B.handR * 3 + 1] > z.wp[B.handL * 3 + 1]; return }
    if (u < 0.72) { ctx.player.eye(V); const dx = z.position.x - V.x, dz = z.position.z - V.z, l = long(dx, dz) || 1, near = Math.min(SWIPE.near, l * 0.6); z.faceX = V.x + dx / l * near; z.faceY = V.y; z.faceZ = V.z + dz / l * near }
    const pass = smooth((u - 0.6) / 0.8), a = z.yaw + Math.PI, aside = SWIPE.wide * (1 - 2 * pass) * (z.palm ? -1 : 1), back = smooth((z.since - z.wind - 0.12) / 0.35)
    z.grope = SWIPE.much * smooth((u - SWIPE.from) / 0.35) * (1 - back); z.gropeX = z.faceX + Math.cos(a) * aside; z.gropeY = z.faceY + SWIPE.high - SWIPE.down * pass; z.gropeZ = z.faceZ - Math.sin(a) * aside
    if (z.palm) z.curlR = 0.1 + 0.6 * back; else z.curlL = 0.1 + 0.6 * back
  }
  /** On its belly there is no clip for it: the chest comes off the floor, one arm goes up, stays there a moment, and comes down on your leg. */
  function claw(z: Drowned, dt: number) {
    z.palm = z.mirror; const p = ctx.player.position, u = z.since / z.wind, up = smooth(u / 0.5), down = smooth((u - 0.8) / 0.24), back = smooth((z.since - z.wind - 0.22) / 0.4), a = z.yaw + Math.PI, s = Math.sin(a), c = Math.cos(a), side = z.mirror ? -1 : 1, sh = (z.mirror ? B.armR : B.armL) * 3
    const x = z.wp[sh] + side * CLAW.out * c + CLAW.ahead * s, y = z.wp[sh + 1] + CLAW.up, w = z.wp[sh + 2] - side * CLAW.out * s + CLAW.ahead * c
    z.grope = up * (1 - back); z.gropeX = x + (p.x - x) * down; z.gropeY = y + (p.y + CLAW.leg - y) * down; z.gropeZ = w + (p.z - w) * down
    const rear = up * (1 - down) * CLAW.rear * dt; z.fling[B.spine1 * 3] -= rear; z.fling[B.spine2 * 3] -= rear; z.fling[B.spine2 * 3 + 1] -= side * rear * 0.7; if (z.mirror) z.curlR = 0.15 + 0.7 * down; else z.curlL = 0.15 + 0.7 * down
  }
  function strike(z: Drowned, reach: number) {
    z.face.bite()
    const p = ctx.player.position, dx = p.x - z.position.x, dz = p.z - z.position.z, d = long(dx, dz), hit = ctx.player.alive && d < reach && Math.abs(p.y - z.position.y) < ATTACK.high && (d < 0.5 || Math.abs(wrap(yawTo(dx, dz) - z.yaw)) < ATTACK.angle) && clear(z)
    ctx.bus.emit('zombie:swing', { id: z.id, at: point(z.position.x, z.position.y + 1.2, z.position.z), hit }); if (hit) ctx.player.hurt(z.damage, point(z.position.x, z.position.y + 1.2, z.position.z))
  }
  function stagger(z: Drowned, dt: number) { const own = z.clip.travel; go(z, own ? travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at) : -0.9 * Math.max(0, 1 - z.since / 0.3) * dt, dt); if (z.since > z.until) chase(z) }
  function crown(z: Drowned) { const b = rig.bodies[z.body], h = B.head * 3; rotate(z.wq, B.head * 4, (b.top[0] - b.rest[h]) * z.size, (b.top[1] - b.rest[h + 1]) * z.size, (b.top[2] - b.rest[h + 2]) * z.size, TP, 0); for (let k = 0; k < 3; k++) TP[k] += z.wp[h + k]; return TP }
  /** Off its feet: from here on the points of fall.ts carry it. */
  function throwDown(z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number) {
    const l = dir.length() || 1; HURT.x = h.point.x; HURT.y = h.point.y; HURT.z = h.point.z; HURT.dx = dir.x / l; HURT.dy = dir.y / l; HURT.dz = dir.z / l; HURT.push = push; z.downAt = ctx.now
    startFall(z.fall, rig.bodies[z.body], z.size, z.wq, z.wp, z.pp, HURT, limp, crown(z), z.position, STEP)
  }
  /** One that was thrown down, lies there and is not dead. It breathes no more, only its eyes go after you. Whoever steps over it is taken by the ankle, but first it growls, twitches and lifts
   *  the hand, for as long on the last tide as on the first. */
  function playDead(z: Drowned, dt: number) {
    const f = z.fall, p = ctx.player.position, x = f.x, o = f.o
    if (z.feign === 1) {
      if (alive < CORPSE.up) z.until = Math.min(z.until, z.since + 1)
      if (z.since >= z.until) { z.feign = 0; return }
      if (z.since < CORPSE.dead || !f.asleep && z.since < 2.5) return // you have to believe it first
      const l = B.armL * 3, r = B.armR * 3, dl = long(z.wp[l] - p.x, z.wp[l + 2] - p.z), dr = long(z.wp[r] - p.x, z.wp[r + 2] - p.z)
      if (!ctx.player.alive || Math.min(dl, dr) > CORPSE.reach || Math.abs(p.y - z.position.y) > 0.6 || !clear(z)) return
      z.feign = 2; z.grab = 0; z.struck = false; z.palm = dr < dl; growl(z, 'attack')
      for (let i = 0; i < x.length; i += 3) { const a = Math.sin(i * 1.7 + z.seed * 50); o[i] -= a * STEP; o[i + 1] -= (0.5 + 0.5 * a) * 1.25 * STEP; o[i + 2] -= Math.cos(i * 2.3 + z.seed * 50) * STEP } // it jerks
      return
    }
    const t = z.grab += dt; f.asleep = false; f.still = 0; f.time = Math.min(f.time, 4); if (t < CORPSE.wind + CORPSE.hold) prop(f, dt)
    const sh = (z.palm ? B.armR : B.armL) * 3, grip = t > CORPSE.wind - 0.06 ? 0.95 : 0.02; if (z.palm) z.curlR += (grip - z.curlR) * Math.min(1, dt * 25); else z.curlL += (grip - z.curlL) * Math.min(1, dt * 25)
    if (t < CORPSE.wind * 0.75) { z.faceX = p.x; z.faceY = p.y; z.faceZ = p.z }
    // Up and back first, the fingers spread, then forward and down on the ankle.
    const up = smooth(t / (CORPSE.wind * 0.55)), on = smooth((t - CORPSE.wind * 0.8) / (CORPSE.wind * 0.2)), ax = z.faceX - z.wp[sh], az = z.faceZ - z.wp[sh + 2], l = long(ax, az) || 1, far = Math.max(0.1, l - 0.1)
    z.gropeX = z.wp[sh] + ax / l * (0.3 + (far - 0.3) * on); z.gropeY = z.wp[sh + 1] + 0.42 + (z.faceY + 0.13 - z.wp[sh + 1] - 0.42) * on; z.gropeZ = z.wp[sh + 2] + az / l * (0.3 + (far - 0.3) * on); z.grabs = up * (1 - smooth((t - CORPSE.wind - CORPSE.hold) / CORPSE.back))
    if (!z.struck && t >= CORPSE.wind) { z.struck = true; z.yaw = yawTo(p.x - z.position.x, p.z - z.position.z); strike(z, long(p.x - z.faceX, p.z - z.faceZ) < CORPSE.step && long(p.x - z.wp[sh], p.z - z.wp[sh + 2]) < CORPSE.arm ? 9 : 0) }
    if (t > CORPSE.wind + CORPSE.hold + CORPSE.back) { z.feign = 0; z.grabs = 0; z.until = z.since; z.nextBlow = ctx.now + between(ATTACK.pause) }
  }
  function down(z: Drowned, dt: number) {
    const f = z.fall; z.look = 0; z.hands = 0; z.markAt = ctx.now; shift(z, z.wp[0] - z.position.x, z.wp[2] - z.position.z, 2 * dt); if (z.feign) { playDead(z, dt); return }
    if (z.since < z.until || !(f.asleep || z.since > z.until + 0.8)) return
    if (z.gait === 'crawl') { rebone(z, clip(gaitClip(z))); play(z, gaitClip(z), 0.5); chase(z); return }
    // The way up that begins on the side it lies on.
    const back = faceUp(f) > 0; let best = cast.up[0]; for (const n of cast.up) if (onBack(n) === back && (onBack(best) !== back || chance(0.5))) best = n
    rebone(z, clip(best)); play(z, best, 0.5, 0, DOWN.rate * (z.gait === 'walk' ? 1 : 1.25)); enter(z, Mode.Up); if (chance(0.5)) growl(z, 'hurt')
  }
  function up(z: Drowned, dt: number) {
    const c = z.clip, t = z.at + dt * z.rate; go(z, travel(c, t) - travel(c, z.at), dt); z.markAt = ctx.now; z.look = Math.min(1, z.look + dt); if (c.loop ? z.since > 0.6 : t >= c.seconds * 0.96) { settle(z); chase(z) }
  }
  const sides = new Map<string, boolean>()
  function onBack(name: string) { let b = sides.get(name); if (b === undefined) { sample(clip(name), 0, NEXT); solve(rig, rig.bodies[0], NEXT, null, 0.5, 0.5, 1, TQ, TP); rotate(TQ, B.spine3 * 4, 0, 0, 1, TP, 0); b = TP[1] > 0; sides.set(name, b) } return b }
  /** From points back to a pose, seen from a root that stands as this clip begins. Then a fade can go on from there. */
  function rebone(z: Drowned, c: Clip) {
    const body = rig.bodies[z.body], n = B.neck * 3, wp = z.wp, wq = z.wq; sample(c, 0, NEXT); solve(rig, body, NEXT, null, 0.5, 0.5, z.size, TQ, TP)
    const a = Math.atan2(wp[n] - wp[0], wp[n + 2] - wp[2]) - Math.atan2(TP[n] - TP[0], TP[n + 2] - TP[2]), s = Math.sin(a), co = Math.cos(a); z.yaw = wrap(a - Math.PI)
    // On the floor its hips lie on, if there is that floor under the root too: a railing can hold the root on the dock while the hips hang out over the slip.
    const own = z.position.y; if (z.fall.floor[0] > -1e8) { z.position.y = z.fall.floor[0] + 0.02; if (!ctx.world.move(z.position, D.set(0, -0.04, 0), RADIUS, HEIGHT).ground) z.position.y = own }
    shift(z, wp[0] - z.position.x, wp[2] - z.position.z)
    const dx = wp[0] - z.position.x, dz = wp[2] - z.position.z; z.shown.p[0] = (dx * co - dz * s) / z.size; z.shown.p[1] = (wp[1] - z.position.y) / (body.hip * z.size); z.shown.p[2] = (dx * s + dz * co) / z.size
    TQ[0] = 0; TQ[1] = -Math.sin(a / 2); TQ[2] = 0; TQ[3] = Math.cos(a / 2); mul(TQ, 0, wq, 0, z.shown.q, 0); for (let i = 1; i < BODY; i++) { conj(wq, rig.parent[i] * 4, TQ, 0); mul(TQ, 0, wq, i * 4, z.shown.q, i * 4) }
    z.was.q.set(z.shown.q); z.was.p.set(z.shown.p); z.veer = z.lag = z.bank = z.ahead = z.soon = z.late = 0; z.fall.on = false; z.slips = 1; z.pitch = 0; z.fadeIn.left = 0; z.spring.fill(0); z.fling.fill(0); z.dip = z.dipping = 0; z.vy = 0
  }
  function dying(z: Drowned, dt: number) {
    z.look = 0; z.hands = 0; z.curlL = z.curlR = 0.35; if (z.pinned > ctx.now) { z.since = Math.min(z.since, DEAD.lie * 0.6); z.fall.asleep = false }
    if (z.since > DEAD.lie) z.fade = Math.min(1, (z.since - DEAD.lie) / DEAD.fade); if (z.fade >= 1) free(z)
  }

  // ---------------------------------------------------------- the pose
  function pose(z: Drowned, dt: number) {
    wear(z, dt)
    if (z.fall.on) z.fall.pin = z.pinned > ctx.now ? z.pin : null
    if (z.fall.on && z.fall.asleep && !lies(z.fall)) wake(z.fall)
    if (z.fall.on && z.fall.asleep && !z.fall.pin && z.grabs <= 0 && z.feign !== 2) { // Nothing of it moves any more but the face.
      z.pq.set(z.wq); z.pp.set(z.wp); for (let i = 0; i < 4; i++) z.wq[B.jaw * 4 + i] = z.wq[B.head * 4 + i]; mouth(z, 1); if (z.feign) { const e = ctx.player.eye(V); eyes(z, e.x, e.y, e.z, dt) } trail(z, dt, true); return
    }
    if (!z.alive && z.fall.on && z.fall.time > z.fall.limp && !z.fall.asleep && !z.fall.pin && !z.snap && z.feign === 0 && z.grabs <= 0 && z.slips <= 0 && z.clasp.since >= 9) { // No muscle follows a clip any more: the fall alone says how it lies, and its fingers stay as they are.
      z.pq.set(z.wq); z.pp.set(z.wp); heap.gather(z, list); fall(z.fall, rig, rig.bodies[z.body], ctx.world, z.wq, z.wp, dt, ctx.player.position, heap); if (z.fall.fell) landed(z)
      for (let i = BODY * 4; i < BONES * 4; i += 4) { const q = z.wq, n = 1 / Math.sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2] + q[i + 3] * q[i + 3]); q[i] *= n; q[i + 1] *= n; q[i + 2] *= n; q[i + 3] *= n } // step after step from the last one: rounding must not add up
      mouth(z, 1); z.brow = z.wp[B.head * 3 + 1]; trail(z, dt); z.wounds.step(z.wq, dt); return
    }
    const body = rig.bodies[z.body], c = z.clip; if (!z.snap) { z.pq.set(z.wq); z.pp.set(z.wp) }
    z.at += dt * z.rate; if (c.loop && z.at > c.seconds * 64) z.at -= c.seconds * 64
    z.was.q.set(z.shown.q); z.was.p.set(z.shown.p); const soles = sample(c, z.at, z.shown); z.fadeIn.apply(z.shown, dt); const L = z.layer, sp = z.spring, fl = z.fling; L.fill(0)
    dangle(z, dt); for (const b of SPRUNG) for (let k = b * 3; k < b * 3 + 3; k++) { fl[k] += (-150 * sp[k] - 13 * fl[k]) * dt; sp[k] += fl[k] * dt; L[k] = sp[k] }
    z.dipping += (-130 * z.dip - 15 * z.dipping) * dt; z.dip = Math.max(0, z.dip + z.dipping * dt)
    z.moon = z.mode <= Mode.Pull || z.win !== null && z.mode === Mode.Climb && z.since < z.until * 0.6 ? 1 : Math.max(0, z.moon - dt * 1.2)
    { // Death does not straighten it at once either: it lets go in a quarter of a second.
      if (z.alive && ctx.now > z.twitchAt) { z.twitchAt = ctx.now + 1.2 + ctx.random() * 5; const k = ctx.random(), a = (ctx.random() - 0.5) * 9; fl[(k < 0.5 ? B.head : k < 0.75 ? B.spine3 : B.armL) * 3 + (k < 0.3 ? 2 : 1)] += a }
      const br = BROKEN[z.gait], m = z.mode, k = !z.alive || z.lost >= 2 || z.fall.on || z.perched ? 0 : m <= Mode.Approach || m === Mode.Chase || m === Mode.Stare ? br.shows : m === Mode.Pull || m === Mode.Attack || m === Mode.Stagger ? br.shows * 0.3 : 0
      const tall = Math.max(0.15, Math.min(1, (z.shown.p[1] - 0.52) / 0.2)) // a clip that runs bent low is broken enough
      z.shows += Math.max(-4 * dt, Math.min(2.2 * dt, k * tall - z.shows)); L[B.head * 3 + 2] += z.tilt * 0.55 * (1 - z.shows); L[B.neck * 3 + 2] += z.tilt * 0.3 * (1 - z.shows); if (z.hark === 0) z.cock = Math.max(0, z.cock - dt * 4); if (z.cock > 0) { const k = smooth(z.cock) * (z.mirror ? 1 : -1); L[B.head * 3 + 2] += 0.62 * k; L[B.neck * 3 + 2] += 0.45 * k; L[B.spine3 * 3 + 2] += 0.12 * k } if (z.shows > 0.01) twist(WRONGS[z.wrong], z.mirror, z.shows, L)
      if (z.gait === 'crawl' && z.rate === 0 && z.mode === Mode.Chase) fl[B.spine2 * 3] += Math.sin(ctx.now * 2.6 + z.seed * 40) * 15 * dt // It waits, but its back heaves.
      // It sinks on the bad leg, and throws its body over it.
      if (z.shows > 0.1 && c.travel > 0.05 && soles === (z.mirror ? 2 : 1)) { z.dipping += br.limp * 190 * dt; fl[B.spine2 * 3 + 2] += (z.mirror ? 1 : -1) * br.limp * 320 * dt }
    }
    sway(z, dt, L)
    for (let i = 0; i < 3; i++) { const v = NECK[i] * 3; L[v] += z.raise * BEND[i]; L[v + 1] += z.across * BEND[i] }
    // Over a sill the pose is worked out lying down and turned afterwards. What is laid over it is meant for the body as you see it.
    const hung = z.perched || z.fall.on && z.pitch !== 0 // also while it slides off: its muscles pull towards the pose as it hung
    if (hung) { const s = Math.sin(-z.pitch), c = Math.cos(-z.pitch); for (let k = 0; k < L.length; k += 3) { const y = L[k + 1], w = L[k + 2]; L[k + 1] = y * c - w * s; L[k + 2] = y * s + w * c } }
    z.shown.p[1] -= z.dip; solve(rig, body, z.shown, L, z.curlL, z.curlR, z.size, z.wq, z.wp); z.shown.p[1] += z.dip
    const wq = z.wq, wp = z.wp, a = z.yaw + Math.PI, s = Math.sin(a), co = Math.cos(a), px = z.position.x, py = z.position.y + z.lift, pz = z.position.z
    if (hung) turnOver(z, z.pitch, z.perch - py)
    if (z.look > 0 && z.alive && !z.fall.on) gaze(z, s, co, dt); else { const k = Math.max(0, 1 - 4 * dt); z.raise *= k; z.across *= k }
    // What the body does to bring its hands to a plank is only seen. Where it stands and how far it hauls itself up go by the pose without it.
    const brow = Math.fround(wp[B.head * 3 + 1] + py), W = z.clasp; follow(W, z.holds && z.mode === Mode.Pull && z.alive ? ctx.stations?.grip?.(z.id) ?? null : null, dt); lean(W, wq, wp)
    // World to body axes: undo the place, then the turn.
    // The hands follow what they are to hold, fast but not at once: they let go when a board breaks, they do not vanish from it.
    const on = z.grip > 0.01 ? Math.min(1, dt * 22) : 1; z.gripX += (z.handX - z.gripX) * on; z.gripY += (z.handY - z.gripY) * on; z.gripZ += (z.handZ - z.gripZ) * on; z.grip += Math.max(-10 * dt, Math.min(10 * dt, (W.busy ? 0 : z.hands) - z.grip))
    if (z.grip > 0.01) for (let k = 0; k < 2; k++) {
      const side = (k ? -1 : 1) * 0.19, wx = z.gripX - px, wz = z.gripZ - pz, bx = wx * co - wz * s + side * 0.75, bz = wx * s + wz * co, arm = k ? B.armR : B.armL
      reach(z, body, 0, arm, bx, z.gripY - py + (k ? 0.03 : -0.02), bz, z.grip)
    }
    if (z.shows > 0.02) for (const r of WRONGS[z.wrong].arms) { // An arm that is held out to you.
      const right = (r.arm === 1) === z.mirror, arm = right ? B.armR : B.armL, sh = arm * 3, side = right ? -1 : 1, t = ctx.now * 1.3 + z.seed * 80 + r.arm * 2, tall = 1.75 * z.size, front = wp[B.spine3 * 3 + 2]
      reach(z, body, 1, arm, wp[sh] * 0.7 + side * r.out * tall + 0.05 * Math.sin(t), wp[1] + (r.high - 0.53) * tall + 0.05 * Math.sin(t * 1.4), front + r.far * tall + 0.04 * Math.sin(t * 0.8), z.shows * 0.92)
    }
    if (z.mode !== Mode.Pull && z.mode !== Mode.Attack) z.grope = Math.max(0, z.grope - dt * 3.2)
    if (z.grope > 0.01) { const wx = z.gropeX - px, wz = z.gropeZ - pz; reach(z, body, 2, z.palm ? B.armR : B.armL, wx * co - wz * s, z.gropeY - py, wx * s + wz * co, smooth(z.grope)) }
    if (z.dip > 0.004) for (let k = 0; k < 2; k++) { const f = (k ? B.footR : B.footL) * 3; limb(wq, wp, k ? B.thighR : B.thighL, wp[f], wp[f + 1] + z.dip * z.size, wp[f + 2], 1, 0, 0, 0.1, k ? B.ballR : B.ballL) }
    if (dt > 0) feet(z, z.perched ? 0 : soles, s, co, dt)
    place(wq, wp, px, py, pz, a); if (z.fall.on) { if (!z.fall.asleep) heap.gather(z, list); fall(z.fall, rig, body, ctx.world, wq, wp, dt, z.alive ? null : ctx.player.position, heap) } if (z.fall.fell && !z.alive) landed(z)
    if (W.since < 9) clasp(W, rig, body, z.size, wq, wp, z.position, s, co, dt)
    if (z.feign !== 2 && z.grabs > 0) z.grabs = Math.max(0, z.grabs - dt * 6)
    if (z.grabs > 0) { if (z.alive) { const e = ctx.player.eye(V); rouse(wq, wp, e.x, e.y, e.z, z.grabs) } const a = z.palm ? B.armR : B.armL; limb(wq, wp, a, z.gropeX, z.gropeY, z.gropeZ, z.grabs, 0, 0.1 * z.grabs, 0, a + 2); fingersOf(z, body, z.palm) }
    if (z.fall.on) z.heft.known = false; else { const h = z.heft, w = z.mode <= Mode.Climb ? z.win : null; if ((h.walled = w !== null && w.spot.sill > 0.3)) { const o = w!.spot, l = h.wall; l[0] = o.position.x; l[1] = o.position.z; l[2] = w!.ix; l[3] = w!.iz; l[4] = -w!.deep; l[5] = o.position.y + o.sill }
      const m = h.step(wq, wp, s, co, dt, z.mode === Mode.Attack, z.snap); if (m & 1) fingersOf(z, body, false); if (m & 2) fingersOf(z, body, true)
    }
    if (!z.fall.on) z.fall.elbows.step(wq, wp, z.snap)
    if (z.slips > 0) { // The joints of a heap are a little out of place. They slide back as it gets up.
      if (z.slips === 1) for (let i = 0; i < z.slip.length; i++) z.slip[i] = z.pp[i] - wp[i]
      const k = smooth(z.slips); for (let i = 0; i < z.slip.length; i++) wp[i] += z.slip[i] * k; z.slips = Math.max(0, z.slips - dt * 3)
    }
    if (z.alive) { const e = ctx.player.eye(V); eyes(z, e.x, e.y, e.z, dt) }
    mouth(z, 1 - z.grabs) // on top of what the fall made of it, and the one that plays dead opens its mouth itself
    z.brow = W.ahead || W.up || W.bow ? brow : wp[B.head * 3 + 1]
    if (z.snap) z.swings.reset(); trail(z, dt); z.wounds.step(z.wq, dt)
    if (z.snap) { z.pq.set(wq); z.pp.set(wp); z.snap = false }
  }
  /** Arms are heavy and nobody holds them: they stay behind when it starts or turns, and go on when it stops. */
  function dangle(z: Drowned, dt: number) {
    const w = z.went, fresh = z.snap, vx = (z.position.x - w[0]) / dt, vz = (z.position.z - w[1]) / dt, vy = wrap(z.yaw - w[2]) / dt, much = fresh || !z.alive || z.fall.on || z.perched ? 0 : ARMS.lag * (1 - z.hands) * (z.mode === Mode.Attack ? 0.35 : 1) * smooth((z.wp[B.head * 3 + 1] - z.wp[1] - 0.25) / 0.2) // one on all fours stands on them
    const ax = jerk(vx - w[3]), az = jerk(vz - w[4]), turned = jerk((vy - w[5]) * 0.2) / 0.2, a = z.yaw + Math.PI, s = Math.sin(a), co = Math.cos(a); w[0] = z.position.x; w[1] = z.position.z; w[2] = z.yaw; w[3] = fresh ? 0 : vx; w[4] = fresh ? 0 : vz; w[5] = fresh ? 0 : vy; if (much <= 0) return
    for (let k = 0; k < 2; k++) {
      const b = (k ? B.armR : B.armL) * 3, h = b + 6, wp = z.wp, x = wp[h] - wp[b], y = wp[h + 1] - wp[b + 1], q = wp[h + 2] - wp[b + 2], l = long(x, y, q) || 1, sp = z.spring, out = long(sp[b], sp[b + 1], sp[b + 2]) / ARMS.far, free = much * smooth((wp[h + 1] - z.position.y - 0.3) / 0.3) / (1 + out * out) // not a hand that carries it, and the further out it is, the less
      // The shoulder is pushed this way, so the hand turns about it the other way.
      const px = ax + turned * (wp[b + 2] - z.position.z), pz = az - turned * (wp[b] - z.position.x), tx = -y * pz / l, ty = (x * pz - q * px) / l, tz = y * px / l, fx = (tx * co - tz * s) * free, fz = (tx * s + tz * co) * free
      z.fling[b] += fx; z.fling[b + 1] += ty * free; z.fling[b + 2] += fz; z.fling[b + 3] += Math.min(0, fx) * ARMS.whip // an elbow bends one way only
    }
  }
  /** The hips turn first, the shoulders come after them. It leans into a turn, and ahead as it starts and as it stops: what is above the legs is late both times. */
  function sway(z: Drowned, dt: number, L: Float32Array) {
    if (z.snap) { z.veer = z.lag = z.bank = z.ahead = 0; z.soon = z.late = z.going; z.leadX = z.leadZ = 0 } // it was put there
    const up = z.alive && !z.fall.on && !z.perched && z.gait !== 'crawl' && z.mode !== Mode.Climb && z.mode !== Mode.Pull && z.mode !== Mode.Up, w = up ? z.veer : 0, hold = z.mode === Mode.Attack ? 0.4 : 1, v = up ? z.going : 0
    z.lag += (Math.max(-TURN.most, Math.min(TURN.most, -w * TURN.lag * hold)) - z.lag) * Math.min(1, dt * TURN.back); z.bank += (Math.max(-TURN.lean, Math.min(TURN.lean, v * w * TURN.bank)) - z.bank) * Math.min(1, dt * 7)
    z.soon += (v - z.soon) * Math.min(1, dt * 9); z.late += (v - z.late) * Math.min(1, dt * 3); z.ahead += (Math.min(TURN.lean, Math.abs(z.soon - z.late) * TURN.ahead) * hold - z.ahead) * Math.min(1, dt * 10)
    for (let i = 0; i < 3; i++) { const b = SPINE[i] * 3, k = SHARE[i]; L[b] += z.ahead * k; L[b + 1] += z.lag * k; L[b + 2] -= z.bank * k }
    L[B.neck * 3 + 2] += z.bank * 0.6; L[B.neck * 3] -= z.ahead * 0.6 // the head stays level
  }
  /** What hangs on it swings after it. */
  function trail(z: Drowned, dt: number, still = false) { z.swings.step(rig.bodies[z.body], z.size, z.wq, z.wp, z.fall.on && z.fall.floor[0] > -1e8 ? z.fall.floor[0] : z.position.y, dt, still, z.fall.on) }
  function mouth(z: Drowned, much: number) { turn(z.face.jaw * much, 0, 0, TQ, 0); mul(z.wq, B.jaw * 4, TQ, 0, z.wq, B.jaw * 4) }
  /** What the body is at shows in its face. */
  function wear(z: Drowned, dt: number) {
    const m = z.mode, d = DOING; d.alive = z.alive; d.attack = m === Mode.Attack || m === Mode.Pull || z.feign === 2; d.stare = m === Mode.Stare; d.hurt = m === Mode.Stagger; d.feign = z.feign === 1; d.pace = Math.min(1, z.going / 5); z.face.step(z, d, ctx.now, dt)
  }
  /** Pitches the whole body about its hips and puts those over the root, at this height. */
  function turnOver(z: Drowned, pitch: number, high: number) {
    const q = z.wq, p = z.wp, s = Math.sin(pitch), c = Math.cos(pitch), x0 = p[0], y0 = p[1], z0 = p[2]; TQ[0] = Math.sin(pitch / 2); TQ[1] = TQ[2] = 0; TQ[3] = Math.cos(pitch / 2)
    for (let i = 0; i < BONES; i++) { mul(TQ, 0, q, i * 4, q, i * 4); const y = p[i * 3 + 1] - y0, w = p[i * 3 + 2] - z0; p[i * 3] -= x0; p[i * 3 + 1] = high + y * c - w * s; p[i * 3 + 2] = y * s + w * c }
  }
  /** what: 0 holds something, 1 is held out, 2 strikes or feels about. An arm can be on its way from one to the other, and each keeps its own elbow. */
  function reach(z: Drowned, body: Body, what: number, arm: number, x: number, y: number, w: number, weight: number) {
    const right = arm === B.armR, side = right ? -1 : 1, one = what * 2 + (right ? 1 : 0), at = one * 6, sh = arm * 3
    const room = smooth((long(x - z.wp[sh], y - z.wp[sh + 1], w - z.wp[sh + 2]) - 0.12) / 0.3) // no arm folds up into its own shoulder
    if (ctx.now - z.bent[one] > STEP * 1.5) { z.elbows.fill(0, at, at + 6); z.free[one] = room }
    z.bent[one] = ctx.now; z.free[one] += Math.max(-8 * STEP, Math.min(8 * STEP, room - z.free[one])); weight *= z.free[one]
    limb(z.wq, z.wp, arm, x, y, w, weight, side * 0.12 * weight, -0.16 * weight, -0.05 * weight, arm + 2, z.elbows, at); fingersOf(z, body, right)
  }
  function fingersOf(z: Drowned, body: Body, right: boolean) { // The hand moved: its fingers go with it.
    const from = right ? B.indexR : B.indexL, wq = z.wq, wp = z.wp; for (let i = from; i < from + 10; i++) { const p = rig.parent[i], v = i * 3, o = p * 3, q = p * 4, x = body.off[v] * z.size, y = body.off[v + 1] * z.size, w = body.off[v + 2] * z.size, a = wq[q], b = wq[q + 1], c = wq[q + 2], d = wq[q + 3], tx = 2 * (b * w - c * y), ty = 2 * (c * x - a * w), tz = 2 * (a * y - b * x); wp[v] = wp[o] + x + d * tx + b * tz - c * ty; wp[v + 1] = wp[o + 1] + y + d * ty + c * tx - a * tz; wp[v + 2] = wp[o + 2] + w + d * tz + a * ty - b * tx }
  }
  /** The head follows the player, as far as a neck goes. Kept in the layer, so it is one step late and never jumps. */
  function gaze(z: Drowned, s: number, co: number, dt: number) {
    const e = ctx.player.eye(V), watch = attend(z, e, long(e.x - z.position.x, e.z - z.position.z), ctx.now, z.mode === Mode.Attack || z.hark === 2 && z.since >= z.until, dt), wx = e.x - z.position.x, wz = e.z - z.position.z, x = wx * co - wz * s, w = wx * s + wz * co, y = e.y - z.position.y - z.wp[B.head * 3 + 1], h = B.head * 4, q = z.wq
    const fx = 2 * (q[h] * q[h + 2] + q[h + 3] * q[h + 1]), fy = 2 * (q[h + 1] * q[h + 2] - q[h + 3] * q[h]), fz = 1 - 2 * (q[h] * q[h] + q[h + 1] * q[h + 1])
    let yaw = wrap(Math.atan2(x, w) - Math.atan2(fx, fz)), pitch = Math.asin(Math.max(-1, Math.min(1, fy))) - Math.atan2(y, long(x, w)); if (Math.abs(Math.atan2(x, w)) > 1.9) yaw = 0
    // Close by, however low it is bent, it works its face up until the eyes meet yours: further off the neck stays as broken as it is.
    const near = z.look * Math.max(z.hark === 2 ? 1 : watch, smooth((FACE.from - long(x, w)) / (FACE.from - FACE.full))) * (z.mode === Mode.Stagger ? 0.2 : 1), go = FACE.quick * near * dt, back = FACE.quick * 0.4 * (1 - near) * dt
    z.raise = Math.max(-FACE.up, Math.min(FACE.down, z.raise + pitch * go - z.raise * back)); z.across = Math.max(-FACE.side, Math.min(FACE.side, z.across + yaw * go - z.across * back))
    // A blow carries it down with it, but not out of your sight: the back holds against that, the harder the lower the head is, and the nearer it is the higher that has to be. Never over backwards.
    if (z.mode === Mode.Attack && z.blows) { const high = e.y - z.position.y, low = Math.max(FACE.low, Math.min(FACE.most, high - FACE.sight * long(x - z.wp[B.head * 3], w - z.wp[B.head * 3 + 2]))), hold = smooth((low - z.wp[B.head * 3 + 1]) / 0.2) * smooth((z.wp[B.head * 3 + 2] - z.wp[B.pelvis * 3 + 2]) / 0.3) * near * FACE.back * dt; z.fling[B.spine1 * 3] -= hold; z.fling[B.spine2 * 3] -= hold }
    const k = z.look * (z.mode === Mode.Attack ? 0.5 : 0.75), g = 26; yaw = Math.max(-1.05, Math.min(1.05, yaw)) * k; pitch = Math.max(-0.7, Math.min(0.7, pitch)) * k
    // A push on the springs of neck and head, not a turn: it arrives with weight.
    z.fling[B.head * 3 + 1] += yaw * g * 0.1; z.fling[B.neck * 3 + 1] += yaw * g * 0.07; z.fling[B.head * 3] += pitch * g * 0.09; z.fling[B.neck * 3] += pitch * g * 0.06
  }
  /** A sole that stands stays where it stands, whatever the blending above it does. When it has to be somewhere else it takes a step, it does not glide. */
  function feet(z: Drowned, soles: number, s: number, co: number, dt: number) {
    const m = z.mode, on = z.gait !== 'crawl' && (m === Mode.Chase || m === Mode.Approach || m === Mode.Stare || m === Mode.Pull || m === Mode.Attack || m === Mode.Stagger), still = z.clip.travel < 0.05, wp = z.wp
    // In a lunge the body goes on over its feet, further than the clip walks: a foot steps to where it will be needed, ahead of it, and stands there until the body has passed over it.
    const own = m === Mode.Attack ? (travel(z.clip, z.at) - travel(z.clip, z.at - dt * z.rate)) / dt : 0, gx = m === Mode.Attack ? z.went[3] - own * s : 0, gz = m === Mode.Attack ? z.went[4] - own * co : 0, fast = long(gx, gz), lead = fast > 0.3 ? Math.min(STRIDE.lead / fast, STRIDE.soon) : 0, far = (still && fast < 0.5 ? STRIDE.still : STRIDE.far) * z.size, soon = Math.min(1, dt * 12); let stood = 0
    z.leadX += (gx * lead - z.leadX) * soon; z.leadZ += (gz * lead - z.leadZ) * soon
    for (let k = 0; k < 2; k++) {
      const f = (k ? B.footR : B.footL) * 3, x = wp[f], w = wp[f + 2], X = x * co + w * s + z.position.x, Z = w * co - x * s + z.position.z, bit = 1 << k, o = k * 3, q = (k ? B.footR : B.footL) * 4
      // The next clip may say that it stands while it is still up in the air on its way there: then it comes down first.
      const down = on && (soles & bit) !== 0 && (z.fadeIn.left <= 0 || (z.soles & bit) !== 0 || wp[f + 1] < STRIDE.down * z.size && long(X - z.pp[f], Z - z.pp[f + 2]) < STRIDE.slow * dt)
      // Which way its toes point. One that stands on them only points down, and says nothing about that.
      const tx = 2 * (z.wq[q] * z.wq[q + 2] + z.wq[q + 3] * z.wq[q + 1]), tz = 1 - 2 * (z.wq[q] * z.wq[q] + z.wq[q + 1] * z.wq[q + 1]), flat = tx * tx + tz * tz > 0.12, toes = flat ? Math.atan2(tx, tz) + z.yaw : z.heading[k]
      if (down) stood |= bit
      let ox = z.plant[o] - X, oz = z.plant[o + 1] - Z, l = long(ox, oz), up = 0, tw = 0; if (z.snap || l > 1) z.heading[k] = flat ? toes : z.yaw; else tw = wrap(z.heading[k] - toes); if (tw > TURN.foot || tw < -TURN.foot) { tw = tw > 0 ? TURN.foot : -TURN.foot; z.heading[k] = toes + tw } if (l > 1) { ox = oz = l = 0; z.step[k] = 0; z.plant[o] = X; z.plant[o + 1] = Z }
      if (z.step[k] > 0) { // In the air, from where it stood to where it belongs now.
        z.step[k] = Math.max(0, z.step[k] - dt / STRIDE.seconds[z.gait]); const u = 1 - z.step[k], g = 1 - smooth(u); up = Math.sin(u * Math.PI) * STRIDE.high * z.size * Math.min(1, l * 5); ox = ox * g + z.leadX * (1 - g); oz = oz * g + z.leadZ * (1 - g); tw *= g
        if (z.step[k] === 0) { z.plant[o] = X + ox; z.plant[o + 1] = Z + oz; z.planted[k] = down ? 1 : 0; z.heading[k] = toes; if (still) ctx.bus.emit('zombie:step', { id: z.id, at: point(X, z.position.y, Z), gait: 'walk' }) }
      } else {
        const was = z.planted[k]; if (l > STRIDE.most) { ox *= STRIDE.most / l; oz *= STRIDE.most / l; l = STRIDE.most; z.plant[o] = X + ox; z.plant[o + 1] = Z + oz }
        if (down && !(z.soles & bit)) { ox *= was; oz *= was; tw *= was; z.heading[k] = toes + tw; z.plant[o] = X + ox; z.plant[o + 1] = Z + oz; z.planted[k] = 1; if (!still && m !== Mode.Pull) ctx.bus.emit('zombie:step', { id: z.id, at: point(X, z.position.y, Z), gait: z.gait }) }
        else {
          z.planted[k] = down ? Math.min(1, was + dt * 12) : Math.max(0, was - dt * 9); if (z.planted[k] <= 0) { z.plant[o] = X; z.plant[o + 1] = Z; ox = oz = tw = 0; z.heading[k] = toes }
          if (down && (l > far || still && Math.abs(tw) > TURN.step) && z.step[1 - k] <= 0 && !(lead > 0 && ox * gx + oz * gz > 0)) z.step[k] = 1 // a foot that is ahead waits for the body
        }
        ox *= z.planted[k]; oz *= z.planted[k]; tw *= z.planted[k]
      }
      // What it still had of its old way may take a foot below the floor.
      const under = STRIDE.ankle * z.size - wp[f + 1] - up; if (on && z.fadeIn.moves && z.fadeIn.left > 0 && under > 0) up += under
      if (up > 0 || Math.abs(ox) + Math.abs(oz) > 1e-4) limb(z.wq, wp, k ? B.thighR : B.thighL, x + ox * co - oz * s, wp[f + 1] + up, w + ox * s + oz * co, 1, 0, 0, 0.1, k ? B.ballR : B.ballL)
      if (Math.abs(tw) > 1e-3) swivel(z.wq, wp, k ? B.thighR : B.thighL, tw)
    }
    z.soles = stood
  }

  /** Turns a foot about the ankle, with the toes, and the leg half as much about the line from the hip to it: hip and ankle stay where they are. */
  function swivel(wq: Float32Array, wp: Float32Array, t: number, by: number) {
    const a = t * 3, k = a + 3, e = a + 6, b = a + 9; let x = wp[a] - wp[e], y = wp[a + 1] - wp[e + 1], w = wp[a + 2] - wp[e + 2]; const l = long(x, y, w) || 1, h = Math.sin(by / 4) / l; x *= h; y *= h; w *= h; TQ[0] = x; TQ[1] = y; TQ[2] = w; TQ[3] = Math.cos(by / 4)
    mul(TQ, 0, wq, t * 4, wq, t * 4); mul(TQ, 0, wq, t * 4 + 4, wq, t * 4 + 4); rotate(TQ, 0, wp[k] - wp[a], wp[k + 1] - wp[a + 1], wp[k + 2] - wp[a + 2], TP, 0); for (let i = 0; i < 3; i++) wp[k + i] = wp[a + i] + TP[i]
    TQ[0] = TQ[2] = 0; TQ[1] = Math.sin(by / 2); TQ[3] = Math.cos(by / 2); mul(TQ, 0, wq, t * 4 + 8, wq, t * 4 + 8); mul(TQ, 0, wq, t * 4 + 12, wq, t * 4 + 12); rotate(TQ, 0, wp[b] - wp[e], wp[b + 1] - wp[e + 1], wp[b + 2] - wp[e + 2], TP, 0); for (let i = 0; i < 3; i++) wp[b + i] = wp[e + i] + TP[i]
  }

  // ---------------------------------------------------------- being hit
  const hits: ZombieHit[] = Array.from({ length: 256 }, () => ({ id: 0, part: 'torso' as HitPart, point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0 })); let hi = 0
  const found: { distance: number; bone: number } = { distance: 0, bone: 0 }
  function ray(o: THREE.Vector3, d: THREE.Vector3, max: number) {
    const out: ZombieHit[] = []
    for (const z of list) { if (!z.alive || !sweep(z, rig.bodies[z.body], o, d, max, found, W)) continue; const h = hits[hi++ % hits.length]; h.id = z.id; h.part = part(found.bone); h.distance = found.distance; h.point.copy(d).multiplyScalar(found.distance).add(o); h.normal.copy(W); out.push(h) }
    return out.sort((a, b) => a.distance - b.distance)
  }
  function near(p: THREE.Vector3, d: THREE.Vector3, reach: number, half: number) {
    const out: ZombieHit[] = []
    for (const z of list) { if (!z.alive || !reachOf(z, rig.bodies[z.body], p, d, reach, half, found, W)) continue; const h = hits[hi++ % hits.length]; h.id = z.id; h.part = part(found.bone); h.distance = found.distance; const b = found.bone * 3; h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2]); h.normal.copy(d).negate(); out.push(h) }
    return out.sort((a, b) => a.distance - b.distance)
  }
  /** The struck part gives way: a turn about the joints above it, from the lever of the blow. */
  function flinch(z: Drowned, h: ZombieHit, d: THREE.Vector3, power: number) {
    const a = z.yaw + Math.PI, s = Math.sin(a), c = Math.cos(a), dx = d.x * c - d.z * s, dy = d.y, dz = d.x * s + d.z * c, wx = h.point.x - z.position.x, wz = h.point.z - z.position.z, px = wx * c - wz * s, pz = wx * s + wz * c, py = h.point.y - z.position.y
    const kick = (b: number, g: number) => { const v = b * 3, jx = z.wp[v] - z.position.x, jz = z.wp[v + 2] - z.position.z, rx = px - (jx * c - jz * s), ry = py - (z.wp[v + 1] - z.position.y), rz = pz - (jx * s + jz * c), l = Math.max(0.12, long(rx, ry, rz)), k = g * power / l; z.fling[v] += Math.max(-26, Math.min(26, (ry * dz - rz * dy) * k)); z.fling[v + 1] += Math.max(-26, Math.min(26, (rz * dx - rx * dz) * k)); z.fling[v + 2] += Math.max(-26, Math.min(26, (rx * dy - ry * dx) * k)) }
    if (h.part === 'head') { kick(B.neck, 9); kick(B.head, 13); kick(B.spine3, 3) } else if (h.part === 'arm') { const left = px > 0; kick(B.spine3, 8); kick(B.spine2, 5); kick(left ? B.armL : B.armR, 9) } else if (h.part === 'leg') { const left = px > 0; kick(left ? B.thighL : B.thighR, 6); z.dipping += 1.5 * power; kick(B.spine2, 2) } else { kick(B.spine1, 4); kick(B.spine2, 5); kick(B.spine3, 6); z.fling[B.head * 3] += -dz * 7 * power }
  }
  type How = { weapon: string; dir: THREE.Vector3; push: number; by: 'gun' | 'melee' | 'blast' | 'pickup' }
  const onFeet = (z: Drowned) => z.mode === Mode.Chase || z.mode === Mode.Attack || z.mode === Mode.Stare || z.mode === Mode.Stagger || z.mode === Mode.Up
  function damage(h: ZombieHit, amount: number, o: How) {
    const z = list.find(a => a.id === h.id); if (!z || !z.alive) return
    z.face.wince(); z.health -= amount; const lethal = z.health <= 0, share = amount / z.full, power = Math.min(1.7, 0.45 + share * 1.1 + o.push * 0.09), left = side(z, h.point) > 0; z.struckBy.copy(o.dir).normalize(); harm(z, h, share, lethal, o)
    if (!z.fall.on) flinch(z, h, o.dir, power)
    ctx.bus.emit('zombie:hit', { id: z.id, part: h.part, damage: amount, point: h.point, dir: o.dir, weapon: o.weapon, lethal })
    if (lethal) { die(z, h, o); return }
    if (z.feign) { z.feign = 0; z.until = Math.min(z.until, z.since + 0.25); jolt(z, o, 0.5) } // found out
    if (h.part === 'leg') {
      z.hurtLeg[left ? 0 : 1] += share; const both = o.by === 'blast' && chance(DOWN.blast)
      if (z.gait !== 'crawl' && onFeet(z) && (both || z.hurtLeg[left ? 0 : 1] > DOWN.legs)) { if (both || left) lose(z, B.calfL); if (both || !left) lose(z, B.calfR); z.gait = 'crawl'; z.speed = between(GAITS.crawl.speed) * z.quick; knock(z, h, o.dir, Math.min(4, o.push), 0.12, 0.3); growl(z, 'hurt'); return }
    }
    if (onFeet(z) && z.gait !== 'crawl' && (o.push > DOWN.push || (o.by === 'blast' && share > DOWN.share))) { knock(z, h, o.dir, o.push, 0.16, between(DOWN.lie)); if (!corpse && ctx.now > feignAt && alive >= CORPSE.up && luck(z, 8513) < CORPSE.share) { corpse = z; z.feign = 1; z.until = between(CORPSE.lie) } growl(z, 'hurt'); return }
    if ((share > STAGGER.share || o.push > STAGGER.push) && ctx.now > z.staggerAt + STAGGER.again && (z.mode === Mode.Chase || z.mode === Mode.Attack || z.mode === Mode.Stare) && z.gait !== 'crawl') {
      const f = cast.flinch, from = o.dir.x * -Math.sin(z.yaw) + o.dir.z * -Math.cos(z.yaw), n = oneOf(h.part === 'head' ? f.head : o.push > STAGGER.push && from < 0 ? f.knock : f.body); z.staggerAt = ctx.now; enter(z, Mode.Stagger); z.until = 0.42 + Math.min(0.5, share * 0.6); play(z, n, 0.09, 0, 1.15); growl(z, 'hurt')
    } else if (ctx.now > z.growlAt - 2) growl(z, 'hurt')
  }
  /** A push for one that lies there: along the floor, so less of it the steeper the shot. */
  function jolt(z: Drowned, o: How, much: number) { const f = z.fall, k = o.push * much / (o.dir.length() || 1) * STEP; f.asleep = false; for (let i = 0; i < f.o.length; i += 3) { f.o[i] -= o.dir.x * k; f.o[i + 2] -= o.dir.z * k } }
  function knock(z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number, lie: number) { throwDown(z, h, dir, push, limp); enter(z, Mode.Down); z.until = lie }
  /** What has come down in this step, for the sound: the trunk once, and each hand and knee once. */
  function landed(z: Drowned) {
    const f = z.fall; for (let p = 0; p < LANDS.length; p++) {
      if (f.told & 1 << p) continue; let i = -1; for (const k of LANDS[p]) if (f.fell & 1 << k && !z.gone[BONE[k]] && (i < 0 || f.speed[k] > f.speed[i])) i = k
      if (i < 0) continue; f.told |= 1 << p; LAND.id = z.id; LAND.part = p ? p < 3 ? 'hand' : 'knee' : 'body'; LAND.at.set(f.x[i * 3], f.floor[i], f.x[i * 3 + 2]); LAND.surface = f.under[i]; LAND.speed = f.speed[i]; ctx.bus.emit('zombie:land', LAND)
    }
  }
  function lose(z: Drowned, bone: number) { const n = bone === B.head ? 2 : bone >= B.thighL ? 3 : 2; for (let k = 0; k < n; k++) z.gone[bone + k] = 1; if (bone === B.foreL || bone === B.foreR) z.gone.fill(1, bone === B.foreL ? B.indexL : B.indexR, (bone === B.foreL ? B.indexL : B.indexR) + 10) }
  /** Keeps where it was hit and which way the shot went, in the bind pose, so that the hole stays where it is on the body. No dice: what it looks like changes nothing. */
  function wound(z: Drowned, b: number, x: number, y: number, w: number, d: THREE.Vector3, radius: number, kind: Kind) {
    const l = d.length() || 1, k = WOUND.bone, near = part(b) === 'head' ? k.head : b === B.calfL || b === B.calfR || b === B.foreL || b === B.foreR ? k.shin : b >= B.thighL || part(b) === 'arm' ? k.limb : b >= B.spine2 ? k.ribs : k.soft
    z.wounds.add(b, rig.bodies[z.body].rest, z.wq, z.wp, z.size, x, y, w, d.x / l, d.y / l, d.z / l, radius, kind, near)
  }
  /** A shot: where it goes in and, if it was hard, where it comes out. A blade: a cut, never twice in the same place. A blast: up to three places on the side that faces it. */
  function harm(z: Drowned, h: ZombieHit, share: number, lethal: boolean, o: How) {
    const body = rig.bodies[z.body], p = h.point, l = o.dir.length() || 1, dx = o.dir.x / l, dy = o.dir.y / l, dz = o.dir.z / l
    if (o.by === 'blast') { for (let i = 0; i < WOUND.places; i++) { const [b, to] = TEARS[Math.floor(luck(z, 911 + z.nextTear) * TEARS.length)]; z.nextTear++; if (z.gone[b]) continue; const e = tip(z, body, b, to, 0.25 + 0.5 * luck(z, 517 + z.nextTear)), r = thick(z, body, b); wound(z, b, e[0] - dx * r, e[1] - dy * r, e[2] - dz * r, o.dir, WOUND.torn * (0.7 + 0.6 * luck(z, 271 + z.nextTear)) * Math.min(1, 0.4 + share), Kind.Torn) } return }
    if (o.by === 'melee') { const b = boneAt(z, body, p), a = luck(z, 613 + z.nextTear) * 0.12 - 0.06, c = luck(z, 197 + z.nextTear) * 0.12 - 0.06, r = 0.1 * z.size; z.nextTear++; wound(z, b, p.x - dx * r - dz * a, p.y - dy * r + c, p.z - dz * r + dx * a, o.dir, WOUND.blade, Kind.Cut); return }
    if (o.by !== 'gun') return
    const b = boneAt(z, body, p), radius = WOUND.shot + WOUND.more * Math.min(1, share); wound(z, b, p.x, p.y, p.z, o.dir, radius, Kind.In)
    if (lethal || share >= WOUND.through) { const on = thick(z, body, b) * 1.9; wound(z, b, p.x + dx * on, p.y + dy * on, p.z + dz * on, D.set(-dx, -dy, -dz), radius * WOUND.out, Kind.Out) }
  }
  /** Above 0: on its left. */
  function side(z: Drowned, p: THREE.Vector3) { const a = z.yaw + Math.PI; return (p.x - z.position.x) * Math.cos(a) - (p.z - z.position.z) * Math.sin(a) }
  /** Which way a shot past its middle turns it about itself. */
  function turnOf(z: Drowned, h: ZombieHit, d: THREE.Vector3) { return (h.point.z - z.wp[2]) * d.x - (h.point.x - z.wp[0]) * d.z > 0 ? 1 : -1 }
  function die(z: Drowned, h: ZombieHit, o: How) {
    const was = z.mode, a = z.yaw + Math.PI, l = long(o.dir.x, o.dir.z) || 1, on = (o.dir.x * Math.sin(a) + o.dir.z * Math.cos(a)) / l, aside = (o.dir.x * Math.cos(a) - o.dir.z * Math.sin(a)) / l, steady = onFeet(z) || was === Mode.Pull || was === Mode.Approach, d = cast.death
    leaveWindow(z); z.perched = false; z.health = 0; alive--; z.deadAt = ctx.now
    const gibbed = o.by === 'blast' ? o.push > 5 : h.part === 'head' && o.push > 5; if (gibbed) { if (h.part === 'head' || chance(0.35)) lose(z, B.head); if (o.by === 'blast') { if (chance(0.5)) lose(z, chance(0.5) ? B.calfL : B.calfR); if (chance(0.5)) lose(z, chance(0.5) ? B.foreL : B.foreR) } }
    // On its legs it has a way to go down, see death.ts. Thrown, or not on its legs, it is only weight: then the clip gives the first moment, and the push says for how long.
    const legs = steady && z.gait !== 'crawl' && !z.fall.on && z.lost === 0 && z.pinned <= ctx.now && !z.gone[B.calfL] && !z.gone[B.calfR], thrown = gibbed || o.by === 'blast' || o.push > DOWN.push, dice = ctx.random(), side = ctx.random() < 0.5 ? -1 : 1, more = ctx.random()
    CASE.part = h.part === 'torso' ? h.point.y < (z.wp[1] + z.wp[B.spine3 * 3 + 1]) / 2 ? 'belly' : 'chest' : h.part; CASE.going = z.going; CASE.behind = on > 0.6; CASE.last = alive === 0
    const way = thrown && z.pinned <= ctx.now && (legs || o.by === 'blast') ? Way.Thrown : !legs ? Way.Weight : choose(CASE, dice, ways), up = way >= Way.Stumble && way <= Way.Fold; if (legs) { ways[1] = ways[0]; ways[0] = way }
    if (!z.fall.on) {
      if (steady && z.gait !== 'crawl') play(z, up ? oneOf(h.part === 'head' ? cast.flinch.head : cast.flinch.body) : oneOf(h.part === 'head' && on < -0.5 && chance(0.6) ? d.head : on > 0.6 ? d.forward : on < -0.6 ? d.backward : aside > 0 ? d.left : d.right), 0.12, 0, 1.15)
      throwDown(z, h, o.dir, Math.min(9, 0.3 + o.push), !steady || z.gait === 'crawl' ? 0.1 : gibbed ? 0.14 : way !== Way.Weight && way !== Way.Thrown ? DEATH.limp[way] : way === Way.Weight && dice < 0.25 ? 0.22 : Math.max(0.18, 1.15 - o.push * 0.13) * (0.75 + more * 0.5))
      startDeath(z.fall, way, Math.sin(a), Math.cos(a), o.dir.x / l, o.dir.z / l, way === Way.Spin && Math.abs(on) > 0.3 ? turnOf(z, h, o.dir) : side, more, z.position.y, STEP)
    } else jolt(z, o, 0.5)
    enter(z, Mode.Dying); z.lift = 0; z.over = false
    ctx.bus.emit('zombie:die', { id: z.id, part: h.part, point: h.point, dir: o.dir, weapon: o.weapon, by: o.by, gibbed })
  }
  function blast(at: THREE.Vector3, radius: number, amount: number, weapon: string) {
    for (const z of [...list]) {
      if (!z.alive) continue; const b = B.spine2 * 3, dir = point(z.wp[b] - at.x, z.wp[b + 1] - at.y, z.wp[b + 2] - at.z), d = dir.length(); if (d > radius) continue
      dir.multiplyScalar(1 / Math.max(d, 1e-3)); if (d > 0.6 && ctx.world.ray(V.copy(at), dir, d - 0.3)) continue
      const h = hits[hi++ % hits.length], low = at.y < z.position.y + 0.5 && d < radius * 0.5; h.id = z.id; h.part = low ? 'leg' : 'torso'; h.distance = d; h.normal.copy(dir).negate(); h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2]).addScaledVector(dir, -0.15)
      dir.y += 0.35; dir.normalize(); const f = 1 - d / radius * 0.75; damage(h, amount * f, { weapon, dir, push: 9 * f, by: 'blast' })
    }
  }
  function killAll(by: 'pickup') {
    for (const z of [...list]) { if (!z.alive) continue; const h = hits[hi++ % hits.length], b = B.spine3 * 3, a = ctx.random() * Math.PI * 2; h.id = z.id; h.part = 'torso'; h.distance = 0; h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2]); h.normal.set(0, 1, 0); const dir = point(Math.cos(a), 0, Math.sin(a)); ctx.bus.emit('zombie:hit', { id: z.id, part: 'torso', damage: z.health, point: h.point, dir, weapon: '', lethal: true }); die(z, h, { weapon: '', dir, push: 1, by }) }
  }

  /** The harpoon: the chest is held at this point. Alive it hangs on it and struggles. Dead it hangs there, and drops when the time is over. */
  /** Held where the harpoon went in. It ends a blow that was on its way: the arm sinks, and nobody waits for its turn. */
  function pin(id: number, to: THREE.Vector3, seconds: number) { const z = list.find(a => a.id === id); if (!z || z.mode === Mode.Climb || z.mode === Mode.Rise) return; z.pin.copy(to).addScaledVector(z.struckBy, -0.15); z.pinned = ctx.now + seconds; z.vy = 0; z.fall.asleep = false; if (z.mode === Mode.Attack) { z.nextBlow = z.pinned + between(ATTACK.pause); chase(z) } }
  function held(z: Drowned, dt: number) { const b = B.spine3 * 3, k = Math.min(1, dt * 14); ctx.world.move(z.position, D.set((z.pin.x - z.wp[b]) * k, -0.5 * dt, (z.pin.z - z.wp[b + 2]) * k), RADIUS, HEIGHT); stand(z); z.going = z.hands = 0; z.since -= dt; z.markAt = ctx.now; if (ctx.now > z.twitchAt - 0.9) z.twitchAt = 0 }
  function hurry() { for (const z of list) if (z.alive && z.gait === 'walk') { z.gait = 'run'; z.speed = between(GAITS.run.speed) * z.quick; z.stared = false } }

  const run = [rise, approach, pull, climb, hunt, stare, fight, stagger, down, up, dying]
  function step(dt: number) {
    tick++; apart(dt)
    if (harker && (!harker.alive || harker.hark === 0 || harker.mode !== Mode.Chase && harker.mode !== Mode.Stare)) { harker.hark = 0; harker = null; harkAt = ctx.now + between(LISTEN.pause) }
    if (corpse && (corpse.mode !== Mode.Down || !corpse.feign)) { corpse.feign = 0; corpse = null; feignAt = ctx.now + between(CORPSE.pause) }
    for (let i = list.length - 1; i >= 0; i--) { const z = list[i]; z.since += dt; if (z.pinned > ctx.now && z.alive && !z.fall.on && z.mode !== Mode.Climb) held(z, dt); else run[z.mode](z, dt); if (z.body < 0) continue; if (z.alive && z.mode >= Mode.Approach && z.mode !== Mode.Climb) { if (z.mode === Mode.Pull) z.markAt = ctx.now; else if (z.mode < Mode.Down) watch(z) } if (z.veer !== 0 && z.veered !== tick) coast(z); pose(z, dt) }
  }
  function reset() { for (const z of [...list]) free(z); list.length = 0; for (const z of all) { z.body = -1; z.win = null } wins.clear(); ids = 0; alive = 0; tick = 0; hi = 0; ways[0] = ways[1] = 0; blowAt = 0; harkAt = ctx.now + LISTEN.first; feignAt = ctx.now + CORPSE.first; harker = corpse = null }
  return { all, list, step, reset, spawn, ray, near, damage: damage as Zombies['damage'], blast, killAll, pin, hurry, get alive() { return alive }, get tick() { return tick } }
}
export type Sim = ReturnType<typeof createSim>
