// The sound of the cannery. It listens to the bus, reads the context, and nobody else plays anything. Nothing exists
// before the first click; all of it is made in the browser (make/), balanced in one table (cues.ts) and mixed in mixer.ts.
import * as THREE from 'three'
import type { Ctx, Events, Screen, Sound, Surface, WeaponId } from '../contract.ts'
import { isPhone, releaseBytes } from '../core/phone.ts'
import { Air } from './air.ts'
import { Bank } from './bank.ts'
import { Blades } from './blades.ts'
import { Cases } from './cases.ts'
import { CUES } from './cues.ts'
import { Cover } from './cover.ts'
import { Crane } from './crane.ts'
import { Crowd } from './crowd.ts'
import { clamp, lerp, seeded } from './dsp.ts'
import { QUICK, RACK } from './make/guns.ts'
import type { Room } from './make/rooms.ts'
import { Mixer, type Place, type Strip } from './mixer.ts'
import { Feats } from './feats.ts'
import { Gate } from './gate.ts'
import { Hands } from './hands.ts'
import { Lessons } from './lessons.ts'
import { Opening } from './opening.ts'
import { Planks } from './planks.ts'
import { SHUT, SlowMotion } from './slowmo.ts'

const OPEN = 21000
/** For each gun: how much of the building it wakes in dB, how deep that sounds, how soon in seconds, and how bright in Hz. */
const WAKES: Record<string, [level: number, pitch: number, after: number, top: number]> = {
  sidearm: [3, 0.84, 0.02, 6700],
  pump: [4.5, 0.74, 0.027, 7600],
  carbine: [2.5, 1.02, 0.012, 21000],
  smg: [-9, 1.24, 0.008, 5200],
  lever: [4, 0.9, 0.016, 13000],
  lmg: [0, 0.88, 0.018, 3600],
  harpoon: [-15, 1.1, 0.03, 3000],
  flare: [-7, 0.78, 0.03, 1500],
}
/** The cold store swallows most of a shot, the boiler house and the open water keep it. */
const KEEPS: Record<Room, number> = { floor: 1, cold: -2, boiler: 1.5, slip: 1 }
/**
 * A bullet hits at the instant of the shot, and the shot covers it up (measured: under the pump nothing of a body hit was
 * left). So the mark of a hit comes a little later, when the shot has fallen, and louder by this many dB. What flies slower is
 * heard on its own. Nobody notices 45 ms, and everybody tells a hit from a miss.
 */
const THROUGH: Record<string, number | undefined> = { sidearm: 3.5, pump: 4, carbine: 1.5, smg: 2, lever: 3, lmg: 4 },
  LATE = 0.045,
  AFTER = 0.09
/** These actions move only on an explicit cycle or reload. */
const BY_HAND: Record<string, boolean> = { pump: true, lever: true }
const KIND: Record<string, string> = {
  pistol: 'sidearm',
  shotgun: 'pump',
  rifle: 'carbine',
  smg: 'smg',
  heavy: 'lmg',
  special: 'harpoon',
}

export interface Options {
  /** A sound card to use in place of a real one, and sounds already made. For tests and tools. */
  card?: BaseAudioContext
  bank?: Bank
}
export interface Desk extends Sound {
  readonly mixer: Mixer | null
  readonly crowd: Crowd | null
  readonly air: Air | null
  readonly bank: Bank
}
/** How fast a knee, a hand and the body of a dead one usually come down, in metres a second: then they are as loud as their cue says. */
const LANDS = { knee: 2.4, hand: 2.9, body: 2.4 } as const

export function createSound(ctx: Ctx, options: Options = {}): Desk {
  const page = typeof window !== 'undefined',
    phone = isPhone(),
    bank = options.bank ?? new Bank(),
    rand = seeded(0x5ea),
    cover = new Cover(ctx)
  const tape = () =>
    ctx.assets.binary('sound/guns.bin').then(b => {
      releaseBytes(ctx.assets, 'sound/guns.bin')
      return b
    })
  let mix: Mixer | null = null,
    crowd: Crowd | null = null,
    air: Air | null = null,
    slow: SlowMotion | null = null,
    feats: Feats | null = null,
    lessons: Lessons | null = null,
    opening: Opening | null = null,
    screen: Screen = 'loading',
    sleep = 0
  let volume = 1,
    music = 1,
    muted = false,
    told = false
  let left = -1,
    tide = false,
    total = 1,
    dip = 0,
    deaf = 0,
    hurt = 0,
    beat = 0,
    stun = 0,
    cut = OPEN,
    level = 1,
    wait = 0,
    room: Room = 'floor',
    over = 0
  const ear = new THREE.Vector3(),
    look = new THREE.Vector3(),
    up = new THREE.Vector3(),
    spot: Place = { x: 0, y: 0, z: 0 }

  // ------------------------------------------------------------ the sound card
  function wake() {
    if (!mix) {
      let card = options.card
      if (!card) {
        if (!page || !window.AudioContext) return
        card = new AudioContext({ latencyHint: 'interactive' })
      }
      bank.start(undefined, phone && page && !options.card ? tape() : undefined)
      mix = new Mixer(card, bank, rand)
      crowd = new Crowd(ctx, mix, cover, rand)
      air = new Air(ctx, mix, rand)
      slow = new SlowMotion(mix, crowd, air)
      feats = new Feats(mix)
      lessons = new Lessons(mix, air)
      opening = new Opening(mix, air)
      tide = ctx.rules.phase === 'rising'
      if (!told) {
        volume = ctx.settings.volume
        music = ctx.settings.music
        muted = ctx.settings.muted
      }
      loudness(0)
      gate()
    }
    run()
  }
  const silent = () => screen === 'pause' || screen === 'loading' || (page && document.hidden)
  /** The card sleeps in the pause and in a hidden tab, and goes on where it stopped. */
  function run() {
    const card = mix?.ac
    if (!page || !card || !(card instanceof AudioContext)) return
    clearTimeout(sleep)
    if (!silent()) {
      if (card.state !== 'running') void card.resume()
    } else if (document.hidden) void card.suspend()
    else
      sleep = window.setTimeout(() => {
        if (silent()) void card.suspend()
      }, 180)
  }
  function gate() {
    if (mix) mix.gate.gain.setTargetAtTime(silent() ? 0 : 1, mix.now, silent() ? 0.025 : 0.06)
  }
  function loudness(tau = 0.012) {
    if (!mix) return
    const t = mix.now,
      set = (p: AudioParam, v: number) => {
        p.cancelScheduledValues(t)
        if (tau) p.setTargetAtTime(v, t, tau)
        else p.setValueAtTime(v, t)
      }
    set(mix.out.gain, muted ? 0 : clamp(volume, 0, 1) ** 1.6)
    set(mix.bus.music.gain, clamp(music, 0, 1) ** 1.6 * 2.5)
  }
  if (page) {
    for (const e of ['pointerdown', 'keydown', 'touchend'] as const)
      window.addEventListener(
        e,
        () => {
          if (!options.card) wake()
        },
        { capture: true, passive: true },
      )
    document.addEventListener('visibilitychange', () => {
      if (mix) {
        gate()
        run()
      }
    })
  }

  // ------------------------------------------------------------ helpers
  const gun = (id: WeaponId) => (id in WAKES ? id : (KIND[ctx.weapons.stats?.[id]?.kind] ?? 'sidearm'))
  const eyes = (p: Place, y = 0): Place => {
    spot.x = p.x
    spot.y = p.y + y
    spot.z = p.z
    return spot
  }
  /** Plays a thing in the world, dull and faint when there is a wall between. */
  function there(name: string, at: Place, more = 0, rate = 1, delay = 0): Strip | null {
    if (!mix) return null
    const c = mix.distance(at) > 3 ? cover.of(at) : 0
    return mix.play(name, at, more - 8 * c, rate, delay, c > 0.02 ? lerp(6000, 700, Math.sqrt(c)) : OPEN)
  }
  function where(p: THREE.Vector3): Room | null {
    const id = ctx.world.zoneAt(p)
    if (id === null) return null
    const s = id + ' ' + (ctx.world.zones.find(z => z.id === id)?.label ?? '')
    return /cold|freez|frost/i.test(s)
      ? 'cold'
      : /boil|furnace/i.test(s)
        ? 'boiler'
        : /slip|dock|ramp/i.test(s)
          ? 'slip'
          : 'floor'
  }
  function blast(at: Place, radius: number) {
    if (!mix || !mix.play('blast', at)) return
    const d = mix.distance(at)
    mix.play(`tail.${room}`, null, 5 - d * 0.3, 0.7)
    for (const b of ['place', 'music', 'dead', 'world'] as const) mix.duck(b, clamp(20 - d, 4, 18), 0.35, 0.5)
    const close = Math.max(5, radius * 1.4)
    if (d < close) {
      deaf = Math.max(deaf, 1 - d / (close * 1.3))
      mix.play('whine', null, -d * 1.6)
    }
  }

  /** How often the gun in the hand has been overhauled: up to three rings of brass on it, and each makes it heavier to the ear. */
  const levelOf = (id: WeaponId) => {
      const s = ctx.weapons.slots?.[ctx.weapons.active]
      return s?.id === id ? Math.min(3, s.level ?? 0) : 0
    },
    LOWER = 0.04
  let rings = 0

  // ------------------------------------------------------------ what is heard when
  const on = <K extends keyof Events>(name: K, f: (e: Events[K], m: Mixer) => void) =>
    ctx.bus.on(name, e => {
      if (mix) f(e, mix)
    })
  ctx.bus.on('screen', e => {
    screen = e.screen
    gate()
    run()
    if (e.screen === 'menu') quiet()
  })
  ctx.bus.on('run:start', () => quiet())
  on('weapon:fire', (e, m) => {
    hands.release(m)
    const id = gun(e.weapon),
      quick = 60 / (ctx.weapons.stats?.[e.weapon]?.rpm || 300),
      auto = quick < 0.15
    // Held down, the first shots push hardest. Then crack and push give a little, and what fills the gaps, the action and
    // the room, is only heard in full with the first shot and once the trigger is let go (see frame): the drowned are heard in the gaps.
    if (owedBy !== id) settle(m)
    burst = auto && owedBy === id && m.now - shotAt < quick * 1.6 ? burst + 1 : 0
    shotAt = m.now
    owed = auto ? quick * 1.35 : 0
    owedBy = id
    const lean = Math.min(1, burst / 7)
    // And no two are alike: each one leans a little to the crack or to the body.
    const tilt = rand() * 2 - 1,
      up = (rings = levelOf(e.weapon)),
      deep = 1 - LOWER * up
    // The last quarter of a magazine: less behind each shot, and more of the box and the spring. After the last one the slide or bolt is caught, if it is one that stays open.
    const thin = runsOut(),
      last = rounds() === 0 && !!CUES[`lock.${id}`]
    m.play(`crack.${id}`, null, 1.2 * tilt - 1.8 * lean - 0.8 * up, 1 - LOWER * 0.4 * up)
    m.play(`body.${id}`, null, -0.05 * up - 1.5 * lean - tilt - 1.5 * thin, deep * (1 + 0.03 * thin))
    m.play(`thump.${id}`, null, 0.35 * up + (burst % 3 === 1 ? -3 : 0) - 6 * lean - 2.5 * thin, deep)
    bolt = last
      ? m.play(`lock.${id}`)
      : BY_HAND[id]
        ? null
        : m.play(`action.${id}`, null, (burst ? -8 : 0) + 2.5 * thin)
    caught = racked = false
    tail(m, id, burst ? 11 : 0)
    if (up && !auto) m.play('ring', null, 1.5 * up, 1, 0.07)
    if (e.eject || id === 'sidearm' || id === 'carbine' || id === 'smg' || id === 'lmg')
      cases.fly(id, e.eject ?? e.muzzle, e.dir)
    // The place and the music make room for a shot. The drowned do not: you have to hear them through it.
    const loud = id === 'harpoon' ? 3 : id === 'pump' ? 10 : 7
    m.duck('place', loud, 0.09, 0.22)
    m.duck('music', loud * 0.6, 0.09, 0.25)
  })
  /** Rounds that are left in the gun in hand, and how far it is through its last quarter, 0 .. 1. With less than six there is no such thing. */
  function rounds() {
    return ctx.weapons.slots?.[ctx.weapons.active]?.mag ?? -1
  }
  function runsOut() {
    const n = rounds(),
      full = ctx.weapons.stats?.[ctx.weapons.slots?.[ctx.weapons.active]?.id ?? 'sidearm']?.mag ?? 0
    return n < 0 || full < 6 ? 0 : Math.max(0, 1 - n / (full * 0.25))
  }
  // The lever throws a case. The double only extracts on opening, see hands.ts.
  on('weapon:cycle', (e, m) => {
    const id = gun(e.weapon)
    if (id === 'pump') return
    m.play(`action.${id}`)
    if (e.eject) cases.fly(id, e.eject, ctx.player.look?.(ahead) ?? ahead.set(0, 0, -1))
  })
  /** The bolt that the last shot set going; it got caught; and a hand has torn it back. */
  let bolt: Strip | null = null,
    caught = false,
    racked = false
  on('weapon:jam', (e, m) => {
    const id = gun(e.weapon)
    if (!RACK[id]) return
    // It comes in the step of the shot, so nothing of the healthy bolt has been heard yet.
    if (e.what === 'stops') {
      if (bolt?.name === `action.${id}`) m.stop(bolt, 0.004)
      caught = true
      m.play(`jam.stops.${id}`)
    } else if (e.what === 'racks') {
      racked = true
      m.play(`jam.back.${id}`, null, 0, 1, ctx.rules.perks?.has('quickhands') ? 0 : RACK[id] * (1 - 1 / QUICK))
    }
    // Without a rack it was a reload that cleared it, or a crate, and those have sounds of their own.
    else {
      if (racked) m.play(`jam.home.${id}`)
      caught = racked = false
    }
  })
  /** 0 .. 1 silent: one is close, you cannot see it, and nobody has made a noise for a while. */
  let still = 0
  function tail(m: Mixer, id: string, less: number) {
    const [level, pitch, after, top] = WAKES[id]
    m.play(`tail.${room}`, null, level + KEEPS[room] - less, pitch, after, top)
  }
  let burst = 0,
    shotAt = -9,
    owed = 0,
    owedBy = ''
  /** The trigger is let go, or another gun speaks: now the room answers in full to the last shot, and the action comes to rest. */
  function settle(m: Mixer) {
    if (owed > 0 && burst) {
      tail(m, owedBy, 0)
      if (!caught && !BY_HAND[owedBy]) m.play(`action.${owedBy}`)
    }
    if (owed > 0 && rings) m.play('ring', null, 1.5 * rings)
    owed = 0
  }
  on('weapon:dry', (e, m) => {
    if (!blades.dry(m, e)) m.play(`dry.${gun(e.weapon)}`)
  })
  /** What the ear can tell a floor by. Outside the walls everything is wet. */
  const floorOf = (surface: Surface | undefined, at: THREE.Vector3) =>
    surface === 'water' || crowd!.wet(at)
      ? 'water'
      : surface === 'metal'
        ? 'grate'
        : surface === 'wood'
          ? 'wood'
          : 'stone'
  const ahead = new THREE.Vector3(),
    cases = new Cases(ctx, floorOf, there)
  const blades = new Blades(ctx, there)
  on('weapon:swing', (e, m) => blades.swing(m, e))
  const hands = new Hands(ctx, floorOf, there)
  on('weapon:reload', (e, m) => hands.stage(m, gun(e.weapon), e.stage))
  on('weapon:handle', (e, m) => hands.handle(m, gun(e.weapon), e.what))
  on('weapon:swap', (e, m) => {
    blades.swap(m, e.to)
    hands.release(m)
    racked = false
    m.play('swap')
  })
  // The wall answers after the shot as well, or a miss sounds like nothing at all.
  // The pellets of a shell all land in the same step. With a sound for each surface they meet it was the crumbs one heard, loud and late, like a handful of
  // shot thrown at the wall. So the wall answers once to all of them, with one heavy blow, and what it is made of is only a colour in that.
  let shell = -1
  on('weapon:impact', (e, m) => {
    if (blades.impact(m, e)) return
    if (gun(e.weapon) !== 'pump') {
      struck(e)
      return
    }
    if (shell === ctx.now) return
    shell = ctx.now
    there('slam', e.point, 2, 1, LATE)
    there(`impact.${CUES[`impact.${e.surface}`] ? e.surface : 'concrete'}`, e.point, -3, 0.8, LATE)
  })
  const struck = (e: Events['weapon:impact']) => {
    const up = THROUGH[gun(e.weapon)]
    there(
      `impact.${CUES[`impact.${e.surface}`] ? e.surface : 'concrete'}`,
      e.point,
      up === undefined ? -2.5 : up + 4,
      1,
      up === undefined ? 0 : LATE,
    )
  }
  on('melee', (e, m) => {
    m.play('miss', null, e.hit ? -6 : 0)
    if (e.hit) m.play('melee', null, 0, 1, 0.015)
  })
  on('zombie:hit', (e, m) => {
    const up = THROUGH[e.weapon]
    if (!blades.hit(m, e))
      m.play(e.part === 'head' ? 'head' : 'flesh', e.point, up ?? 0, 1, up === undefined ? 0 : LATE)
    if (e.part === 'leg' && !e.lethal) limps(e.id, e.point, up ?? 0)
  })
  // Whether the leg stays on is only known after the hit: from the next step on it crawls, or it does not.
  const legs = Array.from({ length: 8 }, () => ({ id: -1, x: 0, y: 0, z: 0, up: 0 }))
  let next = 0
  function limps(id: number, at: Place, up: number) {
    const g = crowd!.view(id)?.gait
    if (!g || g === 'crawl') return
    let h = legs[next]
    for (const l of legs) if (l.id === id) h = l
    if (h.id !== id) next = (next + 1) % legs.length
    h.id = id
    h.x = at.x
    h.y = at.y
    h.z = at.z
    h.up = up
  }
  function severed() {
    for (const h of legs) {
      if (h.id < 0) continue
      const v = crowd!.view(h.id)
      h.id = -1
      if (v?.gait === 'crawl' && v.state !== 'dying' && v.state !== 'gone') there('sever', eyes(h), h.up, 1, AFTER)
    }
  }
  on('zombie:die', (e, m) => {
    if (e.by !== 'pickup') {
      const up = e.by === 'gun' ? THROUGH[e.weapon] : undefined,
        late = up === undefined ? 0 : LATE
      m.play('kill', e.point, up ?? 0, 1, late)
      if (e.part === 'head') m.play('headkill', e.point, up ?? 0, 1, late + 0.02)
    }
    if (e.gibbed) {
      const fall = eyes(e.point)
      fall.y = Math.max(ctx.player.position?.y ?? 0, e.point.y - 1) + 0.2
      there('burst', fall)
    } else if (e.part !== 'head') crowd!.say(e.id, 'die', e.point)
  })
  // A dead one goes down in stages: a knee, a hand, the weight of the body, and then what runs out of it.
  on('zombie:land', e => {
    const floor = floorOf(e.surface, e.at),
      at = eyes(e.at, 0.1),
      more = clamp(20 * Math.log10(Math.max(e.speed, 0.1) / LANDS[e.part]), -9, e.part === 'body' ? 0 : 2)
    there(`${e.part === 'body' ? 'flop' : e.part === 'hand' ? 'slap' : 'knee'}.${floor}`, at, more)
    if (e.part === 'body') {
      crowd!.knocked(e.id)
      there('rest', at, 0, 1, 0.16 + rand() * 0.12)
    }
  })
  on('blast', e => blast(e.at, e.radius))
  // The bell carries through the building. The intake of breath comes from the Foreman himself.
  on('foreman:rise', (e, m) => {
    m.play('foreman.rise', eyes(e.at, 1.5))
    m.duck('place', 4, 0.65, 0.55)
    m.duck('music', 4, 0.65, 0.55)
  })
  on('foreman:down', () => feats?.foremanDown())
  // A scream is worth something only while it is rare.
  on('zombie:growl', (e, m) => {
    if (e.mood === 'scream' && e.id === ctx.rules.foreman?.id) there('foreman.rush', e.at)
    // Whatever you are firing, one that goes for you from close by gets through it.
    if (e.mood === 'attack' && m.now > warned && m.distance(e.at) < 4.5) {
      warned = m.now + 0.8
      m.duck('gun', 6, 0.32, 0.2)
    }
    const over = e.mood === 'attack' && m.now - shotAt < 0.2 ? 5 : 0
    // And everything makes room for a scream. One that runs says so even when there is no scream left for it.
    const scream = e.mood === 'scream' && m.now > quietTill
    if (scream) {
      quietTill = m.now + 5
      m.duck('gun', 4, 0.7, 0.3)
      m.duck('music', 5, 0.9, 0.5)
      m.duck('place', 5, 0.9, 0.5)
    }
    crowd!.say(e.id, e.mood === 'scream' && !scream ? (crowd!.runs(e.id) ? 'run' : 'chase') : e.mood, e.at, over)
    if (scream) crowd!.answer(e.id, e.at)
  })
  let quietTill = 0,
    warned = 0
  // Outside there is water on the ground, and on the slip below the edge.
  on('zombie:step', e => crowd!.step(e.id, e.gait, e.at, crowd!.wet(e.at), true))
  on('zombie:spawn', e => {
    there('rise', e.at)
  })
  on('zombie:swing', e => {
    there('swing', eyes(e.at, 1.2), e.hit ? 2 : 0)
  })
  const planks = new Planks(ctx, there, at => mix?.distance(at) ?? 99)
  on('board:break', e => {
    if (e.left > 0) there('board.break', e.at, 0, 0.92 + e.left * 0.025)
    else there('board.last', e.at)
  })
  on('board:fix', (e, m) => {
    m.play('board.fix', e.at, 0, 0.9 + e.left * 0.03)
  })
  // A door with a motor tells its story itself, moment by moment.
  const roller = new Gate(there, (s, over) => mix?.stop(s, over))
  on('door:machine', e => {
    roller.machine(e)
  })
  on('door:open', e => {
    if (!ctx.stations?.machine?.(e.door))
      there(
        /freez|cold/i.test(e.door) ? 'door.freezer' : /net|slip|gate/i.test(e.door) ? 'door.net' : 'door.shutter',
        eyes(e.at, 1),
      )
  })
  on('buy', (e, m) => {
    const delay = e.cost > 0 ? 0.28 : 0
    if (e.cost > 0) m.play('pay', e.at)
    if (e.kind === 'weapon') m.play(e.level ? `overhaul.${Math.min(3, e.level)}` : 'unhook', e.at, 0, 1, delay)
    if (e.kind === 'ammo') m.play('ammo', e.at, 0, 1, delay)
  })
  on('buy:refused', (e, m) => {
    m.play('refused', e.at)
  })
  on('scrip', (e, m) => {
    if (e.amount > 0) m.play(e.reason === 'hit' || e.reason === 'board' ? 'token' : 'tokens')
  })
  ctx.bus.on('moment', e => {
    slow?.moment()
    feats?.worth(e.kind === 'last')
  })
  ctx.bus.on('combo', e => {
    if (!e.over || ctx.player.alive !== false) feats?.row(e.count, !!e.over)
  })
  const crane = new Crane(ctx, there, (s, over) => mix?.stop(s, over))
  ctx.bus.on('buy', e => {
    if (e.kind === 'crate') crane.pay(e.cost)
  })
  on('crate', e => crane.event(e))
  /** How far this tide has come, 0..1: by those that are dead already, and more in later tides. */
  const climb = () =>
    tide
      ? clamp(1 - (ctx.rules.left - 1) / (total = Math.max(total, ctx.rules.left)), 0, 1) *
        (0.55 + 0.45 * clamp(((ctx.rules.tide || 1) - 1) / 8, 0, 1))
      : 0
  on('perk', (e, m) => {
    m.play(e.owned ? 'tin' : 'tin.lost')
  })
  // It hums until somebody has it or it is gone.
  const lures = new Map<number, Strip>(),
    unlure = (id: number) => {
      const s = lures.get(id)
      if (s?.name === 'lure') mix?.stop(s, 0.3)
      lures.delete(id)
    }
  on('pickup:drop', e => {
    there('glint', e.at)
    const s = there('lure', e.at)
    if (s) lures.set(e.id, s)
  })
  ctx.bus.on('pickup:gone', e => unlure(e.id))
  ctx.bus.on('pickup:take', e => {
    unlure(e.id)
    if (e.pickup === 'deadcalm') feats?.calmed()
    mix?.play(`pickup.${e.pickup}`)
  })
  on('player:hurt', (e, m) => {
    // One metre away on the side it came from, so that you know where to turn.
    const x = e.from.x - m.at.x,
      z = e.from.z - m.at.z,
      l = Math.hypot(x, z) || 1
    spot.x = m.at.x + x / l
    spot.y = m.at.y - 0.2
    spot.z = m.at.z + z / l
    m.play('hurt', spot, clamp((e.damage - 34) * 0.12, -6, 3))
    stun = Math.min(1, stun + e.damage / 60)
    m.duck('place', 8, 0.1, 0.4)
    m.duck('music', 5, 0.1, 0.4)
  })
  on('player:down', (e, m) => {
    m.play('down')
    stun = 1
    if (e.revives) m.play('gasp', null, 0, 1, 1.7)
  })
  on('player:step', (e, m) => {
    const s = `boot.${e.surface}`
    m.play(
      CUES[s] ? s : 'boot.concrete',
      null,
      clamp((e.speed - 4.2) * 1.6, -7, 4) - 3 * near() - 4 * still,
      clamp(0.94 + e.speed * 0.015, 0.9, 1.06),
    )
  })
  on('player:land', (e, m) => {
    m.play('land', null, clamp(e.speed * 1.4 - 7, -8, 5))
  })
  // The slow swell for those who want fewer flashes is brightest later: by 0.6 s in the opening shot, by 1.1 s in a run.
  on('lightning', () => {
    const calm = ctx.settings.fewerFlashes
    if (!opening?.strike(calm ? 0.6 : 0)) air?.strike(calm ? 1.1 : 0)
  })
  on('tide:start', (e, m) => {
    tide = true
    total = Math.max(1, e.total)
    air!.fogTo = e.special === 'fog' ? 1 : 0
    left = -1
    const a = air!
    a.hushTo = 0
    a.hush = Math.min(a.hush, 0.9)
    a.dipLamps(0.25)
    dip = 2.8
    a.look()
    m.play('horn', eyes({ x: m.at.x + a.seaward.x * 55, y: 6, z: m.at.z + a.seaward.z * 55 }))
    m.play('motif.rising', null, 0, 1, 3.4)
  })
  on('tide:clear', (e, m) => {
    feats?.tide()
    tide = false
    left = e.slack
    air!.dipLamps(1)
    m.play('release', null, 0, 1, 0.9)
    m.play('buoy', { x: m.at.x + air!.seaward.x * 60, y: 1, z: m.at.z + air!.seaward.z * 60 }, 6, 1, 2.4)
    if (e.next)
      m.play(
        `omen.${e.next}`,
        e.next === 'fog' ? { x: m.at.x + air!.seaward.x * 60, y: 1, z: m.at.z + air!.seaward.z * 60 } : null,
        0,
        1,
        Math.min(4.2, e.slack * 0.3),
      )
    air!.fogTo = e.next === 'fog' ? 0.6 : 0
    if (e.learned && !e.next) lessons!.tell(e.learned, Math.min(4.2, e.slack * 0.3), look)
  })
  on('run:over', (_, m) => {
    lessons?.reset()
    m.play('motif.over', null, 0, 1, 0.9)
    over = 2.5
    tide = false
    air!.dipLamps(0.5)
  })

  function quiet() {
    slow?.reset()
    feats?.reset()
    lessons?.reset()
    opening?.reset()
    crowd?.clear()
    lures.clear()
    burst = owed = 0
    bolt = null
    caught = racked = false
    mix?.stopAll(0.25)
    mix?.unduck()
    blades.reset()
    crane.reset()
    roller.reset()
    planks.reset()
    left = -1
    tide = false
    dip = deaf = hurt = beat = stun = over = still = 0
    if (air) {
      air.hushTo = air.hush = air.fogTo = 0
      air.dipLamps(1)
      air.forget()
      air.look()
    }
  }

  /** 0 when none of them is within 13 m .. 1 at 6 m. What only surrounds you steps back for it. */
  const near = () => clamp((13 - (crowd?.nearest ?? 99)) / 7, 0, 1)

  // ------------------------------------------------------------ every frame
  function frame(dt: number) {
    if (!mix || !crowd || !air || silent()) return
    // While the camera is away for a shot, the ear stays with the player.
    if (ctx.fx.shot) {
      ctx.player.eye(ear)
      ctx.player.look(look).normalize()
      up.set(0, 1, 0)
    } else {
      ctx.camera.matrixWorld.decompose(ear, turn, size)
      look.set(0, 0, -1).applyQuaternion(turn)
      up.set(0, 1, 0).applyQuaternion(turn)
    }
    mix.at.x = ear.x
    mix.at.y = ear.y
    mix.at.z = ear.z
    hear(mix.ac.listener)
    cover.begin(ear)
    mix.tidy()
    const playing = screen === 'play',
      deep = slow!
    deep.frame(dt, ctx.now, ctx.fx.timeScale, playing && ctx.player.alive !== false, tide)
    feats!.frame(deep.shown)
    lessons!.frame()
    const start = opening!
    start.frame(dt, playing ? ctx.fx.shot : null)
    if ((wait -= dt) <= 0 || start.quick > 0) {
      wait = 0.2
      const r = where(ear)
      if (r) room = r
      mix.setRoom(start.storm > 0.5 ? 'slip' : room)
    }
    if (playing) crowd.frame(dt, look)
    else if (over > 0 && (over -= dt) <= 0) crowd.clear(1.5)
    else if (over > 0) crowd.frame(dt, look)
    if (owed > 0 && mix.now - shotAt > owed) settle(mix)
    blades.frame(mix, dt, playing)
    if (playing && (ctx.weapons.motor?.rev ?? 0) > 0.3) shotAt = Math.max(shotAt, mix.now - 1)
    const { health, maxHealth } = ctx.player,
      part = maxHealth > 0 ? clamp(health / maxHealth, 0, 1) : 1,
      want = playing && ctx.player.alive !== false ? clamp((0.55 - part) / 0.45, 0, 1) : 0
    hurt += (want - hurt) * Math.min(1, dt * (want > hurt ? 8 : 1.4))
    deaf = Math.max(0, deaf - dt / 3.6)
    stun = Math.max(0, stun - dt * 1.7)
    // In slow motion one hears it as well, however well one is. The hit comes first.
    const calm = deep.shut === SHUT && playing && ctx.player.alive !== false
    if (hurt > 0.05 || calm) {
      if (calm && !beats) beat = 0.4
      if ((beat -= dt) <= 0) {
        beat = Math.min(lerp(0.98, 0.52, hurt), calm ? 0.8 : 1)
        mix.play('heart', null, Math.max(lerp(-9, 2, hurt), calm ? 1 : -9))
      }
    } else beat = 0
    beats = calm
    const lurks =
      playing && ctx.player.alive !== false && mix.now - shotAt > 2.5 && stun + deaf < 0.05 ? crowd.stalked : 0
    still += (lurks - still) * Math.min(1, dt * (lurks > still ? 1.5 : 7))
    air.frame(dt, {
      playing,
      room,
      tide,
      climb: climb(),
      danger: playing ? crowd.danger : 0,
      hurt,
      alone: playing && tide && ctx.rules.left === 1,
      close: playing ? near() : 0,
      still,
      storm: start.storm,
      dark: start.dark,
      quick: start.quick > 0,
    })
    // The dull ear: low health, a blow, a blast. And slow motion. All four close the same filter, and the worst one wins.
    const shut = Math.max(hurt * 0.72, stun * 0.6, Math.min(1, deaf * 1.25), deep.shut),
      hz = OPEN * Math.pow(380 / OPEN, shut),
      v = 1 - 0.72 * Math.min(1, deaf * 1.2) - 0.12 * hurt
    if (Math.abs(hz - cut) > cut * 0.03) {
      cut = hz
      mix.ear.frequency.setTargetAtTime(hz, mix.now, deep.deep ? 0.03 : 0.05)
    }
    if (Math.abs(v - level) > 0.01) {
      level = v
      mix.outer.gain.setTargetAtTime(v, mix.now, 0.04)
    }
  }
  let beats = false
  const turn = new THREE.Quaternion(),
    size = new THREE.Vector3()
  function hear(l: AudioListener) {
    if (l.positionX) {
      l.positionX.value = ear.x
      l.positionY.value = ear.y
      l.positionZ.value = ear.z
      l.forwardX.value = look.x
      l.forwardY.value = look.y
      l.forwardZ.value = look.z
      l.upX.value = up.x
      l.upY.value = up.y
      l.upZ.value = up.z
    } else {
      l.setPosition(ear.x, ear.y, ear.z)
      l.setOrientation(look.x, look.y, look.z, up.x, up.y, up.z)
    }
  }
  return {
    get mixer() {
      return mix
    },
    get crowd() {
      return crowd
    },
    get air() {
      return air
    },
    bank,
    async init() {
      if (page && !options.card && !phone) bank.start(undefined, tape())
      air?.look()
    },
    reset: quiet,
    step(dt) {
      if (dip > 0 && (dip -= dt) <= 0) air?.dipLamps(0.82)
      if (mix) {
        crane.step(dt)
        planks.step(dt)
        severed()
      }
      // The last three seconds of slack water: the sea draws back, the building listens, and then the horn.
      if (left > 0 && (left -= dt) < 3.2 && air) air.hushTo = 1
    },
    frame,
    wake,
    setVolume(master, tunes, mute) {
      told = true
      volume = master
      music = tunes
      muted = mute
      loudness()
    },
  }
}
