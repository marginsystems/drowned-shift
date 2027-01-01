// The desk against a sound card that only takes notes: what it makes, when, and how much of it at once.
import * as THREE from 'three'
import { beforeEach, expect, it } from 'vitest'
import type { Ctx, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import type { Bank } from '../../src/sound/bank.ts'
import { CUES, SURFACES } from '../../src/sound/cues.ts'
import { createSound, type Desk } from '../../src/sound/index.ts'
import { HOME } from '../../src/sound/air.ts'
import { BODIES, Crowd } from '../../src/sound/crowd.ts'
import { KINDS } from '../../src/sound/make/dead.ts'
import type { Strip } from '../../src/sound/mixer.ts'

interface Param { value: number; [k: string]: unknown }
interface Note { kind: string; stopped?: number; started?: number; [k: string]: unknown }
const made: Note[] = []
const param = (): Param => { const p: Param = { value: 0, setValueAtTime(v: number) { p.value = v }, setTargetAtTime(v: number) { p.value = v }, cancelScheduledValues() {} }; return p }
class Card {
  currentTime = 0; sampleRate = 48000; destination = {}; listener = Object.fromEntries(['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map(k => [k, param()]))
}
for (const kind of ['Gain', 'DynamicsCompressor', 'Convolver', 'BiquadFilter', 'Panner', 'BufferSource', 'WaveShaper']) (Card.prototype as unknown as Record<string, unknown>)['create' + kind] = () => {
  const n: Note = { kind, connect: (to: unknown) => to, disconnect() {}, start(t: number) { n.started = t }, stop(t: number) { n.stopped = t } }; for (const k of ['gain', 'frequency', 'Q', 'threshold', 'ratio', 'knee', 'attack', 'release', 'playbackRate', 'positionX', 'positionY', 'positionZ']) n[k] = param(); made.push(n); return n
}
const bank = { get: (name: string) => CUES[name] && Array.from({ length: CUES[name].n }, () => ({ buffer: { duration: 1, sampleRate: 48000 }, gain: 1 })), start() {} } as unknown as Bank
const sources = () => made.filter(n => n.kind === 'BufferSource'), v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
let ctx: Ctx, desk: Desk, card: Card, list: ZombieView[]
beforeEach(() => {
  made.length = 0; list = []; card = new Card()
  ctx = { bus: createBus(), camera: new THREE.PerspectiveCamera(), settings: { volume: 1, music: .6, muted: false }, random: () => { throw new Error('sound drew from the simulation') }, world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null }, player: { position: v(), health: 100, maxHealth: 100, alive: true }, weapons: { stats: {} }, zombies: { list }, rules: { left: 5, boards: new Map() }, fx: { timeScale: 1 } } as unknown as Ctx
  desk = createSound(ctx, { card: card as unknown as BaseAudioContext, bank })
})
const wake = () => { void desk.init(); desk.wake(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' }) }, run = (sec: number) => { for (let i = 0; i < sec * 60; i++) { card.currentTime += 1 / 60; desk.step(1 / 60); desk.frame(1 / 60, 0) } }
const shot = () => ctx.bus.emit('weapon:fire', { weapon: 'lmg', origin: v(), dir: v(0, 0, -1), muzzle: v() })

it('makes nothing and plays nothing before it is woken', () => { ctx.bus.emit('screen', { screen: 'play', from: 'menu' }); shot(); desk.setVolume(1, 1, false); desk.step(1 / 60); desk.frame(1 / 60, 0); expect(made).toHaveLength(0); desk.wake(); expect(made.length).toBeGreaterThan(50); expect(sources()).toHaveLength(0); shot(); expect(sources().length).toBeGreaterThan(3) })
it('waking twice makes one desk', () => { wake(); const n = made.length; desk.wake(); expect(made).toHaveLength(n) })
it('mute and volume act on the last gain at once', () => { wake(); const out = desk.mixer!.out.gain; desk.setVolume(1, 1, false); expect(out.value).toBe(1); desk.setVolume(1, 1, true); expect(out.value).toBe(0); desk.setVolume(.5, 0, false); expect(out.value).toBeGreaterThan(.2); expect(out.value).toBeLessThan(.5); expect(desk.mixer!.bus.music.gain.value).toBe(0) })
it('the pause closes the gate and play opens it', () => { wake(); expect(desk.mixer!.gate.gain.value).toBe(1); ctx.bus.emit('screen', { screen: 'pause', from: 'play' }); expect(desk.mixer!.gate.gain.value).toBe(0); ctx.bus.emit('screen', { screen: 'play', from: 'pause' }); expect(desk.mixer!.gate.gain.value).toBe(1) })
it('only sources are new while it plays, and never too many at once', () => {
  wake(); run(1); const nodes = made.length - sources().length
  for (let i = 0; i < 600; i++) { shot(); for (let k = 0; k < 8; k++) ctx.bus.emit('weapon:impact', { point: v(k, 1, -4), normal: v(0, 0, 1), surface: 'metal', weapon: 'pump' }); run(1 / 60); expect(desk.mixer!.voices).toBeLessThanOrEqual(44) }
  expect(made.length - sources().length).toBe(nodes); expect(desk.mixer!.dropped).toBeGreaterThan(0)
})
it('the nearest of the drowned get a throat, and lose it when they are gone', () => {
  for (let i = 0; i < 24; i++) list.push({ id: i + 1, position: v(1 + i, 0, 0), yaw: 0, gait: 'walk', state: 'chase', health: 100 })
  wake(); run(1); const ids = () => desk.crowd!.bodies.map(b => b.id).filter(id => id > 0).sort((a, b) => a - b); expect(ids()).toEqual(Array.from({ length: BODIES }, (_, i) => i + 1))
  list[23].position.set(.5, 0, 0); run(1); expect(ids()).toContain(24); list.length = 0; run(1); expect(ids()).toEqual([])
})
it('a burst ends with the full answer of the room, also when another gun speaks right after it', () => {
  ctx.weapons.stats = { lmg: { rpm: 600 }, sidearm: { rpm: 300 } } as unknown as Ctx['weapons']['stats']; wake(); const m = desk.mixer!, play = m.play.bind(m), heard: [string, number][] = []; m.play = (name, at, more = 0, ...a) => { heard.push([name, more]); return play(name, at, more, ...a) }
  const burst = () => { for (let i = 0; i < 4; i++) { shot(); run(.1) } heard.length = 0 }, other = () => ctx.bus.emit('weapon:fire', { weapon: 'sidearm' as const, origin: v(), dir: v(0, 0, -1), muzzle: v() })
  burst(); run(.3); expect(heard.filter(([n]) => /^(tail|action)/.test(n)).map(([n]) => n)).toEqual(['tail.floor', 'action.lmg']); const full = heard.find(([n]) => n === 'tail.floor')![1]; run(1)
  burst(); other(); expect(heard.filter(([n]) => /^(tail|action)/.test(n)).map(([n]) => n)).toEqual(['tail.floor', 'action.lmg', 'action.sidearm', 'tail.floor']); expect(heard.find(([n]) => n === 'tail.floor')![1]).toBe(full); heard.length = 0; run(1); expect(heard.filter(([n]) => /^(tail|action)/.test(n))).toEqual([])
})
it('a room answers each gun in its own way: how much, how deep, how soon and how bright', () => {
  wake(); run(1); const play = desk.mixer!.play.bind(desk.mixer!), seen: { name: string; more: number; rate: number; delay: number; cut?: number | undefined }[] = []
  desk.mixer!.play = (name, at = null, more = 0, rate = 1, delay = 0, cut) => { if (/^tail/.test(name)) seen.push({ name, more, rate, delay, cut }); return play(name, at, more, rate, delay, cut) }
  const guns = ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare'] as const; for (const weapon of guns) { ctx.bus.emit('weapon:fire', { weapon, origin: v(), dir: v(0, 0, -1), muzzle: v() }); run(1) }
  expect(seen.length).toBeGreaterThanOrEqual(guns.length); const first = guns.map((_, i) => seen.filter(s => s.delay > 0)[i])
  for (const key of ['rate', 'cut'] as const) expect(new Set(first.map(s => s[key])).size, key).toBe(guns.length); for (const s of first) { expect(s.delay).toBeGreaterThan(0); expect(s.delay).toBeLessThan(.05) }
  expect(first[1].more).toBeGreaterThan(first[3].more + 6); expect(first[1].rate).toBeLessThan(first[3].rate - .2)
})
it('a voice behind you is louder than the same one in front', () => {
  const z: ZombieView = { id: 1, position: v(0, 0, -2), yaw: 0, gait: 'walk', state: 'chase', health: 100 }; list.push(z); wake(); run(1); const b = desk.crowd!.find(1)!, front = b.gain.gain.value; z.position.set(0, 0, 2); run(1); expect(desk.crowd!.find(1)!.gain.gain.value / front).toBeGreaterThan(1.3)
})
it('24 of them have 24 throats', () => {
  const of = (id: number) => [Math.log2(Crowd.pitch(id)) * 12, Math.log2(3.6) * Crowd.own(id, 1) * 4, Math.floor(Crowd.own(id, 3) * KINDS.length) * 3]; let least = 99
  for (let from = 1; from < 400; from += 24) for (let i = from; i < from + 24; i++) for (let k = from; k < i; k++) least = Math.min(least, Math.hypot(...of(i).map((v, n) => v - of(k)[n]))); expect(least).toBeGreaterThan(.1)
  expect(new Set(Array.from({ length: 24 }, (_, i) => of(i + 1)[2])).size).toBe(KINDS.length)
})
it('a wall takes the edge off', () => { list.push({ id: 1, position: v(0, 0, -5), yaw: 0, gait: 'walk', state: 'chase', health: 100 }); wake(); run(1); const open = desk.crowd!.find(1)!.low.frequency.value; ctx.world.ray = () => ({ point: v(), normal: v(), distance: 2, surface: 'brick' }); run(1); expect(desk.crowd!.find(1)!.low.frequency.value).toBeLessThan(open / 8) })
it('a wall is there for every sound of a frame, though only a few rays are sent', () => {
  let rays = 0; ctx.world.ray = () => { rays++; return { point: v(), normal: v(), distance: 2, surface: 'brick' } }; wake(); run(1); rays = 0; const was = new Set(made.filter(n => n.kind === 'BufferSource'))
  SURFACES.forEach((surface, k) => ctx.bus.emit('weapon:impact', { point: v(k - 4, 1, -6), normal: v(0, 0, 1), surface, weapon: 'carbine' })); ctx.bus.emit('zombie:spawn', { id: 9, gait: 'walk', at: v(3, 0, -6) }); ctx.bus.emit('zombie:swing', { id: 9, at: v(3, 0, -6), hit: false }); ctx.bus.emit('board:break', { window: 'w', left: 2, at: v(0, 1, -6), dir: v() })
  const strips = (desk.mixer as unknown as { spots: Strip[] }).spots.filter(s => s.src && !was.has(s.src as unknown as Note)); expect(rays).toBeLessThanOrEqual(6); expect(strips.length).toBeGreaterThan(8); for (const s of strips) expect(s.low.frequency.value).toBeLessThan(2000)
})
it('all pellets of a shell get one answer from the wall, however many there are and whatever they meet, and the next shell gets its own', () => {
  wake(); run(1); const play = desk.mixer!.play.bind(desk.mixer!), heard: string[] = []; desk.mixer!.play = (name, ...rest) => { if (/^(slam|impact)/.test(name)) heard.push(name); return play(name, ...rest) }
  const shell = () => SURFACES.slice(0, 5).forEach((surface, k) => ctx.bus.emit('weapon:impact', { point: v(k, 1, -6), normal: v(0, 0, 1), surface, weapon: 'pump' })), clock = ctx as { now: number }; clock.now = 1; shell(); expect(heard).toHaveLength(2); expect(heard[0]).toBe('slam'); run(1); clock.now = 2; shell(); expect(heard).toHaveLength(4)
})
it('a voice that has to make room is faded where it is, and not moved to another bus while it sounds', () => {
  wake(); run(1); const spots = (desk.mixer as unknown as { spots: Strip[] }).spots; let moved = 0
  for (const s of spots) { const go = () => { moved++; expect(s.until).toBeLessThanOrEqual(card.currentTime) }; (s.pan as unknown as Note).disconnect = go }
  for (let i = 0; i < 120; i++) { for (let k = 0; k < 4; k++) { ctx.bus.emit('weapon:impact', { point: v(k, 1, -9), normal: v(0, 0, 1), surface: (['metal', 'wood', 'brick', 'glass'] as const)[k], weapon: 'smg' }); ctx.bus.emit('zombie:step', { id: 50 + k, at: v(k, 0, -9), gait: 'walk' }) } ctx.bus.emit('board:break', { window: 'w', left: 3, at: v(0, 1, -4), dir: v() }); ctx.bus.emit('zombie:hit', { id: 1, part: 'head', damage: 9, point: v(0, 1, -2), dir: v(), weapon: 'smg', lethal: false }); run(1 / 60) }
  expect(moved).toBeGreaterThan(10); expect(desk.mixer!.voices).toBeLessThanOrEqual(44)
})
it('low health closes the ear, a blast nearby closes it at once, and both pass', () => {
  wake(); run(1); const ear = desk.mixer!.ear.frequency, open = ear.value; (ctx.player as { health: number }).health = 15; run(1); expect(ear.value).toBeLessThan(open / 6); (ctx.player as { health: number }).health = 100; run(6); expect(ear.value).toBeGreaterThan(open * .8)
  ctx.bus.emit('blast', { at: v(1, 1, 0), radius: 3, weapon: 'flare' }); run(.1); expect(ear.value).toBeLessThan(open / 10); run(5); expect(ear.value).toBeGreaterThan(open * .8)
})
it('a blast is heard once, whether it kills nobody or three', () => {
  wake(); run(1); const blasts = () => (desk.mixer as unknown as { spots: Strip[] }).spots.filter(s => s.name === 'blast' && s.until > card.currentTime).length
  ctx.bus.emit('blast', { at: v(4, 1, 0), radius: 3, weapon: 'flare' }); expect(blasts()).toBe(1); run(3); expect(blasts()).toBe(0)
  for (let id = 1; id < 4; id++) { ctx.bus.emit('zombie:die', { id, part: 'torso', point: v(4, 1, id), dir: v(), weapon: 'flare', by: 'blast', gibbed: false }); run(.05) }
  ctx.bus.emit('blast', { at: v(4, 1, 2), radius: 3, weapon: 'flare' }); expect(blasts()).toBe(1)
})
it('a sound that found no voice may try again at once, and one that was heard may not', () => {
  wake(); run(1); const m = desk.mixer!, own = m as unknown as { lend?: () => null }; own.lend = () => null; expect(m.play('kill', v(1, 1, 0))).toBeNull(); delete own.lend
  expect(m.play('kill', v(1, 1, 0))).not.toBeNull(); expect(m.play('kill', v(1, 1, 0))).toBeNull(); run(.1); expect(m.play('kill', v(1, 1, 0))).not.toBeNull()
})
it('a hit is heard after the shot that covers it, and a knife at once', () => {
  wake(); run(1); const flesh = () => (desk.mixer as unknown as { spots: Strip[] }).spots.filter(s => s.name === 'flesh').map(s => s.until - s.src!.buffer!.duration / s.src!.playbackRate.value - card.currentTime)
  const hit = (weapon: 'pump' | 'knife') => ctx.bus.emit('zombie:hit', { id: 1, part: 'torso', damage: 10, point: v(1, 1, 0), dir: v(), weapon, lethal: false })
  hit('knife'); expect(flesh()[0]).toBeLessThan(.02); run(3); hit('pump'); expect(Math.max(...flesh())).toBeGreaterThan(.04); expect(Math.max(...flesh())).toBeLessThan(.07)
})
it('a bullet in the wall is heard after the shot as well, and the guns make room for a scream', () => {
  wake(); run(.1); const hole = { point: v(0, 1, -5), normal: v(0, 0, 1), surface: 'brick' as const }; shot(); ctx.bus.emit('weapon:impact', { ...hole, weapon: 'lmg' }); const t = card.currentTime, last = () => sources().at(-1)!.started!; expect(last() - t).toBeCloseTo(.045, 3)
  run(.1); ctx.bus.emit('weapon:impact', { ...hole, weapon: 'harpoon' }); expect(last() - card.currentTime).toBeCloseTo(0, 3)
  const ducked: string[] = [], duck = desk.mixer!.duck.bind(desk.mixer); desk.mixer!.duck = (id, ...a) => { ducked.push(id); duck(id, ...a) }; ctx.bus.emit('zombie:growl', { id: 1, at: v(6, 1, 0), mood: 'chase' }); expect(ducked).toEqual([]); ctx.bus.emit('zombie:growl', { id: 1, at: v(6, 1, 0), mood: 'scream' }); expect(ducked).toEqual(['gun', 'music', 'place'])
})
it('a shot does not end what a scream or a blast has pushed down', () => {
  wake(); run(1); const plan: [at: number, to: number][] = [], p = (desk.mixer as unknown as { dip: { place: { gain: Param } } }).dip.place.gain, m = desk.mixer!, dB = (v: number) => Math.round(20 * Math.log10(v) * 10) / 10
  p.cancelScheduledValues = (t: number) => { while (plan.length && plan.at(-1)![0] >= t) plan.pop() }; p.setTargetAtTime = (v: number, t: number) => { plan.push([t, dB(v)]) }; const down = (after: number) => 0 - (plan.filter(([t]) => t <= t0 + after).at(-1)?.[1] ?? 0)
  const t0 = card.currentTime; m.duck('place', 5, .9, .5); for (let i = 1; i <= 6; i++) { card.currentTime = t0 + i * .08; m.duck('place', 7, .09, .22) }
  expect([.04, .5, .62, .89, .91].map(down)).toEqual([5, 7, 5, 5, 0]); card.currentTime = t0 + 2; m.duck('place', 18, .35, .5); m.duck('place', 7, .09, .22); expect([2.01, 2.2, 2.36].map(down)).toEqual([18, 18, 0])
  card.currentTime = t0 + 3; m.duck('place', 7, .09, .2); m.duck('place', 5, .9, .5); m.duck('place', 8, .1, .4); expect([3.05, 3.2, 3.95].map(down)).toEqual([8, 5, 0])
})
it('a scream is rare: the next ones within five seconds are only a chase', () => {
  const moods: string[] = []; wake(); run(1); const c = desk.crowd!, say = c.say.bind(c); c.say = (id, mood, at) => { moods.push(mood); return say(id, mood, at) }
  const scream = (id: number) => ctx.bus.emit('zombie:growl', { id, at: v(3, 1, 0), mood: 'scream' }); scream(1); scream(2); expect(moods.slice(0, 2)).toEqual(['scream', 'chase']); run(5.1); moods.length = 0; scream(3); expect(moods[0]).toBe('scream')
})
it('one that attacks from close by gets through the gun, and one far off does not', () => {
  wake(); run(1); const gun = (desk.mixer as unknown as { dip: Record<string, { gain: Param & { setTargetAtTime(v: number, t: number, k: number): void } }> }).dip.gun.gain, seen: number[] = [], set = gun.setTargetAtTime.bind(gun); gun.setTargetAtTime = (v, t, k) => { seen.push(v); return set(v, t, k) }
  ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 9), mood: 'attack' }); ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 2), mood: 'idle' }); expect(seen).toEqual([])
  ctx.bus.emit('zombie:growl', { id: 1, at: v(0, 1, 2), mood: 'attack' }); ctx.bus.emit('zombie:growl', { id: 2, at: v(0, 1, 2), mood: 'attack' }); expect(seen).toHaveLength(2); expect(seen[0]).toBeLessThan(.6); expect(seen[1]).toBe(1)
})
it('a crawler is heard with every pull of its arms, though nobody says when', () => {
  const z: ZombieView = { id: 1, position: v(0, 0, -6), yaw: 0, gait: 'walk', state: 'chase', health: 100 }; list.push(z); wake(); run(1); const c = desk.crowd!, steps: string[] = [], ids: number[] = [], step = c.step.bind(c); c.step = (id, gait, at, wet, told) => { steps.push(gait); ids.push(id); return step(id, gait, at, wet, told) }
  const go = (sec: number, speed: number) => { for (let i = 0; i < sec * 60; i++) { z.position.z += speed / 60; run(1 / 60) } }
  go(1, 1); expect(steps).toEqual([]); z.gait = 'crawl'; go(.1, 0); steps.length = 0; go(2, .9); expect(steps.length).toBeGreaterThanOrEqual(3); expect(steps.length).toBeLessThanOrEqual(5); steps.length = 0; go(2, 0); expect(steps).toEqual([])
  // Told of one of two: that one is not heard twice, the other still is, and the first is again once nobody tells.
  const w: ZombieView = { ...z, id: 2, position: v(3, 0, -6) }; list.push(w); run(1); ids.length = 0
  for (let i = 0; i < 6; i++) { ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'crawl' }); w.position.z += .3; go(.5, .9) }
  expect(ids.filter(id => id === 1)).toHaveLength(6); expect(ids.filter(id => id === 2).length).toBeGreaterThanOrEqual(3); ids.length = 0; go(4, .5); expect(ids.filter(id => id === 1).length).toBeGreaterThanOrEqual(3)
})
it('a crawler behind eight nearer ones is heard as well', () => {
  for (let i = 0; i < 9; i++) list.push({ id: i + 1, position: v(i - 4, 0, i === 8 ? -9 : -3), yaw: 0, gait: i === 8 ? 'crawl' : 'walk', state: 'chase', health: 100 }); wake(); run(1); expect(desk.crowd!.find(9)).toBeNull()
  const pulls = () => (desk.mixer as unknown as { spots: Strip[] }).spots.filter(s => s.name === 'step.crawl' && s.until > card.currentTime).length; expect(pulls()).toBe(0); for (let i = 0; i < 40; i++) { list[8].position.z += .9 / 60; run(1 / 60) } expect(pulls()).toBeGreaterThan(0)
})
it('the rain steps back when one of them is near, and your boots with it', () => {
  const z: ZombieView = { id: 1, position: v(0, 0, -20), yaw: 0, gait: 'walk', state: 'chase', health: 100 }; list.push(z); wake(); run(2)
  const rain = () => (desk.air as unknown as { lines: Map<string, { was: number }> }).lines.get('rain')!.was, boot = () => { let more = 0; const m = desk.mixer!, play = m.play.bind(m); m.play = (n, at, up = 0, ...a) => { if (n.startsWith('boot')) more = up; return play(n, at, up, ...a) }; ctx.bus.emit('player:step', { at: v(), surface: 'concrete', speed: 4.2 }); m.play = play; return more }
  const far = rain(), loud = boot(); z.position.set(0, 0, -5); run(1); expect(rain()).toBeLessThan(far * .75); expect(boot()).toBeCloseTo(loud - 3)
})
const one = (id: number, x: number, z: number, gait: ZombieView['gait'] = 'walk'): ZombieView => { const o: ZombieView = { id, position: v(x, 0, z), yaw: 0, gait, state: 'chase', health: 100 }; list.push(o); return o }
it('one behind you has a throat of its own, though eight before your eyes are a little nearer', () => {
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * .8, -5); one(9, 0, 7.5); one(10, 0, 20); wake(); run(1)
  expect(desk.crowd!.find(9)).not.toBeNull(); expect(desk.crowd!.find(10)).toBeNull(); expect(desk.crowd!.bodies.filter(b => b.id > 0)).toHaveLength(BODIES)
})
it('of nine behind you the closest is not the one left out', () => {
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * .3, 2.4); one(9, 0, .6); ctx.camera.position.y = 1.65; ctx.camera.updateMatrixWorld(); wake(); run(1); expect(desk.mixer!.at.y).toBeCloseTo(1.65); expect(desk.crowd!.find(9)).not.toBeNull()
})
it('from behind it is darker at the top and fuller at 1 kHz, and over the last metres wetter and drier at once', () => {
  const z = one(1, 0, -3); wake(); run(1); const b = desk.crowd!.find(1)!, now = () => [b.low.frequency.value, b.back.gain.value, b.air.gain.value, b.send.gain.value] as const, front = now(); z.position.z = 3; run(1); const behind = now()
  expect(behind[0]).toBeLessThan(front[0] / 2); expect(front[1]).toBe(0); expect(behind[1]).toBeGreaterThan(3); z.position.z = 1.2; run(1); const close = now(); expect(close[2]).toBeGreaterThan(behind[2] * 1.3); expect(close[3]).toBeLessThan(behind[3])
})
it('one that runs pants in the beat of its feet, faster in a sprint, and one that walks does not', () => {
  const z = one(1, 0, -6, 'run'); wake(); run(1); const b = desk.crowd!.find(1)!; let breaths = 0; for (const g of b.puffs) { const set = g.gain.setValueAtTime.bind(g.gain); g.gain.setValueAtTime = (v, t) => { breaths++; return set(v, t) } }
  const feet = (gait: ZombieView['gait'], n = 12) => { breaths = 0; z.gait = gait; for (let i = 0; i < n; i++) { ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait }); run(.3) } return breaths }
  expect(feet('walk')).toBe(0); expect(feet('run')).toBe(8); expect(feet('sprint')).toBe(12)
  // It does not breathe through its own shout.
  const sec = CUES['voice.attack'].n && 1; ctx.bus.emit('zombie:growl', { id: 1, at: z.position, mood: 'attack' }); breaths = 0; ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'sprint' }); expect(breaths).toBe(0); run(sec + .3); ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'sprint' }); expect(breaths).toBe(1)
})
it('nobody pants for one that is not there', () => { one(1, 0, -6, 'run'); wake(); run(1); const heard: string[] = [], m = desk.mixer!, play = m.play.bind(m); m.play = (name, ...a) => { heard.push(name); return play(name, ...a) }; ctx.bus.emit('zombie:step', { id: 77, at: v(0, 0, -5), gait: 'run' }); expect(heard.filter(n => n.startsWith('pant'))).toEqual([]) })
it('its last step and breath go with it, and do not end where the next one stands', () => {
  // A foot that comes down again ends what is left of its own last step, so none of them is lost sight of.
  const z = one(1, 0, -6, 'run'), all: Note[] = []; wake(); run(1); for (let i = 0; i < 6; i++) { const n = sources().length; ctx.bus.emit('zombie:step', { id: 1, at: z.position, gait: 'run' }); all.push(...sources().slice(n)); run(.1) } expect(all.length).toBeGreaterThan(7)
  list.length = 0; run(.02); one(2, 0, 6); run(.5); expect(desk.crowd!.find(2)).not.toBeNull(); for (const s of all) expect(s.stopped).toBeLessThan(card.currentTime)
})
it('one that runs without a throat of its own breathes in the same beat', () => {
  // Another one, 64 later, runs beside it and keeps its own count.
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * .5, 2); const far = one(9, 0, -9, 'run'), other = one(73, 12, -9, 'run'); wake(); run(1); expect(desk.crowd!.find(9)).toBeNull(); const got: number[] = []; let n = 0; const m = desk.mixer!, play = m.play.bind(m); m.play = (name, ...a) => { if (name.startsWith('pant') && a[0]!.x < 6) got.push(n); return play(name, ...a) }
  for (n = 0; n < 9; n++) { ctx.bus.emit('zombie:step', { id: 9, at: far.position, gait: 'run' }); run(.15); ctx.bus.emit('zombie:step', { id: 73, at: other.position, gait: 'run' }); run(.15) } expect(got).toEqual([0, 1, 3, 4, 6, 7]); got.length = 0; for (n = 0; n < 4; n++) { ctx.bus.emit('zombie:step', { id: 9, at: far.position, gait: 'sprint' }); run(.3) } expect(got).toEqual([0, 1, 2, 3])
})
it('one that starts to run says so, even when there is no scream left for it', () => {
  one(1, 3, 0, 'run'); one(2, -3, 0, 'sprint'); one(3, 0, 3); const moods: string[] = []; wake(); run(1); const c = desk.crowd!, say = c.say.bind(c); c.say = (id, mood, at, up) => { moods.push(mood); return say(id, mood, at, up) }
  for (const { id, position } of [...list]) ctx.bus.emit('zombie:growl', { id, at: position, mood: 'scream' }); expect(moods).toEqual(['scream', 'run', 'chase'])
})
it('one before your eyes is no secret, not even behind planks, and one behind a wall is', () => {
  one(1, 0, -3); wake(); const c = desk.crowd!, cover = (c as unknown as { cover: { of: () => number } }).cover; run(1); expect(c.stalked).toBe(0); cover.of = () => .5; run(1); expect(c.stalked).toBe(0); cover.of = () => .85; run(1); expect(c.stalked).toBeGreaterThan(.2)
})
it('one hidden near you counts though eight in plain sight have taken every throat there is', () => {
  for (let i = 0; i < 8; i++) one(i + 1, (i - 3.5) * .5, -3); one(9, 3.4, -3.4); wake(); const c = desk.crowd!, cover = (c as unknown as { cover: { of: (p: { x: number }) => number } }).cover; cover.of = () => 0; run(1); expect(c.find(9)).toBeNull(); expect(c.stalked).toBe(0)
  cover.of = p => p.x > 3 ? .6 : 0; run(1); expect(c.find(9)).toBeNull(); expect(c.stalked).toBeGreaterThan(.02)
})
it('one behind a wall is found out in a crowd, however many are asked about before it', () => {
  for (let i = 0; i < 20; i++) one(i + 1, (i - 9.5) * .2, -3 - i * .02); one(21, 2.6, -2.6); let rays = 0; ctx.world.ray = ((_: unknown, dir: { x: number }) => { rays++; return dir.x > .6 ? { surface: 'concrete' } : null }) as unknown as Ctx['world']['ray']
  wake(); run(1); const c = desk.crowd!; expect(c.find(21)).toBeNull(); expect(c.stalked).toBeGreaterThan(.05); expect(rays / 60).toBeLessThan(10)
})
it('the building falls silent for one that is close and out of sight, and only then, and a shot ends it', () => {
  wake(); ctx.bus.emit('tide:start', { tide: 1, total: 6 }); run(12); const rain = () => (desk.air as unknown as { lines: Map<string, { was: number }> }).lines.get('rain')!.was, under = () => (desk.air as unknown as { lines: Map<string, { was: number }> }).lines.get('music.under')!.was
  const alone = [rain(), under()], z = one(1, 0, -4); run(3); const seen = [rain(), under()]; z.position.z = 4; run(3); const behind = [rain(), under()]
  // In front of you the rain steps back a little, as before. Behind you hardly anything of it is left, and the music goes too.
  expect(seen[0]).toBeGreaterThan(alone[0] * .4); expect(seen[1]).toBeGreaterThan(alone[1] * .8); expect(behind[0]).toBeLessThan(seen[0] * .4); expect(behind[1]).toBeLessThan(seen[1] * .4)
  shot(); run(1); expect(rain()).toBeGreaterThan(behind[0] * 1.8); run(5); expect(rain()).toBeLessThan(seen[0] * .4); list.length = 0; run(2); expect(rain()).toBeGreaterThan(alone[0] * .6)
})
it('the building holds its breath before a tide', () => { wake(); run(2); ctx.bus.emit('tide:clear', { tide: 1, slack: 6 }); run(1); expect(desk.air!.hush).toBeLessThan(.01); run(4.6); expect(desk.air!.hush).toBeGreaterThan(.9); const n = sources().length; ctx.bus.emit('tide:start', { tide: 2, total: 14 }); run(1); expect(desk.air!.hush).toBeLessThan(.1); expect(sources().length).toBeGreaterThan(n) })
it('every event can happen before anything else is ready', () => {
  wake(); const at = v(1, 1, 1), dir = v(0, 0, 1), { bus } = ctx
  for (const stage of ['start', 'out', 'in', 'rack', 'done'] as const) for (const weapon of ['sidearm', 'pump', 'carbine', 'smg', 'lever', 'lmg', 'harpoon', 'flare', 'something new']) bus.emit('weapon:reload', { weapon, seconds: 2, stage })
  for (const weapon of ['pump', 'lever']) bus.emit('weapon:cycle', { weapon, eject: at }); bus.emit('blast', { at, radius: 5, weapon: 'flare' }); for (const next of ['fog', 'rush'] as const) bus.emit('tide:clear', { tide: 1, slack: 9, next }); bus.emit('pickup:gone', { id: 1 }); bus.emit('weapon:dry', { weapon: 'smg' }); bus.emit('weapon:swap', { from: null, to: 'smg' }); bus.emit('melee', { hit: true }); bus.emit('zombie:spawn', { id: 1, gait: 'walk', at }); bus.emit('zombie:swing', { id: 1, at, hit: true })
  for (const mood of ['idle', 'chase', 'attack', 'hurt', 'scream'] as const) bus.emit('zombie:growl', { id: 1, at, mood }); for (const gait of ['walk', 'run', 'sprint', 'crawl'] as const) bus.emit('zombie:step', { id: 1, at, gait })
  for (const surface of ['concrete', 'metal', 'wood', 'water', 'ice', 'flesh', 'glass', 'brick'] as const) { bus.emit('player:step', { at, surface, speed: 4 }); bus.emit('weapon:impact', { point: at, normal: dir, surface, weapon: 'smg' }) }
  bus.emit('board:break', { window: 'w', left: 0, at, dir }); bus.emit('board:fix', { window: 'w', left: 6, at }); for (const door of ['freezer', 'net', 'x']) bus.emit('door:open', { door, at }); for (const kind of ['weapon', 'ammo', 'door', 'perk', 'crate'] as const) bus.emit('buy', { kind, id: 'x', cost: 5, at }); bus.emit('buy:refused', { reason: 'scrip', at })
  for (const stage of ['lift', 'roll', 'offer', 'taken', 'sunk', 'move'] as const) bus.emit('crate', { stage, at }); bus.emit('perk', { perk: 'sealegs', owned: true }); bus.emit('perk', { perk: 'sealegs', owned: false }); for (const pickup of ['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const) { bus.emit('pickup:drop', { id: 1, pickup, at }); bus.emit('pickup:take', { id: 1, pickup, at }) }
  bus.emit('player:hurt', { damage: 34, health: 66, from: at }); bus.emit('player:down', { revives: true }); bus.emit('player:land', { speed: 5 }); bus.emit('scrip', { amount: 10, total: 10, reason: 'hit' }); bus.emit('tide:start', { tide: 1, total: 10 }); bus.emit('run:over', { tide: 1, kills: 1, headshots: 0, scrip: 1, seconds: 1 }); run(1); desk.reset(); run(1)
  expect(desk.mixer!.played).toBeGreaterThan(60)
})
const line = (name: string) => (desk.air as unknown as { lines: Map<string, { was: number }> }).lines.get(name)?.was ?? 0
it('the tension climbs as a tide runs out, and lets go when it is over', () => {
  const rules = ctx.rules as unknown as { left: number; tide: number }; wake(); run(3); for (const n of ['music.under', 'music.climb', 'music.quick', 'music.strain']) expect(line(n), n).toBeLessThan(.02)
  rules.tide = 6; rules.left = 20; ctx.bus.emit('tide:start', { tide: 6, total: 20 }); run(12); const early = line('music.climb') + line('music.quick') + line('music.strain'); rules.left = 11; run(12); const half = line('music.climb') + line('music.quick') + line('music.strain'); rules.left = 3; run(14); const late = line('music.quick') + line('music.strain')
  expect(early).toBeLessThan(.05); expect(half).toBeGreaterThan(early + .3); expect(late).toBeGreaterThan(half + .2); expect(line('music.quick')).toBeGreaterThan(line('music.climb'))
  rules.left = 0; ctx.bus.emit('tide:clear', { tide: 6, slack: 30 }); run(4); for (const n of ['music.under', 'music.climb', 'music.quick', 'music.strain']) expect(line(n), n).toBeLessThan(.02)
})
it('with one of them left all music stops but the strain', () => {
  const rules = ctx.rules as unknown as { left: number; tide: number }; wake(); rules.tide = 9; rules.left = 20; ctx.bus.emit('tide:start', { tide: 9, total: 20 }); rules.left = 2; ctx.player.health = 20; run(14); expect(line('music.quick')).toBeGreaterThan(.5); expect(line('music.thin')).toBeGreaterThan(.1)
  rules.left = 1; run(6); for (const n of ['music.under', 'music.near', 'music.tread', 'music.climb', 'music.quick', 'music.thin']) expect(line(n), n).toBeLessThan(.02); expect(line('music.strain')).toBeGreaterThan(.5)
})
it('low health has its glass in a tide, and slack water has no music at all', () => { wake(); ctx.player.health = 8; run(4); expect(line('music.thin')).toBeLessThan(.02); ctx.bus.emit('tide:start', { tide: 2, total: 9 }); run(4); expect(line('music.thin')).toBeGreaterThan(.2) })
it('knows of a tide that began before it was woken', () => { Object.assign(ctx.rules, { phase: 'rising', left: 5, tide: 3 }); wake(); run(4); expect(line('music.under')).toBeGreaterThan(.3) })
it('a room keeps to itself in a tide, and does not make up for it afterwards', () => {
  const own = HOME.floor.map(h => h[0]), all: string[] = []; wake(); const m = desk.mixer!, play = m.play.bind(m); m.play = (n, ...a) => { if (own.includes(n)) all.push(n); return play(n, ...a) }
  run(1); ctx.bus.emit('tide:start', { tide: 2, total: 9 }); run(1); all.length = 0; run(90); expect(all).toEqual([]); ctx.bus.emit('tide:clear', { tide: 2, slack: 30 }); run(1); expect(all.length).toBeLessThan(own.length); run(60); expect(new Set(all).size).toBe(own.length)
})
it('what a room was about to say while it held its breath does not come all at once afterwards', () => {
  const all: string[] = []; wake(); const m = desk.mixer!, play = m.play.bind(m); m.play = (n, ...a) => { if (/^(hooks|flap|drip|buoy|groan|thunder|swash)$/.test(n)) all.push(n); return play(n, ...a) }
  run(1); desk.air!.hush = desk.air!.hushTo = 1; run(1); all.length = 0; run(120); expect(all).toEqual([]); desk.air!.hush = desk.air!.hushTo = 0; run(.5); expect(new Set(all).size).toBeLessThan(4)
})
it('every room has sounds of its own, and none of another', () => {
  const ids = Object.keys(HOME) as (keyof typeof HOME)[], names = ids.flatMap(id => HOME[id].map(h => h[0])); expect(new Set(names).size).toBe(names.length); const zones = { floor: 'floor', cold: 'cold', boiler: 'boiler', slip: 'slip' }; wake(); const m = desk.mixer!, play = m.play.bind(m); let heard = new Set<string>(); m.play = (n, ...a) => { heard.add(n); return play(n, ...a) }
  for (const id of ids) {
    (ctx.world as unknown as { zoneAt: () => string }).zoneAt = () => zones[id]; run(1.5); heard = new Set(); run(120); const own = HOME[id].map(h => h[0]); expect(own.filter(n => !heard.has(n)), id).toEqual([])
    expect(ids.flatMap(o => HOME[o].map(h => h[0])).filter(n => heard.has(n) && !own.includes(n)), id).toEqual([])
  }
})
it('a row of kills knocks, has an end unless the player is down, and a tide that is held rings once', () => {
  const heard: string[] = [], at = new THREE.Vector3(), row = (count: number, over = false) => { ctx.bus.emit('combo', { count, at, over }); run(.3) }, feats = () => heard.filter(n => /^combo|held/.test(n))
  row(2); wake(); run(1); const m = desk.mixer!, play = m.play.bind(m); m.play = (name, ...a) => { heard.push(name); return play(name, ...a) }
  row(2); row(3); row(3, true); expect(feats()).toEqual(['combo.0', 'combo.1', 'combo.end.0']); heard.length = 0
  ctx.bus.emit('tide:clear', { tide: 1, slack: 20 }); run(2); expect(feats()).toEqual(['tide.held']); expect(heard).toContain('release'); heard.length = 0
  ctx.player.alive = false; row(12, true); expect(feats()).toEqual([])
})
it('the Foreman has a directional bell and an unmistakable wind-up even after another scream', () => {
  wake(); run(1)
  const m = desk.mixer!, play = m.play.bind(m), notes: [string, number | undefined, number][] = []
  m.play = (name, at, more, rate, delay = 0, cut) => {
    if (/^foreman\.|^overhaul\.|^pay$/.test(name)) notes.push([name, at?.x, delay])
    return play(name, at, more, rate, delay, cut)
  }
  const at = v(-2, 0, -1)
  ctx.rules = { ...ctx.rules, foreman: { id: 5, maxHealth: 400 } }
  ctx.bus.emit('foreman:rise', { id: 5, at })
  for (const id of [4, 5]) ctx.bus.emit('zombie:growl', { id, at, mood: 'scream' })
  ctx.bus.emit('foreman:down', { id: 5, at }); run(.3)
  ctx.bus.emit('buy', { kind: 'weapon', id: 'sidearm', at, cost: 0, level: 1 })
  expect(notes).toEqual([['foreman.rise', -2, 0], ['foreman.rush', -2, 0], ['foreman.down', undefined, .09], ['overhaul.1', -2, 0]])
})
it('one hears a magazine run out', () => {
  wake(); run(1); const seen: [string, number, number][] = [], play = desk.mixer!.play.bind(desk.mixer!); desk.mixer!.play = (name, at, more = 0, rate = 1, ...a) => { seen.push([name, more, rate]); return play(name, at, more, rate, ...a) }
  // The desk leans every shot by dice of its own, 1.2 dB to the crack for each dB off the body. That is taken out again here, so that what is left is the magazine alone.
  for (const [id, full] of [['sidearm', 9], ['pump', 2], ['carbine', 15], ['lever', 7], ['harpoon', 1], ['flare', 1], ['smg', 34]] as const) {
    const slot = { id, mag: full as number, reserve: 0, level: 0 }; ctx.weapons.slots = [slot]; ctx.weapons.active = 0; ctx.weapons.stats = { [id]: { rpm: 300, mag: full } } as unknown as Ctx['weapons']['stats']; const of = (layer: string, left: number) => level[layer]![left] ?? NaN, level: Record<string, number[]> = { thump: [], body: [], action: [] }, pitch: number[] = []; let locks = 0, actions = 0
    for (let turn = 0; turn < 60; turn++) for (slot.mag = full - 1; slot.mag >= 0; slot.mag--) {
      seen.length = 0; ctx.bus.emit('weapon:fire', { weapon: id, origin: v(), dir: v(0, 0, -1), muzzle: v() }); const lean = seen.find(([n]) => n === `crack.${id}`)![1] / 1.2; for (const [n, more, rate] of seen) for (const k in level) if (n === `${k}.${id}`) { level[k][slot.mag] = (level[k][slot.mag] ?? 0) + (k === 'body' ? more + lean : more) / 60; if (k === 'body') pitch[slot.mag] = rate }
      if (seen.some(([n]) => n === `lock.${id}`)) { locks++; expect(slot.mag, id).toBe(0); expect(seen.some(([n]) => n === `action.${id}`), id).toBe(false) } else if (slot.mag === 0 && seen.some(([n]) => n === `action.${id}`)) actions++
    }
    expect(locks, id).toBe(id === 'sidearm' || id === 'carbine' ? 60 : 0); expect(actions, id).toBe(id === 'smg' || full === 1 ? 60 : 0); const first = of('thump', full - 1), quarter = full * .25
    for (let left = 0; left < full; left++) { const thin = full < 6 ? 0 : Math.max(0, 1 - left / quarter); expect(of('thump', left) - first, `${id} with ${left} left`).toBeCloseTo(-2.5 * thin, 5); expect(of('body', left), `${id} with ${left} left`).toBeCloseTo(-1.5 * thin, 5); expect(pitch[left]).toBeCloseTo(1 + .03 * thin, 5); if (id === 'smg' || (id === 'sidearm' || id === 'carbine') && left) expect(of('action', left), `${id} with ${left} left`).toBeCloseTo(2.5 * thin, 5) }
  }
})
