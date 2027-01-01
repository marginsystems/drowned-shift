// The picture and everything in it that answers something: a shot, a hit, a board that breaks, water on the lens.
// It listens to the bus and asks no other part for anything but world.ray, where the player is, and where the last of a tide fell.
import * as THREE from 'three'
import { STEP, type Ctx, type Events, type Fx, type Surface, type WeaponId } from '../contract.ts'
import { createDice } from '../core/random.ts'
import { createAir } from './air.ts'
import { MARK, TILE, markSheet, particleSheet } from './atlas.ts'
import { type Bit, createDebris } from './debris.ts'
import { createBlood } from './blood.ts'
import { createFocus, FOCUS } from './focus.ts'
import { createFilm, FILM, FILM_TIME, SEA } from './film.ts'
import { createFog } from './fog.ts'
import { createFrame, createLook, DROPS, HITS } from './frame.ts'
import { createLoan } from './loan.ts'
import { createMarks } from './marks.ts'
import { createMoments } from './moments.ts'
import { createPace, keen, ratio, whole } from './pace.ts'
import { createOpening } from './opening.ts'
import { createParticles, GRAIN, type Grain } from './particles.ts'
import { createSoil } from './soil.ts'
import { createSplash } from './splash.ts'
import { createBrine } from './brine.ts'
import { createTaste } from './taste.ts'

export interface CoreFx extends Fx {
  /** Where the scene is drawn. Shaders built with it set are the ones the game uses. */
  readonly target: THREE.WebGLRenderTarget
  /** Points of the canvas for one of a page of this size. Asked before every picture: it changes when a frame takes too long. */
  ratio(width: number, height: number, dense: number): number
  /** The quality that would be better for this computer, on auto. main.ts changes it, when nobody plays. */
  readonly wish: Ctx['quality'] | null
  /** The opening shot begins with the next picture. Says how many seconds it takes, or 0 when there is none. */
  open(): number
  /** Before the parts have their frame: whether the camera is away in this picture. pressed: since the last one. */
  film(dt: number, pressed: boolean): void
  /** The camera is taken to its place in the shot, for those who draw what it sees, or back into the eyes. */
  away(on: boolean): void
  /** Draws what is not in the scene and does not show yet, so that nothing of it is built in the middle of play. */
  prepare(): void
  /** The eye is used to the next picture at once. */
  blink(): void
  /** One point: how bright the eye takes the picture to be, in stops. For checks. */
  seen(): THREE.WebGLRenderTarget
  /** Releases offscreen render targets and post-processing passes on page teardown. */
  dispose(): void
}

const TAU = Math.PI * 2
/** Marks on floors and walls. All of a tide has room: with 220 the first blood was gone after a minute, pushed out by bullet holes. */
const MARKS = 700
const grain = (o: Partial<Grain>): Readonly<Grain> => ({ ...GRAIN, ...o })
// One table for everything that flies. Metres, seconds, linear colour.
const G = {
  flash: grain({ life: 0.05, size: 0.15, grow: 0.19, r: 9, g: 4.4, b: 1.4, glow: 1, fall: 0, tile: TILE.flash, soft: 0 }),
  flashB: grain({ life: 0.045, size: 0.165, grow: 0.2, r: 7, g: 3.3, b: 1, glow: 1, fall: 0, tile: TILE.flashB, soft: 0 }),
  glow: grain({ life: 0.07, size: 0.13, grow: 0.2, r: 0.9, g: 0.48, b: 0.18, glow: 1, fall: 0, tile: TILE.glow, soft: 0 }),
  tracer: grain({ life: 0.3, size: 0.009, grow: 0.012, r: 6, g: 4, b: 1.8, a: 0.9, glow: 1, fall: 0, drag: 0, tile: TILE.streak, stretch: 0.016, soft: 0 }),
  // One pellet of a shell: slower than a bullet, so that one sees them part.
  pellet: grain({ life: 0.09, size: 0.0065, grow: 0.004, r: 5, g: 3, b: 1.25, a: 0.85, glow: 1, fall: 0, drag: 0, tile: TILE.streak, stretch: 0.014, soft: 0 }),
  gunsmoke: grain({ life: 0.9, size: 0.03, grow: 0.26, r: 0.8, g: 0.82, b: 0.85, a: 0.16, fall: -0.5, drag: 5, tile: TILE.puff, spin: 0.8, soft: 0.15 }),
  // What a fast gun leaves in the air with every shot. It hangs for half a second, drifts off and is lit by the next one.
  cordite: grain({ life: 0.85, size: 0.05, grow: 0.36, r: 0.9, g: 0.88, b: 0.86, a: 0.26, fall: -0.3, drag: 5.5, tile: TILE.puffB, spin: 0.7, soft: 0.1 }),
  spark: grain({ life: 0.42, size: 0.006, grow: 0.002, r: 9, g: 4.6, b: 1.3, glow: 1, drag: 1.2, tile: TILE.streak, stretch: 0.022, soft: 0 }),
  dust: grain({ life: 1.1, size: 0.05, grow: 0.36, r: 0.95, g: 0.92, b: 0.86, a: 0.34, fall: 0.3, drag: 5, tile: TILE.puff, spin: 0.6, soft: 0.04 }),
  // What a wall gives back: a fast jet along the way out, a cloud that hangs, and crumbs that run down from the hole.
  jet: grain({ life: 0.75, size: 0.035, grow: 0.3, r: 4.6, g: 4.1, b: 3.45, a: 1, fall: 0.4, drag: 6.5, tile: TILE.puff, spin: 1.2, soft: 0.02 }),
  cloud: grain({ life: 1.7, size: 0.07, grow: 0.4, r: 3, g: 2.7, b: 2.35, a: 0.6, fall: 0.1, drag: 4, tile: TILE.puffB, spin: 0.35, soft: 0.08 }),
  crumb: grain({ life: 0.9, size: 0.025, grow: 0.11, r: 3.6, g: 3.2, b: 2.7, a: 0.85, fall: 3.2, drag: 2.5, tile: TILE.puff, spin: 0.8, soft: 0.12 }),
  flake: grain({ life: 0.9, size: 0.012, grow: 0.01, r: 0.85, g: 0.4, b: 0.2, drag: 1.4, tile: TILE.chip, spin: 16 }),
  chip: grain({ life: 0.85, size: 0.018, grow: 0.016, r: 2.6, g: 2.35, b: 2, drag: 0.6, tile: TILE.chip, spin: 14 }),
  splinter: grain({ life: 0.9, size: 0.04, grow: 0.038, r: 2.6, g: 1.95, b: 1.25, drag: 1, tile: TILE.splinter, spin: 11 }),
  shard: grain({ life: 0.8, size: 0.015, grow: 0.014, r: 2.56, g: 3.04, b: 3.36, a: 0.8, drag: 0.4, tile: TILE.shard, spin: 13 }),
  frost: grain({ life: 1.5, size: 0.06, grow: 0.45, r: 1.68, g: 1.92, b: 2.16, a: 0.3, fall: 0.4, drag: 4, tile: TILE.puff, spin: 0.4, soft: 0.05 }),
  drop: grain({ life: 0.7, size: 0.009, grow: 0.007, r: 2.88, g: 3.456, b: 3.84, a: 0.75, drag: 0.5, tile: TILE.drop, stretch: 0.02 }),
  splash: grain({ life: 0.5, size: 0.08, grow: 0.3, r: 2.288, g: 2.64, b: 2.816, a: 0.4, fall: 5, drag: 2, tile: TILE.ember, spin: 1 }),
  ring: grain({ life: 1.4, size: 0.06, grow: 0.75, r: 1.936, g: 2.288, b: 2.464, a: 0.3, fall: 0, drag: 20, tile: TILE.ring, flat: 1, soft: 0.05 }),
  haze: grain({ life: 0.4, size: 0.05, grow: 0.22, r: 0.34, g: 0.05, b: 0.04, a: 0.4, fall: 1.2, drag: 6, tile: TILE.mist, spin: 1, soft: 0.03 }),
  clot: grain({ life: 0.8, size: 0.03, grow: 0.02, r: 0.2, g: 0.022, b: 0.018, a: 1, drag: 0.6, tile: TILE.clot, spin: 8 }),
  brine: grain({ life: 0.75, size: 0.01, grow: 0.007, r: 1.116, g: 1.296, b: 1.188, a: 0.7, drag: 0.5, tile: TILE.drop, stretch: 0.024 }),
  strand: grain({ life: 0.9, size: 0.007, grow: 0.004, r: 1.7, g: 2.05, b: 2.3, a: 0.5, fall: 7, drag: 1.4, tile: TILE.drop, stretch: 0.034 }),
  bead: grain({ life: 1, size: 0.015, grow: 0.012, r: 1.5, g: 1.8, b: 2, a: 0.5, fall: 7, drag: 1, tile: TILE.drop }),
  breath: grain({ life: 2.1, size: 0.035, grow: 0.3, r: 2.88, g: 3.168, b: 3.456, a: 0.11, fall: -0.12, drag: 2.4, tile: TILE.wisp, spin: 0.35, soft: 0.2 }),
  fog: grain({ life: 9, size: 0.9, grow: 2, r: 2.04, g: 2.28, b: 2.4, a: 0.066, fall: 0, drag: 0.1, tile: TILE.puffB, spin: 0.05, soft: 0.35 }),
  spray: grain({ life: 1.3, size: 0.12, grow: 0.6, r: 2.496, g: 2.88, b: 3.072, a: 0.1, fall: 2.2, drag: 1.4, tile: TILE.ember, spin: 0.5, soft: 0.1 }),
  ember: grain({ life: 1.6, size: 0.008, grow: 0.003, r: 10, g: 2.2, b: 0.7, glow: 1, fall: 2.5, drag: 0.9, tile: TILE.glow, soft: 0 }),
  boom: grain({ life: 0.12, size: 1.6, grow: 2.6, r: 16, g: 8, b: 3.4, glow: 1, fall: 0, tile: TILE.flash, soft: 0.1 }),
  fire: grain({ life: 0.6, size: 0.35, grow: 1.1, r: 4.4, g: 1.7, b: 0.5, glow: 1, fall: -1.6, drag: 5, tile: TILE.ember, spin: 2.4, soft: 0.04 }),
  burn: grain({ life: 0.5, size: 0.17, grow: 0.3, r: 5, g: 1.9, b: 0.5, glow: 1, fall: -1.4, drag: 3, tile: TILE.ember, spin: 2, soft: 0 }),
  smoke: grain({ life: 3, size: 0.2, grow: 1.2, r: 0.34, g: 0.32, b: 0.31, a: 0.3, fall: -0.7, drag: 2.2, tile: TILE.puffB, spin: 0.4, soft: 0.08 }),
}
const CASE: Record<string, 'brass' | 'shell' | null> = { sidearm: 'brass', carbine: 'brass', smg: 'brass', lever: 'brass', lmg: 'brass', pump: 'shell', harpoon: null, flare: null }
/** How much larger the case of a rifle is than that of a pistol. */
const LONG: Record<string, number> = { carbine: 1.5, lever: 1.6, lmg: 1.6 }
/** How large the flame is next to that of the other guns, in normal play. The Netmender shoots 14 times a second, and next to the boiler its flame, not
 *  its light on the walls, brings it to the limit for flashes: 25 % at full size, 21 % at this one. */
const FLAME: Record<string, number> = { smg: 0.85, pump: 1.3 }
/** How large the hole of each weapon is next to the one of a rifle. The knife only scratches. */
const HOLE: Record<string, number> = { sidearm: 0.9, smg: 0.85, pump: 0.6, lever: 1.25, lmg: 1.1, harpoon: 1.5, knife: 0.9 }
/** What glows for a moment gets smaller once it is closer to the eye than this many metres, so it never takes more of the view than from there. Else
 *  a fast gun fired at metal right in front of one fills the view with light eight times a second. `hit`: where a bullet hits metal. `sparks`: from
 *  there on fewer of them fly off it. `arm`: the flash at the muzzle, which a wall pushes back towards the eye together with the gun. The gun fills
 *  more of the view then and jumps with every shot, so the flash gets smaller still, with the square. Held as usual, a muzzle is at `arm` or further.
 *  `wall`: how far the muzzle of a fast gun is from what it is fired at. */
export const CLOSE = { hit: 3, sparks: 1.2, arm: 0.52, dust: 3, wall: 1.2 }
const MIST = [0.6, 0.18, 0.05] // how strongly each kind of place mists the air: sea, cold, inside

/** The light of a shot on the room. It falls off slower than real light, or a body at arm's length is burnt to white while the wall
 *  behind it gets nothing. Fast fire that lights the room each time is a danger to people with photosensitive epilepsy. WCAG 2.3.1 lets a
 *  quarter of any 10 degrees of the view (341 x 256 points) go up and down by 0.1 in relative luminance three times a second, and is as strict
 *  with saturated red. So only the first shot after `rest` seconds without one lights the room, whatever the gun: `slow` for a gun that takes
 *  its time, `first` for one that shoots more than three times a second (`often`, in shots a minute), which has a smaller flash as well.
 *  A burst keeps one light on beside the gun (`burst`, which falls off by `near`) and does not let it go dark until `out` seconds after the last
 *  shot. From dark it goes on twice a second at most, however one pulls the trigger, and a shot that may not switch it on gives next to nothing
 *  (`quick`, which hardly falls off at all, `flat`). While it is on it does flutter: it sinks to `keep` of itself and is back in full with the next
 *  shot, 14 times a second for the fastest gun. That is not capped. WCAG counts a change from 0.1 on, and 13 % of the light is less than that
 *  wherever the wall is darker than 0.77, so only what is nearly white can count as a flash with each shot. tools/flashes.ts counts those points
 *  like all others, and a smaller `keep` makes more of them. Whoever changes this, or makes a room darker, measures again: `node tools/flashes.ts --light`. */
export const SHOT = { decay: 1.2, flat: 0.3, often: 180, rest: 0.5, slow: 16, first: 7, quick: 0.18, small: 0.54, burst: 1.7, near: 1.7, keep: 0.87, out: 0.06 }
const MUZZLE = { slow: new THREE.Color(0xffb468), quick: new THREE.Color(0xffe2c0) }
/** The lamp of a shot from outside: cold, as from the sea. */
const MOON = new THREE.Color(0xa9c6e6)
/** Seconds that the picture stands still for the kill that makes a moment: a head shot, or one that is torn apart nearer than `near` metres. */
export const BIG = { head: 0.1, torn: 0.09, near: 2.5 }
/** The end of a run is slow while one falls and no longer, or one waits for the end screen. After `falls` seconds of the game the eye is nearly on the
 *  floor (it takes 0.75, see src/player), and time comes back by `back` a second. */
export const DIE = { to: 0.3, falls: 0.6, back: 1.4 }
/** Water leaves the middle of the eye free, where one aims: so many heights of the picture to each side, and on an upright screen half of each side. */
export const CLEAR = 0.26
/** Where it gets on the eye, from the middle to the side, for a die from -1 to 1. It runs straight down, so it never gets to the middle later either. */
export const wetAt = (die: number, aspect: number) => { const free = Math.min(CLEAR, aspect / 4); return (die < 0 ? -1 : 1) * (free + (Math.min(0.8, aspect / 2) - free) * Math.abs(die)) }
/** How much of the dust of the last shot goes while the camera is with the one who falls. */
export const VEIL = 0.92
const small = (g: Readonly<Grain>): Grain => ({ ...g, size: g.size * SHOT.small, grow: g.grow * SHOT.small })
const SMALL = { flash: small(G.flash), flashB: small(G.flashB), glow: small(G.glow) }
/** With the setting fewerFlashes a shot and an explosion do not light the room. What is left is a spark at the muzzle, so that one sees
 *  that the gun went off, and the fire of an explosion, which swells and does not flash. */
const dim = (g: Readonly<Grain>, k: number): Grain => ({ ...g, r: g.r * k, g: g.g * k, b: g.b * k })
/** It has sizes of its own, those that were measured: a larger flame in normal play does not make it larger. */
const CALM = { flash: { ...dim(G.flash, 0.12), size: 0.05, grow: 0.059 }, flashB: { ...dim(G.flashB, 0.18), size: 0.058, grow: 0.067 }, glow: { ...dim(G.glow, 0.4), size: G.glow.size * 0.42, grow: G.glow.grow * 0.42 }, fire: dim(G.fire, 0.3) }

/** points: how many of the picture the graphics card should manage. */
export function createFx(ctx: Ctx, points?: number): CoreFx {
  const dice = createDice(99), rnd = (a: number, b: number) => a + (b - a) * dice.random(), spread = (v: number) => (dice.random() - 0.5) * 2 * v
  const frame = createFrame(ctx.renderer, () => dice.random()), look = createLook()
  const now = () => ctx.now
  const particles = createParticles(particleSheet(), 1400, now), marks = createMarks(markSheet(), MARKS, now)
  const blood = createBlood(ctx, particles, marks, dice.random), splash = createSplash(ctx, particles, marks, dice.random), soil = createSoil()
  const brine = createBrine(ctx, particles, dice.random)
  const caseLight = { value: new THREE.Color() }, debris = createDebris({ brass: 48, shell: 16, plank: 36, gib: 40, bone: 14, stone: 40 }, caseLight), air = createAir(420), fog = createFog()
  // Two lamps for everything that flares up. They are always there, dark most of the time: a lamp that comes and goes would
  // make every shader in the scene be built again.
  const lamps = [new THREE.PointLight(MUZZLE.slow, 0, 16, SHOT.decay), new THREE.PointLight(0xff5a30, 0, 14, 2)]
  const shine = [0, 1].map(() => ({ peak: 0, fade: 1, from: -9, stay: 0, long: 0 })), warm = new THREE.Color()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const pace = createPace(ctx.quality === 'low', points), moments = createMoments(), loan = createLoan(ctx.camera), film = createFilm(ctx, loan), focus = createFocus(ctx), taste = createTaste(ctx), opening = createOpening(ctx, loan), killed = { big: 0, at: -9 }
  let real = 0, stop = 0, lastStop = -9, fired = -9, rose = -9, burning = false, slow = 0, hold = 0, pull = 1, hung = 0, dusted = -9, began = -8, over = false, fell = 0, playing = false, menu = false, auto = true, sharpen = 0, paused = false, zone = '', sea = 0, cold = 0, wet = 0, puffs = 0, breathe = 0, mist = 0, low = 0, tide = 0, flames = 0, lamped = false
  const flame = new THREE.Vector3(), hits = Array.from({ length: HITS }, () => ({ x: 0, y: 1, left: 0 }))
  const drips = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, r: 0, run: 0, hold: 0 }))
  // What each place gives to its air as a whole, for the fog and the specks, and `lit`: to smoke, dust and blood close by. `lit` goes
  // by what the eye measures there. A white sheet in it is about six times as bright as the place on the whole.
  const light = { inside: new THREE.Color(0.2, 0.22, 0.22), cold: new THREE.Color(0.16, 0.24, 0.34), warm: new THREE.Color(0.34, 0.2, 0.1), sea: new THREE.Color(0.13, 0.18, 0.23) }
  const lit = { inside: new THREE.Color(0.099, 0.087, 0.066), cold: new THREE.Color(0.051, 0.068, 0.084), warm: new THREE.Color(0.054, 0.032, 0.017), sea: new THREE.Color(0.06, 0.075, 0.087) }
  const haze = light.inside.clone(), near = lit.inside.clone()
  let kind: keyof typeof light = 'inside'

  const barrel = new THREE.Vector3(), PELLET = 130, tracer: Grain = { ...G.tracer }, pellet: Grain = { ...G.pellet }, cordite: Grain = { ...G.cordite }, burstCloud: Grain = { ...G.cloud }, sized: Grain = { ...G.glow }
  const many = (n: number) => whole(n, ctx.quality === 'low')
  /** n of a kind out of a point or from `around` it, along `d` and up to `wide` away from that way. */
  function burst(n: number, g: Readonly<Grain>, at: THREE.Vector3, d: THREE.Vector3, fast: number, wide: number, lift = 0, around = 0) {
    // The floor the player stands on stops what falls near them. Below it, on a lower floor, nothing does.
    const y = ctx.player.position.y, floor = at.y > y - 0.05 ? y + 0.01 : -1e3
    for (let i = many(n); i--;) { const v = fast * rnd(0.35, 1); particles.add(at.x + spread(around), at.y + spread(around), at.z + spread(around), d.x * v + spread(wide), d.y * v + spread(wide) + lift, d.z * v + spread(wide), g, rnd(0, TAU), floor) }
  }
  /** @param stay what stays on after it, for `long` seconds, until the next shot of a burst takes over. */
  function flare(i: number, at: THREE.Vector3, peak: number, fade: number, stay = 0, long = 0) { const s = shine[i]!; lamps[i]!.position.copy(at); s.peak = peak; s.fade = fade; s.from = ctx.now; s.stay = stay; s.long = long }
  /** How bright the lamp of the muzzle is so long after a shot. */
  function muzzleAt(age: number) {
    const s = shine[0]!, first = age < s.fade * 3 ? s.peak * Math.exp(-age / s.fade) : 0
    return Math.max(first, !s.stay ? 0 : age < s.long ? s.stay * (1 - (1 - SHOT.keep) * age / s.long) : age < s.long + SHOT.out * 4 ? s.stay * SHOT.keep * Math.exp((s.long - age) / SHOT.out) : 0)
  }
  /** What flies off the one that matters, and hangs in the air as long as time is slow. */
  function beads(e: Events['moment']) {
    const way = e.dir ?? up
    a.copy(e.at); a.y -= 0.25
    burst(26, G.strand, a, way, 2.6, 1.5, 0.9, 0.22); burst(10, G.bead, a, way, 2, 1.3, 1.1, 0.25)
  }
  const freeze = (s: number) => { if (ctx.now - lastStop > 0.14) { lastStop = ctx.now; fx.hitStop(s) } }
  const drip = (n: number) => { for (const d of drips) { if (n <= 0) return; if (d.r <= 0) { n--; d.x = wetAt(spread(1), ctx.camera.aspect); d.y = rnd(-0.1, 0.5); d.r = 0.012 + 0.04 * dice.random() ** 2; d.run = 0; d.hold = rnd(0.1, 1.2) } } }

  /** How far `a` is from the eye, as a part of `from` metres, and 1 from there on. */
  const apart = (from: number) => Math.min(1, a.distanceTo(ctx.player.eye(b)) / from)
  /** The same grain, `k` times as large. Good until the next call. */
  const scaled = (g: Readonly<Grain>, k: number) => { Object.assign(sized, g); sized.size *= k; sized.grow *= k; return sized }

  /** A hole in stone or wood: dust in the colour of what was hit, and pieces with weight that fall, bounce and stay for a while. k: how much of all of it. */
  function crumble(n: THREE.Vector3, k: number, r: number, g: number, bl: number, bit: Bit, size: number) {
    // Close to the eye it would cover the picture, pale and with every shot. From there on it is smaller and slower the nearer it is, so that it looks as large as it does at that distance.
    const near = apart(CLOSE.dust), dust = (from: Readonly<Grain>, much: number, fast: number, wide: number, lift = 0) => { const s = scaled(from, near); s.r *= r; s.g *= g; s.b *= bl; burst(much * k, s, a, n, fast * near, wide * near, lift * near) }
    dust(G.jet, 5, 3.6, 0.55); dust(G.crumb, 2, 0.35, 0.12)
    // What a fast gun already has hanging in the air counts, or half a second of it is a solid ball. The jet of each shot stays as it is.
    hung = hung * Math.exp((dusted - ctx.now) * 1.6) + k; dusted = ctx.now; burstCloud.a = G.cloud.a / Math.max(1, hung); dust(burstCloud, 3, 1.2, 0.5)
    for (let i = many(2 * k); i--;) { const v = rnd(0.8, 2.4); debris.add(bit, a.x, a.y, a.z, n.x * v + spread(0.7), n.y * v + rnd(0.1, 1.5), n.z * v + spread(0.7), spread(22), size * rnd(0.6, 1.4), rnd(12, 20), dice.random) }
  }
  /** Pale bits of brick and concrete. Close to the eye they would fly through the whole picture, with every shot, 14 times a second from the Netmender.
   *  So they are held back there like the dust: smaller, slower and fewer. */
  function chips(n: THREE.Vector3, k: number, big: number) { const near = apart(CLOSE.dust); burst(9 * k * near, scaled(G.chip, near), a, n, 3.4 * big * near, 1.4 * near, 0.9 * near) }
  /** The way a bullet leaves a wall: half back to where it came from, half away from it. */
  function impact(at: THREE.Vector3, n: THREE.Vector3, surface: Surface, weapon: WeaponId) {
    if (weapon === 'flare') return // goes up a moment later, and that covers it
    const big = HOLE[weapon] ?? 1, k = weapon === 'pump' ? 0.4 : 1 // all pellets of a shot together make one cloud
    a.copy(at).addScaledVector(n, 0.02)
    if (weapon === 'saw') { grind(at, n, surface); return }
    if (weapon === 'knife' || weapon === 'machete' || weapon === 'cleaver') { if (surface === 'metal' || surface === 'brick' || surface === 'concrete') burst(5, G.spark, a, n, 2.6, 1.6, 0.4); else if (surface === 'wood') burst(2, G.splinter, a, n, 1.4, 0.7, 0.4); if (surface !== 'water' && surface !== 'flesh') marks.add(at, n, 0.05, rnd(-0.6, 0.6), MARK.torn, 1, 1, 1, 0, 0); return }
    const mark = (tile: number, size: number, r = 1, g = 1, bl = 1) => marks.add(at, n, size * big * rnd(0.85, 1.15), rnd(0, TAU), tile, r, g, bl, 0, 0)
    switch (surface) {
      case 'metal': burst(9 * apart(CLOSE.sparks), G.spark, a, n, 5.5 * big, 2.2, 0.6); if (!ctx.settings.fewerFlashes) burst(1, scaled(G.glow, apart(CLOSE.hit)), a, n, 0, 0); burst(1, G.gunsmoke, a, n, 0.5, 0.1); burst(4 * k, G.flake, a, n, 2.2, 0.9, 0.5); mark(MARK.dent, 0.075); break
      case 'wood': burst(9 * k, G.splinter, a, n, 3.4 * big, 1.4, 0.9); crumble(n, k * 0.7, 0.8, 0.66, 0.46, 'plank', 0.42); mark(MARK.torn, 0.12); break
      case 'water': burst(9, G.drop, a, up, 3.4 * big, 0.7, 1); burst(2, G.splash, a, up, 1.8, 0.2); burst(1, G.ring, a, up, 0, 0); break
      case 'ice': burst(6, G.shard, a, n, 2.6 * big, 1.2, 0.7); burst(3, G.frost, a, n, 1, 0.3); mark(MARK.frost, 0.13); break
      case 'glass': burst(8, G.shard, a, n, 2.4 * big, 1.1, 0.5); mark(MARK.crack, 0.12); break
      case 'flesh': if (ctx.settings.gore) { burst(2, G.haze, a, n, 0.8, 0.2); burst(4, G.clot, a, n, 1.8, 0.8, 0.5) } burst(ctx.settings.gore ? 3 : 7, G.brine, a, n, 1.8, 0.8, 0.5); break
      case 'brick': chips(n, k, big); crumble(n, k, 1, 0.94, 0.86, 'stone', 0.012); burst(2 * apart(CLOSE.sparks), G.spark, a, n, 4, 2); mark(MARK.brick, 0.15, 1.05, 0.98, 0.9); break
      case 'concrete': default: chips(n, k, big); crumble(n, k, 0.95, 0.98, 1, 'stone', 0.012); burst(2 * apart(CLOSE.sparks), G.spark, a, n, 4.5, 2); mark(dice.random() < 0.5 ? MARK.hole : MARK.holeB, 0.13)
    }
  }
  /** The chain on a wall: what it tears out comes back along its lower side, at the one who holds it, and it leaves a groove. */
  function grind(at: THREE.Vector3, n: THREE.Vector3, surface: Surface) {
    const calm = ctx.settings.fewerFlashes, hard = surface === 'metal' || surface === 'brick' || surface === 'concrete'
    c.copy(n).multiplyScalar(0.7); c.y -= 0.55
    if (surface === 'water') { burst(7, G.drop, a, up, 3, 0.8, 1); return } if (surface === 'flesh') return
    if (hard) burst((surface === 'metal' ? 13 : 5) * (calm ? 0.3 : 1), scaled(G.spark, calm ? 0.6 : 1), a, c, 5.2, 1.3, 0.5)
    if (surface === 'wood') { burst(7, G.splinter, a, c, 3.2, 1, 0.6); burst(2, G.dust, a, c, 1.2, 0.4) } else if (surface !== 'metal') burst(3, scaled(G.dust, 0.6), a, c, 1.3, 0.4)
    marks.add(at, n, 0.055, rnd(-0.35, 0.35), surface === 'metal' ? MARK.dent : MARK.torn, 1, 1, 1, 0, 0)
  }
  /** An empty case, out of the port and to the right. */
  function eject(weapon: WeaponId, at: THREE.Vector3) {
    const kind = CASE[weapon]
    if (!kind) return
    ctx.player.look(dir); b.crossVectors(dir, up).normalize(); c.crossVectors(b, dir)
    const v = ctx.player.velocity, out = rnd(1.4, 2.4), high = rnd(1.1, 2)
    debris.add(kind, at.x, at.y, at.z, b.x * out + c.x * high + v.x + spread(0.3), b.y * out + c.y * high + spread(0.2), b.z * out + c.z * high + v.z + spread(0.3), rnd(12, 34) * (dice.random() < 0.5 ? -1 : 1), LONG[weapon] ?? 1, 24, dice.random)
  }
  /** Something goes up: light first, then fire, then what it throws, and smoke that stays. */
  function boom(at: THREE.Vector3, radius: number) {
    const k = radius / 3, calm = ctx.settings.fewerFlashes
    if (!calm) particles.add(at.x, at.y, at.z, 0, 0, 0, G.boom, rnd(0, TAU))
    burst(14 * k, calm ? CALM.fire : G.fire, at, up, 2.4, 2.8 * k, 0, 0.3); burst(26 * k, G.spark, at, up, 5, 7, 1.5); burst(16 * k, G.ember, at, up, 3.5, 3.4, 1.5); burst(10 * k, G.smoke, at, up, 1.8, 1.8, 0, 0.5)
    if (!calm) flare(1, a.copy(at).setY(at.y + 0.25), 320 * k, 1.1)
    // What it touches: straight down, and four ways round. A ring of dust runs along the floor.
    for (let i = 0; i < 5; i++) {
      c.set(i ? Math.cos(i * 1.57 + 0.4) : 0, i ? -0.25 : -1, i ? Math.sin(i * 1.57 + 0.4) : 0).normalize()
      const hit = ctx.world.ray(at, c, radius * 0.6)
      if (!hit || hit.surface === 'water') { if (hit) burst(14, G.drop, hit.point, up, 5, 1.6, 1.5); continue }
      marks.add(hit.point, hit.normal, 1.5 * k * (1 - 0.6 * (hit.distance / (radius * 0.6))), rnd(0, TAU), MARK.burn, 1, 1, 1, 0, 0)
      if (!i) { flames = 2.4; flame.copy(hit.point).y += 0.06 } // what is left of it burns on the floor
      if (!i) for (let n = many(18), m = n; n--;) { const t = (n / m) * TAU, v = rnd(5, 7.5) * k; particles.add(hit.point.x, hit.point.y + 0.08, hit.point.z, Math.cos(t) * v, 0.35, Math.sin(t) * v, G.dust, rnd(0, TAU), hit.point.y + 0.01) }
    }
    const far = at.distanceTo(ctx.player.position)
    if (far < radius * 1.6) { look.jolt = Math.max(look.jolt, 0.6 * (1 - far / (radius * 1.6))); wet = Math.min(1, wet + 0.4) }
  }

  /** Back into the eyes, and at full speed again. */
  const cut = () => { loan.back(); if (opening.shot) frame.blink(); opening.stop(); if (film.stop()) moments.stop(); fx.shot = null }
  const on = ctx.bus.on
  function listen() {
    brine.listen()
    on('weapon:fire', e => {
      const quiet = e.weapon === 'harpoon', heavy = e.weapon === 'pump' || e.weapon === 'lmg' || e.weapon === 'lever'
      const often = (ctx.weapons.stats[e.weapon]?.rpm ?? 0) > SHOT.often, calm = ctx.settings.fewerFlashes
      const hit = quiet ? null : ctx.world.ray(e.origin, e.dir, 80), far = hit ? hit.distance : 80
      // Right in front of a dark wall the light of a fast gun lights all one sees, and the flame flickers on top of it. So both are weaker there, down to half the flame and a quarter of the light.
      // It counts from the muzzle, which can be in the wall: a ray of its own from there would miss it.
      a.copy(e.muzzle); const free = far - b.subVectors(a, e.origin).dot(e.dir), tight = often && !calm ? Math.min(1, Math.max(0.5, free / CLOSE.wall)) : 1
      if (!quiet) {
        const k = heavy ? 1.35 : 1, g = calm ? CALM : often ? SMALL : G
        const small = apart(CLOSE.arm) ** 2 * (calm ? 1 : (FLAME[e.weapon] ?? 1) * tight); particles.add(a.x, a.y, a.z, 0, 0, 0, scaled(dice.random() < 0.5 ? g.flash : g.flashB, small * (!calm && often && heavy ? 1.7 : 1)), rnd(0, TAU))
        const shell = e.weapon === 'pump'; if (shell) barrel.copy(a)
        burst(1, scaled(g.glow, small), a, e.dir, 0, 0); burst(shell ? 11 : heavy ? 5 : 2, G.spark, a, e.dir, 9, shell ? 2.6 : 1.6)
        // With the eye behind the sights it may not cover what is aimed at.
        burst(shell ? 9 : heavy ? 4 : 2, G.gunsmoke, a, e.dir, (shell ? 3.4 : 2.4) * k, shell ? 0.5 : 0.25); if (often) { cordite.a = G.cordite.a * (1 - 0.6 * ctx.weapons.aiming); burst(2, cordite, a, e.dir, 1.8, 0.3, 0.1) }
        if (!calm) {
          const l = lamps[0]!, since = ctx.now - fired, first = since >= SHOT.rest, long = often ? 81 / ctx.weapons.stats[e.weapon]!.rpm : 0, on = burning && since < long, may = ctx.now - rose >= SHOT.rest
          if (first || !on && may) rose = ctx.now
          burning = often && (first || on || may)
          l.decay = first ? SHOT.decay : burning ? SHOT.near : SHOT.flat; l.color.copy(first || burning ? MUZZLE.slow : MUZZLE.quick)
          // In a burst it stands behind the muzzle and above it, or a wall ahead gets a burnt patch and the gun its light from in front only.
          flare(0, c.copy(a).addScaledVector(e.dir, first ? 0.12 : -0.12).addScaledVector(up, first ? 0 : 0.1), first ? often ? SHOT.first * tight ** 2 : SHOT.slow : burning ? 0 : SHOT.quick, 0.045, burning ? SHOT.burst * tight ** 2 : 0, long)
        }
        fired = ctx.now
      } else burst(4, G.gunsmoke, a, e.dir, 2.5, 0.3)
      // A tracer from the gun to where the middle of the shot goes. Up close it would only be a blink.
      if (!quiet && e.weapon !== 'pump' && far > 5) {
        b.copy(e.origin).addScaledVector(e.dir, far).sub(a)
        const long = b.length(), fast = 190
        b.multiplyScalar(fast / long)
        tracer.life = Math.min(G.tracer.life, long / fast)
        particles.add(a.x, a.y, a.z, b.x, b.y, b.z, tracer, 0)
      }
      if (e.eject) eject(e.weapon, e.eject)
    })
    on('weapon:cycle', e => { if (e.eject) eject(e.weapon, e.eject) })
    on('blast', e => boom(e.at, e.radius))
    on('weapon:impact', e => {
      impact(e.point, e.normal, e.surface, e.weapon)
      // A shell has no tracer down the middle: each pellet draws its own line, and one sees how far they part.
      if (e.weapon !== 'pump' || (b.subVectors(e.point, barrel), b.lengthSq()) < 1) return
      const long = b.length(); b.multiplyScalar(PELLET / long); pellet.life = Math.min(G.pellet.life, long / PELLET); particles.add(barrel.x, barrel.y, barrel.z, b.x, b.y, b.z, pellet, 0)
    })
    on('zombie:hit', e => { blood.hit(e); splash.hit(e.id) })
    // Let the bell strike before the spray breaks. Stops on the same tick
    // use the longer duration, even on the final kill of a tide.
    on('foreman:down', () => { if (ctx.settings.cinematic && !ctx.settings.fewerFlashes) fx.hitStop(0.085) })
    on('zombie:die', e => {
      if (killed.at !== ctx.now) { killed.at = ctx.now; killed.big = 0 }
      killed.big = Math.max(killed.big, e.by === 'gun' && e.part === 'head' ? BIG.head : e.by === 'blast' || (e.by === 'gun' && e.gibbed && e.point.distanceTo(ctx.player.eye(a)) < BIG.near) ? BIG.torn : 0)
      if (e.by === 'gun') freeze(e.part === 'head' ? 0.05 : 0.034); else if (e.by === 'melee') freeze(0.06); else if (e.by === 'blast') freeze(0.045)
      const gore = ctx.settings.gore
      if (gore && e.gibbed) {
        for (let i = many(e.part === 'head' ? 6 : 11); i--;) debris.add(dice.random() < 0.24 ? 'bone' : 'gib', e.point.x + spread(0.08), e.point.y + spread(0.08), e.point.z + spread(0.08), e.dir.x * rnd(1, 4) + spread(2.2), rnd(0.8, 4), e.dir.z * rnd(1, 4) + spread(2.2), spread(14), rnd(0.022, 0.06), rnd(9, 15), dice.random)
      }
      blood.die(e)
      if (e.point.distanceTo(ctx.player.position) < 2.6) { wet = Math.min(1, wet + 0.35); if (ctx.settings.gore) { frame.spatter.specks(many(7)); soil.blood(e.gibbed || e.by === 'melee' ? 0.34 : 0.16) } else soil.splash(0.12) }
    })
    on('zombie:land', e => { splash.land(e); film.land(e) })
    on('zombie:growl', e => { if (cold > 0.5 && ctx.zombies.alive) { a.copy(e.at); if (a.y < 0.8) a.y += 1.55; burst(2, G.breath, a, up, 0.25, 0.25) } })
    on('board:break', e => {
      dir.copy(e.dir).setY(0).normalize()
      burst(9, G.splinter, e.at, dir, 3.4, 1.4, 0.9); burst(4, G.dust, e.at, dir, 1.4, 0.5)
      for (let i = many(4); i--;) debris.add('plank', e.at.x + spread(0.35), e.at.y + spread(0.05), e.at.z + spread(0.35), dir.x * rnd(1, 3.2) + spread(0.8), rnd(0.4, 2.4), dir.z * rnd(1, 3.2) + spread(0.8), spread(12), rnd(0.8, 2.1), rnd(14, 22), dice.random)
    })
    on('board:fix', e => { burst(2, G.dust, e.at, up, 0.5, 0.4); burst(2, G.splinter, e.at, up, 0.8, 0.7) })
    on('door:open', e => { for (let i = 0; i < 3; i++) { a.copy(e.at); a.x += spread(0.8); a.y += rnd(0.1, 2.2); a.z += spread(0.8); burst(3, G.dust, a, up, 0.5, 0.6) } })
    on('crate', e => { if (e.stage === 'lift' || e.stage === 'sunk') burst(10, G.spray, e.at, up, 2, 0.8, 0.6); else if (e.stage === 'roll') { burst(6, G.splinter, e.at, up, 2, 1.2, 1); burst(5, G.brine, e.at, up, 1.6, 1) } })
    on('player:hurt', e => {
      cut()
      c.copy(e.from).sub(ctx.player.position).setY(0)
      const yaw = ctx.player.yaw, x = c.x * Math.cos(yaw) - c.z * Math.sin(yaw), y = -(c.x * Math.sin(yaw) + c.z * Math.cos(yaw)), n = Math.hypot(x, y) || 1
      const h = hits.reduce((m, v) => v.left < m.left ? v : m)
      h.x = x / n; h.y = y / n; h.left = Math.min(1.25, 0.55 + e.damage / 60)
      look.jolt = Math.min(1, 0.35 + e.damage / 60); wet = Math.min(1, wet + 0.2); frame.spatter.blow(h.x, h.y, Math.min(1, e.damage / 60))
    })
    on('player:down', e => { if (e.revives) { look.wash.set(0.5, 0.75, 0.8, 0.75); hold = 0.5; slow = 0.35 } })
    on('pickup:take', e => { if (e.pickup === 'deadcalm') look.wash.set(0.65, 0.95, 1.1, 0.8) })
    on('perk', e => { if (e.owned) taste.ask(e.perk) })
    on('player:down', () => taste.stop())
    on('tide:start', e => { tide = e.tide })
    // The kill and the moment it makes come in either order, so the frozen frame waits for frame().
    // The end of a tide has its own, which rules sends in the same step: `last`.
    on('moment', e => { if (ctx.settings.cinematic && moments.start(e.kind)) { began = ctx.now; film.ask(e); focus.ask(e); beads(e) } })
    on('run:over', () => { if (!over) fell = ctx.now; over = true })
    on('screen', e => { cut(); playing = e.screen === 'play'; menu = e.screen === 'menu'; paused = e.screen === 'pause'; if (e.screen === 'menu') over = false })
    // Every target of the frame is drawn anew for each picture, but for one: what the eye is used to is carried over from picture
    // to picture. It is gone with the card's memory, and it is ours to make again.
    on('graphics:restored', () => { frame.blink(); frame.spatter.lost() })
  }

  /** Follows the light of the place: at once for what is close by, and slowly for the air of a whole room. */
  function adjust(dt: number) {
    haze.lerp(light[kind], 1 - Math.exp(-dt * 0.8)); near.lerp(lit[kind], 1 - Math.exp(-dt * 5))
    // In thick fog what is close by is lit by the fog.
    particles.light.value.copy(near).lerp(haze, fog.level * 0.5); caseLight.value.copy(particles.light.value)
    // The light of a shot is on the cases beside the gun as well. Smoke and dust get it from `flares`, by how far away they are.
    const l = lamps[0]!; if (l.intensity > 0 && !film.glow) caseLight.value.add(warm.copy(l.color).multiplyScalar(Math.min(l.intensity, SHOT.burst) * 0.03))
  }
  function place() {
    const id = ctx.world.zoneAt(ctx.player.position)
    if (id !== null && id !== zone) zone = id
    sea = SEA.test(zone) ? 1 : 0; cold = /cold|freez/i.test(zone) ? 1 : 0
    kind = sea ? 'sea' : cold ? 'cold' : /boil|furnace/i.test(zone) ? 'warm' : 'inside'
  }

  const fx: CoreFx = {
    target: frame.target, seen: frame.seen, prepare: frame.spatter.prepare, blink: frame.blink, timeScale: 1, shot: null,
    hitStop(s) { stop = Math.max(stop, s) },
    soil: soil.dress,
    takeStop() { const s = stop; stop = 0; return s },
    film(dt, pressed) {
      if (playing && film.frame(dt, pressed)) { moments.stretch(FILM_TIME.hold, FILM.wait + film.shot!.seconds - FILM_TIME.early - FILM_TIME.hold); particles.veil.value.set(0, ctx.now) }
      if (fx.shot && !film.shot) moments.stop()
      opening.frame(dt, pressed); if (opening.cut()) frame.blink()
      fx.shot = opening.shot ?? film.shot
    },
    away(on) { if (on) { film.put(); opening.put() } else loan.back() },
    open() { const seconds = opening.begin(); fx.shot = opening.shot; return seconds },
    async init() {
      ctx.scene.add(particles.mesh, marks.mesh, debris.group, air.points, ...lamps)
      ctx.world.light(debris.group)
      listen()
    },
    reset() {
      particles.clear(); marks.clear(); debris.clear()
      loan.back(); film.stop(); opening.stop(); fx.shot = null; moments.reset(); taste.stop(); blood.reset(); splash.reset(); killed.at = -9; began = -8
      brine.reset()
      stop = slow = hold = hung = wet = low = tide = flames = 0; lastStop = fired = rose = dusted = -9; burning = over = false; breathe = puffs = mist = 0
      for (const s of shine) { s.peak = 0; s.from = -9 }
      for (const h of hits) h.left = 0
      for (const d of drips) d.r = 0
      frame.spatter.reset(); soil.reset()
      fog.reset(); frame.blink(); look.jolt = 0; look.wash.w = 0; look.low = look.grey = look.fade = 0; pull = fx.timeScale = 1
      dice.seed(99)
    },
    step(dt) {
      debris.step(dt, ctx.world); fog.step(dt, ctx.rules); adjust(dt)
      brine.step(dt)
      if ((puffs += dt) > 0.25) {
        puffs = 0; place()
        // Low mist around the player, never on the other side of a wall.
        mist += (sea ? MIST[0]! : cold ? MIST[1]! : MIST[2]! * Math.min(tide, 6)) + fog.level * 0.5
        if (mist > 1) {
          mist = 0; ctx.player.eye(a); dir.set(spread(1), 0, spread(1)).normalize()
          const far = rnd(1.5, 7), hit = ctx.world.ray(a, dir, far + 1.2), d = hit ? hit.distance - 1.2 : far
          if (d > 0.8) { b.copy(a).addScaledVector(dir, d); b.y = ctx.player.position.y + 0.3; particles.add(b.x, b.y, b.z, spread(0.12), 0.01, spread(0.12), G.fog, rnd(0, TAU), ctx.player.position.y) }
        }
        if (sea && dice.random() < 0.1) wet = Math.min(1, wet + 0.25)
      }
      if (cold && ctx.player.alive && (breathe -= dt) < 0) { // harder after running
        const run = Math.hypot(ctx.player.velocity.x, ctx.player.velocity.z)
        breathe = run > 4.6 ? 1.1 : run > 1 ? 2.2 : 3.2
        ctx.player.eye(a); ctx.player.look(dir); a.addScaledVector(dir, 0.3); a.y -= 0.1
        burst(4, G.breath, a, dir, 0.9, 0.14)
      }
      if (flames > 0) { flames -= dt; if (dice.random() < 0.75) burst(1, G.burn, flame, up, 1.3, 0.25, 0.2, 0.2); if (dice.random() < 0.16) burst(1, G.smoke, flame, up, 1.3, 0.7, 0, 0.3); if (dice.random() < 0.5) burst(1, G.ember, flame, up, 2, 1.4, 1) }
    },
    frame(dt, alpha) {
      real += dt
      // The parts start side by side, so the lamps of the world are not there yet in init(). The first picture is drawn before the shaders are built.
      if (!lamped && ctx.world.glows) { lamped = true; particles.lamps(ctx.world.glows) }
      const t = ctx.now < 0 ? ctx.now : Math.max(0, ctx.now - STEP + alpha * STEP) // below zero the opening plays
      // Between two steps a new particle is not born yet. It must be there on the frame of the click.
      // In slow motion there are few steps, so there it also gets the time that has gone by since the last one.
      const shown = playing ? ctx.now + alpha * STEP * Math.min(1, (1 - fx.timeScale) * 2) : t
      particles.time.value = marks.time.value = shown
      // The dust of the last shot gives way as the picture turns to the one who falls. What is gone stays gone when the shot is over.
      if (film.focus > 0) particles.veil.value.x = VEIL * film.focus / FILM.focus
      debris.frame(alpha)
      for (let i = 0; i < lamps.length; i++) { const s = shine[i]!, age = (playing ? shown : ctx.now) - s.from; lamps[i]!.intensity = age < 0 ? 0 : i ? s.peak * Math.max(0, 1 - age / s.fade) ** 2 : muzzleAt(age) }
      // In a shot nobody fires, and the lamp of the muzzle lights the one who falls.
      if (film.glow > 0) { const l = lamps[0]!; l.position.copy(film.lamp); l.color.copy(MOON); l.decay = 2; l.intensity = film.glow }
      // What burns on the floor keeps the lamp of the explosion on.
      if (flames > 0) { const l = lamps[1]!, k = Math.min(1, flames) * (13 + 2 * Math.sin(real * 11) * Math.sin(real * 6.7)); if (l.intensity < k) { l.intensity = k; l.position.copy(flame).y += 0.45 } }
      lamps.forEach((l, i) => { const p = l.position; particles.flares.value[i]!.set(p.x, p.y, p.z, l.intensity); particles.flareColors.value[i]!.copy(l.color) })

      // Slow motion belongs to real time, or it would slow itself down.
      if (playing) moments.frame(dt)
      if (!ctx.settings.cinematic) { moments.stop(); hold = 0; pull = fx.timeScale = 1 } else {
        if (hold > 0) { hold -= dt; pull = slow } else pull = over && ctx.now - fell < DIE.falls ? Math.max(DIE.to, pull - dt * 2) : Math.min(1, pull + dt * (over ? DIE.back : 2.2))
        fx.timeScale = Math.min(pull, moments.scale)
        if (began === killed.at && killed.big > 0) fx.hitStop(killed.big)
      }
      began = -8

      const p = ctx.player, part = p.health / Math.max(1, p.maxHealth), want = playing || over ? 1 - THREE.MathUtils.smoothstep(part, 0.12, 0.55) : 0
      low += (want - low) * (1 - Math.exp(-dt * (want > low ? 9 : 2.2)))
      look.rush = film.rush; look.focus = film.focus || opening.focus; look.lift = film.dark ? film.focus : 0
      // From outside the body is in the middle anyway, and the shot has a focus of its own.
      focus.frame(dt, fx.shot ? 0 : moments.depth); look.spot = focus.spot; look.pale = FOCUS.pale * moments.depth
      // The depth and strength of the focus ease to where they are wanted, so that it does not pop at the start or end of a shot. The depth
      // stays where it was while the strength fades out.
      const wantD = film.distance || focus.distance, wantV = ctx.settings.fewerFlashes ? 0 : film.distance ? 1 : focus.visibility, ease = 1 - Math.exp(-dt * 8)
      if (wantD > 0) look.subject.x += (wantD - look.subject.x) * ease
      look.subject.y += (wantV - look.subject.y) * ease
      look.eye = !fx.shot; look.gore = ctx.settings.gore; frame.spatter.frame(dt, ctx.camera.aspect); soil.frame(playing ? dt : 0, sea * 0.8, look.gore)
      look.low = fx.shot ? 0 : low // what the player feels is not seen from outside
      look.grey += ((over ? 0.85 : 0) - look.grey) * (1 - Math.exp(-dt * 1.6))
      look.jolt = Math.max(0, look.jolt - dt * 4)
      look.wash.w = Math.max(0, look.wash.w - dt * 1.5 * (0.3 + look.wash.w)); taste.frame(look.wash)
      hits.forEach((h, i) => { h.left = Math.max(0, h.left - dt * 1.15); look.hits[i]!.set(h.x, h.y, fx.shot ? 0 : Math.min(1, h.left * 1.3)) })
      lens(playing ? dt : 0)

      air.uniforms.time.value = t; ctx.camera.getWorldPosition(air.uniforms.eye.value)
      air.uniforms.light.value.copy(haze); air.uniforms.amount.value = sea ? 0.5 : 0.75
      air.uniforms.wind.value.set(sea ? 0.35 : 0.04, sea ? -0.12 : -0.015, sea ? 0.2 : 0.02)
      // The menu shows the same rooms, so the picture can find its size there. It gets no sharper there: nobody fights in it.
      if ((playing || menu) && dt > 0 && ctx.settings.quality === 'auto') pace.frame(dt * 1000, playing)
    },
    // The picture stands still in the pause, and so does the eye.
    render(dt) {
      const f = ctx.scene.fog instanceof THREE.FogExp2 ? ctx.scene.fog : null
      // An edge that jumps with the kick of a gun is a flash too, and this makes edges stronger.
      frame.keen = ctx.settings.fewerFlashes ? 0 : sharpen
      if (f) fog.put(f, haze)
      try { frame.render(ctx.scene, ctx.camera, look, real, paused ? 0 : dt, ctx.world.glows) } finally { if (f) fog.back(f) }
    },
    ratio(width, height, dense) {
      const now = ctx.settings.quality === 'auto'
      pace.fit(width, height, dense); if (now && !auto) pace.set(ctx.quality === 'low') // back from a quality chosen by hand, which may be the same
      auto = now; const drawn = now ? pace.ratio : ratio(ctx.quality === 'low', dense)
      sharpen = keen(drawn / dense); return drawn
    },
    get wish() { return ctx.settings.quality === 'auto' ? pace.wish : null },
    resize() {
      frame.resize(ctx.quality)
      air.uniforms.tall.value = frame.target.height
    },
    dispose() { frame.dispose() },
  }

  /** Drops stand still, let go, run and get thinner. */
  function lens(dt: number) {
    let n = 0
    if (ctx.quality === 'high' && dt > 0 && wet > 0 && dice.random() < wet * dt * 5) { drip(2); wet -= 0.12 }
    if (wet < 0.02) wet = 0
    for (const d of drips) {
      if (d.r <= 0) continue
      if ((d.hold -= dt) < 0) { d.run = Math.min(d.run + dt * 0.9, 0.5) * (d.hold < -0.5 ? 0.2 : 1); d.y -= d.run * dt * (0.4 + d.r * 14); d.r -= dt * 0.006; if (d.hold < -0.5) d.hold = rnd(0.05, 0.6) } else d.r -= dt * 0.0016
      if (d.r < 0.006 || d.y < -0.6) { d.r = 0; continue }
      look.drops[n++]!.set(d.x, d.y, d.r, 1.15 + d.run * 1.6)
    }
    look.dropCount = n
  }
  ctx.bus.on('quality', e => { if ((e.quality === 'low') !== pace.low) pace.set(e.quality === 'low') })
  return fx
}
