// Slow motion by ear: when it goes in, when it opens, when there is a hole, and what is left to itself.
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import { DEEP, TIMES } from '../../src/sound/slowmo.ts'

/** A dial that really turns, worked out from what it was told, so that a sound can be followed to its end. */
class Dial {
  told: { t: number; v: number; tau: number }[] = []; private base = 0; private readonly clock: { currentTime: number }; constructor(clock: { currentTime: number }) { this.clock = clock }
  get value() { return this.at(this.clock.currentTime) } set value(v: number) { this.base = v; this.told = [] }
  setValueAtTime(v: number, t: number) { this.told.push({ t, v, tau: 0 }) } setTargetAtTime(v: number, t: number, tau: number) { this.told.push({ t, v, tau }) } cancelScheduledValues(t: number) { const now = this.at(t); this.told = this.told.filter(e => e.t < t); if (!this.told.length) this.base = now }
  at(t: number) { let v = this.base, to = v, tau = 0, from = 0; const get = (u: number) => tau ? to + (v - to) * Math.exp(-(u - from) / tau) : to; for (const e of this.told) { if (e.t > t) break; v = get(e.t); from = e.t; to = e.v; tau = e.tau; if (!tau) v = to } return get(t) }
}
class Src { playbackRate: Dial; buffer: { duration: number } | null = null; loop = false; started = -1; stopped = Infinity; constructor(c: { currentTime: number }) { this.playbackRate = new Dial(c) } connect(to: unknown) { return to } disconnect() {} start(t: number) { this.started = t } stop(t: number) { this.stopped = t }
  /** When it has been played to its end, at the speeds it was given. */
  end() { let t = this.started, left = this.buffer!.duration; while (left > 0) { left -= this.playbackRate.at(t) * .001; t += .001 } return t } }
const made: Src[] = []
class Card { currentTime = 0; sampleRate = 48000; destination = {}; listener = Object.fromEntries(['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map(k => [k, { value: 0 }])); createBufferSource() { const s = new Src(this); made.push(s); return s } }
for (const kind of ['Gain', 'DynamicsCompressor', 'Convolver', 'BiquadFilter', 'Panner', 'WaveShaper']) (Card.prototype as unknown as Record<string, unknown>)['create' + kind] = function (this: Card) { const n: Record<string, unknown> = { connect: (to: unknown) => to, disconnect() {} }; for (const k of ['gain', 'frequency', 'Q', 'threshold', 'ratio', 'knee', 'attack', 'release', 'positionX', 'positionY', 'positionZ']) n[k] = new Dial(this); return n }
const bank = { get: (name: string) => CUES[name] && Array.from({ length: CUES[name].n }, () => ({ buffer: { duration: 1, sampleRate: 48000 }, gain: 1 })), start() {} } as unknown as Bank, v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
let ctx: Ctx, desk: Desk, card: Card, list: ZombieView[], heard: { name: string; t: number; after: number }[]
beforeEach(() => {
  made.length = 0; list = []; card = new Card()
  ctx = { now: 0, bus: createBus(), camera: new THREE.PerspectiveCamera(), settings: { volume: 1, music: .6, muted: false }, random: () => { throw new Error('sound drew from the simulation') }, fx: { timeScale: 1, shot: null }, world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null, crates: [], doors: [], perks: [], wallWeapons: [] }, player: { position: v(), health: 100, maxHealth: 100, alive: true, eye: (o: THREE.Vector3) => o.set(3, 1.7, 0), look: (o: THREE.Vector3) => o.set(1, 0, 0) }, weapons: { stats: {} }, zombies: { list }, rules: { left: 5, tide: 1, phase: 'rising', boards: new Map() } } as unknown as Ctx
  desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank }); void desk.init(); desk.wake(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' }); heard = []; const m = desk.mixer!, play = m.play.bind(m); m.play = (name, ...a) => { heard.push({ name, t: card.currentTime, after: a[3] ?? 0 }); return play(name, ...a) }
})
const F = 1 / 60
/** One picture. stop: it stands. */
const frame = (scale = 1, stop = false) => { card.currentTime += F; ctx.fx.timeScale = scale; if (!stop) ctx.now += F; desk.step(F); desk.frame(F, 0) }, run = (sec: number, scale = 1) => { for (let i = 0; i < Math.round(sec / F); i++) frame(scale) }
const moment = () => ctx.bus.emit('moment', { kind: 'multi', at: v(), safe: false }), hole = () => desk.mixer!.hole.gain.value, said = (name: string) => heard.filter(h => h.name === name).length, dim = () => desk.mixer!.ear.frequency.value

describe('into slow motion and out again', () => {
  it('pulls down what sounds already, within a tenth of a second, and closes the ear', () => {
    run(.5); const s = desk.mixer!.play('buoy', v(0, 0, -4))!, own = s.src!.playbackRate.value, sea = made.filter(x => x.loop && x !== (s.src as unknown)); expect(sea.length).toBeGreaterThan(2); const was = sea.map(x => x.playbackRate.value)
    for (const k of [.9, .7, .5, .4, .3, .3, .3]) frame(k); expect(s.src!.playbackRate.value / own).toBeLessThan(DEEP + .06); expect(dim()).toBeLessThan(2200); run(.3, .3); expect(s.src!.playbackRate.value / own).toBeCloseTo(DEEP, 2); expect(dim()).toBeLessThan(1200)
    // The loops of the place go with it. Those of the music, started first by nobody else, keep their pitch.
    expect(sea.filter((x, i) => Math.abs(x.playbackRate.value / was[i] - DEEP) < .01).length).toBeGreaterThan(2); expect(sea.filter((x, i) => x.playbackRate.value === was[i]).length).toBeGreaterThan(0)
  })
  it('is open again before full speed is back', () => { run(.5); run(.8, .3); for (let k = .3; k < .96; k += .035) frame(k); expect(desk.mixer!.slow).toBe(1); expect(dim()).toBeGreaterThan(9000); expect(said('slow.back')).toBe(1); run(.2); expect(dim()).toBeGreaterThan(18000) })
  /** Down, a second there, and back in so many seconds. How long before full speed the world has its pitch again. */
  const early = (back: number, fps: number, curve: (x: number) => number, breaks = 2) => {
    ctx.bus.emit('run:start', { seed: 1 }); run(.5); let t = 0; const dt = 1 / fps, now = (scale: number) => { card.currentTime += dt; ctx.now += dt * scale; ctx.fx.timeScale = scale; desk.step(dt); desk.frame(dt, 0) }
    for (; t < 1; t += dt) now(1 - .75 * Math.min(1, t / .1)); expect(desk.mixer!.slow).toBe(DEEP); for (t = 0; t < back * 1.2; t += dt) { const x = t / back; now(x < breaks ? .25 + .75 * curve(Math.min(1, x)) : 1); if (desk.mixer!.slow === 1) return back - t } return -1
  }, smooth = (x: number) => x * x * (3 - 2 * x)
  it('opens just before full speed, however long the way back is', () => {
    for (const fps of [30, 60, 144]) for (const back of [.35, .55, 1, 1.6]) { const s = early(back, fps, smooth), name = `${back} s at ${fps}`; expect(s, name).toBeGreaterThan(.18); expect(s, name).toBeLessThan(.4) }
    for (const back of [.35, 1.6]) { const s = early(back, 60, x => x); expect(s, 'a straight line').toBeGreaterThan(.03); expect(s).toBeLessThan(.6) }
  })
  it('does not open on the way down, however small the steps are, and goes in and comes out once', () => {
    for (const fps of [24, 30, 60, 100, 144, 240]) for (const down of [.1, .4]) {
      ctx.bus.emit('run:start', { seed: 1 }); run(.5); heard = []; const dt = 1 / fps, went: number[] = [], m = desk.mixer!, tape = m.tape.bind(m); m.tape = (k, tau) => { went.push(k); tape(k, tau) }
      for (let t = 0; t < 2.5; t += dt) { const scale = t < 1 ? 1 - .75 * smooth(Math.min(1, t / down)) : .25 + .75 * smooth(Math.min(1, t - 1)); card.currentTime += dt; ctx.now += dt * scale; ctx.fx.timeScale = scale; desk.step(dt); desk.frame(dt, 0) }
      m.tape = tape; expect(went, `${fps} pictures a second, ${down} s`).toEqual([DEEP, 1]); expect(said('slow.back')).toBe(1)
    }
  })
  it('opens at once when a long one is broken off', () => { const s = early(1.6, 60, smooth, .25); expect(1.6 - s).toBeLessThan(.4 + 2 * F); expect(1.6 - s).toBeGreaterThan(.4 - F) })
  it('what is yours keeps its pitch: the heart, the hit, the music', () => { run(.5); run(.3, .3); for (const n of ['heart', 'slow.shot', 'motif.rising']) expect(desk.mixer!.play(n)!.src!.playbackRate.value, n).toBeGreaterThan(.9); expect(desk.mixer!.play('buoy', v(0, 0, -4))!.src!.playbackRate.value).toBeLessThan(.7) })
  it('leaves a heart and water, for as long as it lasts', () => { run(.5); run(2, .3); expect(said('heart')).toBeGreaterThanOrEqual(2); expect(said('slow.water')).toBe(1); heard = []; run(3); expect(said('heart') + said('slow.water')).toBe(0) })
  it('goes in again when it slows down while it still opens', () => { run(.5); run(.5, .3); for (const k of [.4, .5, .6]) frame(k); expect(desk.mixer!.slow).toBe(1); for (const k of [.5, .4, .3]) frame(k); expect(desk.mixer!.slow).toBe(DEEP) })
  it('lends no strip out while its sound still goes on, however the ramps fall', () => {
    for (const [a, b] of [[.05, .9], [.3, .1], [.4, .4], [.7, .05]]) {
      run(1.5); const l = ['buoy', 'horn', 'case.stone', 'kill'].map(n => desk.mixer!.play(n, v(0, 0, -2), 0, 1, n === 'case.stone' ? .4 : 0)!), src = l.map(s => s.src! as unknown as Src); run(a); run(b, .3); const until = () => l.map((s, i) => (s.src as unknown) === src[i] ? s.until : Infinity)
      run(.02 + F); const u = until(); src.forEach((s, i) => { if (u[i] < Infinity && u[i] > card.currentTime) expect(u[i], `${a} ${b} ${i}`).toBeGreaterThan(s.end() - .02) }); run(2)
    }
  })
  it('the drowned go with it, and get their own voices back', () => {
    list.push({ id: 1, position: v(0, 0, -3), yaw: 0, gait: 'walk', state: 'chase', health: 100 }); run(.6); const b = desk.crowd!.find(1)!, breath = b.breath!, own = breath.playbackRate.value; desk.crowd!.say(1, 'chase', v(0, 0, -3)); const word = b.says!, w = word.playbackRate.value, until = b.until
    run(.3, .3); expect(breath.playbackRate.value / own).toBeCloseTo(DEEP, 2); expect(word.playbackRate.value / w).toBeCloseTo(DEEP, 2); expect(b.until).toBeGreaterThan(until + .3); run(1); expect(breath.playbackRate.value).toBeCloseTo(own, 2)
  })
  it('a new run starts at full speed, whatever the last one ended with', () => { run(.5); run(.5, .3); desk.reset(); expect(desk.mixer!.slow).toBe(1); run(.1); expect(hole()).toBeGreaterThan(.99); expect(dim()).toBeGreaterThan(15000) })
})
describe('a freeze frame', () => {
  it('is a hole for as long as the picture stands, and then the hit', () => {
    run(.5); moment(); frame(.93); expect(hole()).toBe(1); for (let i = 0; i < 6; i++) { frame(.7 - i * .07, true); expect(said('slow.shot')).toBe(0) } expect(hole()).toBeLessThan(.02); frame(.3); expect(said('slow.shot')).toBe(1); frame(.3); expect(hole()).toBeGreaterThan(.9)
    run(1, .3); expect(said('slow.shot')).toBe(1)
  })
  it('never lasts longer than it may', () => { run(.5); moment(); frame(.9); let n = 0; for (; n < 40 && !said('slow.shot'); n++) frame(.3, true); expect(n * F).toBeLessThan(TIMES.hole + 2.1 * F); frame(.3, true); expect(hole()).toBeGreaterThan(.9) })
  it('needs a moment that is shown: no hole for a hit stop alone, nor for a moment that fx leaves out', () => {
    run(.5); for (let i = 0; i < 4; i++) { frame(1, true); expect(hole()).toBe(1) } run(.3); moment(); frame(); for (let i = 0; i < 4; i++) { frame(1, true); expect(hole()).toBe(1) } run(.5); expect(said('slow.shot')).toBe(0)
    // And one that was left out is not made up for by the next slow motion.
    run(.3, .3); expect(said('slow.shot')).toBe(0)
  })
  it('makes nothing of a moment that fx refuses in the middle of another slow motion, where the clock often stands still', () => {
    run(.5); moment(); frame(.9); for (let i = 0; i < 6; i++) frame(.5, true); run(.3, .3); expect(said('slow.shot')).toBe(1)
    moment(); for (let i = 0; i < 30; i++) { frame(.3, i % 3 > 0); expect(hole()).toBeGreaterThan(.98) } for (let k = .34; k < 1; k += .05) { if (k > .5 && k < .56) moment(); frame(k, k > .6 && k < .7); expect(hole()).toBeGreaterThan(.98) } run(.3); expect(said('slow.shot')).toBe(1)
  })
  it('is over before the knock for the kill comes, which waits for it only then', () => {
    const kill = () => { ctx.bus.emit('combo', { count: 4, at: v() }); moment() }, last = () => heard.findLast(h => h.name === 'combo.2')!, wait = () => last().after
    run(.5); kill(); frame(.95); expect(wait()).toBeGreaterThan(TIMES.hole + .1); run(1.5); kill(); frame(); expect(wait()).toBeCloseTo(.09); run(.5); run(.5, .3); kill(); frame(.3); expect(wait()).toBeCloseTo(.09)
  })
  it('comes without a hole when the picture does not stand', () => { run(.5); moment(); for (const k of [.9, .6, .4]) { frame(k); expect(hole()).toBe(1) } expect(said('slow.shot')).toBe(1) })
})
it('shuts the ear at the end of a run too, but without a heart and without water', () => { run(.5); heard = []; ctx.player.alive = false; run(1.5, .3); expect(desk.mixer!.slow).toBe(DEEP); expect(dim()).toBeLessThan(1200); expect(said('heart') + said('slow.water') + said('slow.shot')).toBe(0) })
it('a run that starts in the middle of it begins at full level and pitch, whatever the last one had turned down', () => {
  const dips = () => (['place', 'world', 'gun', 'mark', 'dead', 'music'] as const).map(id => (desk.mixer as unknown as { dip: Record<string, { gain: Dial }> }).dip[id].gain.value)
  run(.5); run(.6, .3); desk.mixer!.duck('dead', 12, 2, 1); run(.1, .3); expect(Math.max(...dips())).toBeLessThan(.85); ctx.bus.emit('run:start', { seed: 2 }); run(.1); expect(Math.min(...dips())).toBeGreaterThan(.98); expect(desk.mixer!.slow).toBe(1); expect(hole()).toBeGreaterThan(.98)
})
it('hears from where the player stands while the camera is away', () => {
  run(.3); expect(desk.mixer!.at.x).toBe(0); ctx.fx.shot = { kind: 'last', seconds: 2, k: 0 }; ctx.camera.position.set(-20, 5, 0); ctx.camera.updateMatrixWorld(true); run(.1); expect(desk.mixer!.at.x).toBe(3); const l = card.listener as Record<string, { value: number }>; expect([l.positionX.value, l.forwardX.value, l.upY.value]).toEqual([3, 1, 1])
  ctx.fx.shot = null; run(.1); expect(desk.mixer!.at.x).toBe(-20)
})
it('turns the music down in a tide, and leaves the sounds that tell of a tide alone in slack water', () => {
  const by: Record<string, number> = {}, m = desk.mixer!, duck = m.duck.bind(m); m.duck = (id, db, ...a) => { by[id] = Math.max(by[id] ?? 0, db); duck(id, db, ...a) }
  run(.5); run(.5, .3); expect(by).toEqual({ place: 9, world: 5, gun: 4, mark: 4, dead: 2, music: 9 }); run(1)
  ctx.bus.emit('tide:clear', { tide: 1, slack: 20 }); run(.5); for (const id in by) delete by[id]; run(.5, .3); expect(by).toEqual({ place: 9, world: 5, gun: 4, mark: 4, dead: 2 })
})
