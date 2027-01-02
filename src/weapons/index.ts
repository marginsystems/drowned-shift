import * as THREE from 'three'
import { STEP, type Ctx, type PerkId, type WeaponId, type WeaponStats, type Weapons } from '../contract.ts'
import { isPhone } from '../core/phone.ts'
import type { Body } from '../player/index.ts'
import { clamp, lerp, smooth, toward } from '../player/spring.ts'
import { jump } from '../player/tune.ts'
import { createAction, PAIR as PAIR_SECONDS, type Slot } from './action.ts'
import { ARMS } from './blades.ts'
import * as blocks from './blocks.ts'
import { createBoarding, PUT_AWAY, type Boarding } from './boarding.ts'
import { pullAt } from './cycle.ts'
import { createFlight } from './flight.ts'
import { grain } from './grain.ts'
import { SEAT, TWIN } from './gullscare.ts'
import { HOLDS } from './holds.ts'
import { createKnife } from './knife.ts'
import { createMachete } from './machete.ts'
import { loadModels, type Models } from './models.ts'
import { CUES, MOVES, differ, key, paced, type Now, type Own } from './moves.ts'
import { heft, overhauled, rings } from './overhaul.ts'
import { DRILLED, DRILLS } from './drills.ts'
import { SIZE, createPictures, onBoard } from './pictures.ts'
import { createReach, type Reach } from './reach.ts'
import { assemble, type Model } from './assemble.ts'
import { createRig } from './rig.ts'
import { onScreen } from './screen.ts'
import { createRumble } from './rumble.ts'
import { createSaw } from './saw.ts'
import { createShot } from './shot.ts'
import { createSmoke } from './smoke.ts'
import { KNIFE, TRUST, needsRack, type Gun } from './table.ts'
import { EJECT, RELEASE } from './twinload.ts'
import type { Tool } from './tool.ts'

const QUICK = 1.45
const START: WeaponId = 'sidearm'

export interface Arms extends Weapons {
  zoom: number
  weight: number
  aimed(alpha: number): number
  dispose(): void
}

export function createWeapons(ctx: Ctx): Arms {
  const stats: Record<string, WeaponStats> = {}
  for (const id in ARMS) stats[id] = ARMS[id].stats
  const body = () => ctx.player as Body
  const rig = createRig(ctx, body),
    shot = createShot(ctx),
    blade = createKnife(ctx, shot),
    flight = createFlight(ctx, shot, { harpoon: () => made?.spear() ?? blocks.bolt(), flare: blocks.star }),
    smoke = createSmoke(),
    rumble = createRumble(ctx)

  const saw = createSaw(ctx, shot),
    tools: Record<string, Tool> = {
      cleaver: createMachete(ctx, shot, () => rig.wide, 'cleaver'),
      machete: createMachete(ctx, shot, () => rig.wide),
      saw,
    }
  const models = new Map<WeaponId, Model>(),
    marks = new Map<WeaponId, (level: number) => void>(),
    plain = new Map<WeaponId, THREE.Object3D>(),
    knife = new THREE.Group()
  const origin = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    tip = new THREE.Vector3(),
    port = new THREE.Vector3(),
    side = new THREE.Vector3(),
    hot = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0)
  const perks = new Set<PerkId>(),
    own: Own = { tip: 0, roll: 0, x: 0, y: 0, pace: 0 },
    now: Now = { stage: 'none', part: 0, empty: false, since: 9, mag: 0, interval: 0, cycle: 0, own }

  let made: Models | null = null,
    reach: Reach | null = null,
    move = MOVES.sidearm
  let boarding: Boarding | null = null,
    nailing = false
  let putAway = 0,
    pending: 'fire' | 'reload' | 'melee' | null = null
  let fine: THREE.Texture | null = null

  let tossSeed = 0

  let hauled = 0,
    find: WeaponId | null = null
  const phone = isPhone(),
    loading = new Set<WeaponId>()
  const pictures = createPictures(ctx),
    fineness: Record<string, number> = {}
  let screen = 'loading',
    up = 0,
    upBefore = 0,
    bloom = 0,
    round = 0,
    since = 9,
    busy = false,
    change = 0,
    low = 1,
    drawn = 0,
    tilted = 1,
    held = -9,
    bitten = -9,
    worn = 0,
    wears = '',
    turns = 0,
    fired = 0,
    staged = 'none',
    through = 0

  let out = false,
    pulled = false,
    late = 0,
    swapping = false

  const slot = (): Slot | null => me.slots[me.active] ?? null
  const gun = () => slot()?.gun ?? ARMS[slot()?.id ?? START],
    tool = (): Tool | undefined => tools[slot()?.id ?? START]

  const ready = () => change <= 0 && (blade.time < 0 || blade.time > KNIFE.ready)

  function lowerOpenGun() {
    if (slot()?.id !== 'pump' || !hands.busy || swapping) return
    swapping = true
    change = gun().feel.lower + gun().feel.raise
    hands.hold(change)
  }
  const fill = (s: Slot) => {
    if (s === slot()) lowerOpenGun()
    s.mag = stats[s.id].mag
    s.reserve = stats[s.id].reserve
    s.spent = s.left = s.lot = undefined
    if (s.jam) ctx.bus.emit('weapon:jam', { weapon: s.id, what: 'clears' })
    s.jam = undefined
    if (s === slot()) hands.forget()
  }
  const carried = (id: WeaponId) => me.slots.find(s => s?.id === id) as Slot | undefined
  const full = (id: WeaponId): Slot => ({ id, mag: stats[id].mag, reserve: stats[id].reserve })
  const hands = createAction({
    pair() {
      tossSeed = (Math.imul(tossSeed ^ (tossSeed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0
      return (tossSeed >>> 0) / 4294967296 < 0.35
    },
    shoot() {
      fired++
      shoot()
    },
    dry() {
      ctx.bus.emit('weapon:dry', { weapon: gun().stats.id })
      rig.jolt([0, -0.5, 0.25])
    },
    stage(stage, seconds) {
      const first = stage === 'start' && (hands.stage === 'out' || hands.stage === 'open')
      if (first || stage === 'in') differ(++turns, own, first)
      ctx.bus.emit('weapon:reload', {
        weapon: gun().stats.id,
        stage,
        seconds: seconds / (perks.has('quickhands') ? QUICK : 1),
      })
      if (stage === 'start' || stage === 'done' || (stage === 'rack' && gun().stats.id === 'pump')) return

      const r = gun().feel.reload
      const ready = stage === 'rack' || (stage === 'in' && r.kind === 'mag' && !needsRack(r, hands.empty))
      rig.strike(ready ? 'ready' : stage)
      rumble.hand(ready ? 'ready' : stage)
      body().punch(ready ? 0.009 : stage === 'in' && hands.pair ? 0.004 : 0.002, ready ? 0.0035 : 0)
    },
    cycle() {
      ctx.bus.emit('weapon:cycle', {
        weapon: gun().stats.id,
        eject: rig.seen(port, 'eject') ? shot.ring().copy(port) : undefined,
      })

      if (gun().feel.cycle && !ctx.settings.fewerFlashes)
        body().punch(0.005, -0.007 * (tilted || 1) * lerp(1, 0.4, me.aiming))
    },

    lot() {
      const { jam } = gun().feel
      return jam && fired > TRUST ? Math.floor(ctx.random() * jam.odds) : Infinity
    },
    jam(what) {
      ctx.bus.emit('weapon:jam', { weapon: gun().stats.id, what })
      if (hands.stage === 'back') {
        rig.strike('ready')
        rumble.hand('ready')
        body().punch(0.009, 0.0035)
      }
    },
  })

  const ask = { pull: false, held: false, aim: false, hard: false, ready: false }
  const me: Arms = {
    stats,
    slots: [null, null],
    active: 0,
    aiming: 0,
    spread: 0.02,
    zoom: 1,
    weight: 1,
    get reloading() {
      return hands.done
    },
    get motor() {
      return slot()?.id === 'saw' ? saw.motor : null
    },
    aimed: alpha => smooth(lerp(upBefore, up, alpha)),

    async init() {
      ctx.bus.on('run:start', e => {
        tossSeed = e.seed
      })
      ctx.bus.on('screen', e => {
        screen = e.screen
        const on = e.screen === 'play' || e.screen === 'pause'
        out = rig.root.visible = on
        if (!on) smoke.clear()
        flight.root.visible = on || e.screen === 'over'
        if (!flight.root.visible) flight.glow.intensity = 0
      })
      ctx.scene.add(rig.root, flight.root, flight.glow)
      flight.root.add(smoke.mesh)
      ctx.world.light(smoke.mesh)
      ctx.bus.on('zombie:hit', e => {
        const f = (carried(e.weapon)?.gun ?? ARMS[e.weapon])?.feel
        if (f) bite(f, e.lethal)
      })
      rumble.init()

      const files = Object.create(ctx, { assets: { value: { gltf: pictures.gltf } } }) as Ctx
      const arms = createReach(files, dress),
        initial = phone ? [START] : Object.keys(ARMS)
      const modelsDone = loadModels(
        files,
        initial,
        arms.then(got => (id: string) => !!got && (id === 'knife' || got.knows(id))),
        phone,
      )
      ;[reach, made] = await Promise.all([arms, modelsDone])
      if (reach) rig.use(reach)
      for (const id in ARMS) add(id, made.gun(id))
      knife.name = 'quick knife'
      knife.add(dress(made.knife()))
      knife.visible = false
      rig.root.add(knife)
      reach?.knife(knife)
      flight.warm()
      ctx.bus.on('crate', e => {
        hauled = e.stage === 'move' ? 0 : ctx.now + (e.seconds ?? 5) + 1
        find = e.stage === 'lift' || e.stage === 'roll' ? null : (e.weapon ?? find)
        if (e.weapon) ensure(e.weapon)
      })
      me.reset()
      see()
      await pictures.all()
    },
    reset() {
      const first = ctx.practice ? 'cleaver' : START
      me.slots[0] = full(first)
      me.slots[1] = ctx.practice ? full('pump') : null
      me.active = 0

      if (ctx.practice) {
        ensure(first)
        ensure('pump')
      }
      perks.clear()
      busy = pulled = swapping = false
      turns = fired = tossSeed = 0
      late = 0
      up = upBefore = me.aiming = 0
      since = 9
      change = 0
      low = 1
      nailing = false
      putAway = 0
      pending = null
      boarding?.reset()
      rig.reset()
      blade.reset()
      for (const t in tools) tools[t].reset()
      flight.clear()
      smoke.clear()
      rumble.reset()
      held = bitten = -9
      take()
      rig.show(models.get(first) ?? null)
    },

    give(id) {
      if (!ARMS[id]) return
      ensure(id)
      const has = me.slots.findIndex(s => s?.id === id),
        from = slot()?.id ?? null
      if (has >= 0) {
        fill(me.slots[has]!)
        if (has !== me.active) choose(has)
        else take()
        return
      }
      const free = me.slots.indexOf(null),
        at = free >= 0 ? free : me.active
      me.slots[at] = full(id)
      me.active = at
      ctx.bus.emit('weapon:swap', { from, to: id })
      swapped()
    },
    has: id => me.slots.some(s => s?.id === id),
    refill(id) {
      for (const s of me.slots) if (s && (!id || s.id === id)) fill(s)
    },
    overhaul(id, damage) {
      const s = carried(id)
      if (!s || stats[id].kind === 'melee') return
      s.level = (s.level ?? 0) + 1
      s.gun = overhauled(id, damage, s.level)
      s.fresh = true
    },
    setPerks(next) {
      perks.clear()
      for (const p of next) perks.add(p)
    },
    boarding(hammer, face) {
      if (!reach) return null
      boarding = createBoarding(ctx, rig, reach, hammer, face)
      return boarding.frame
    },
    setBusy(on) {
      if (on === busy) return
      busy = on
      if (on) {
        putAway = 0
        pending = null
        nailing = ctx.rules?.prompt?.kind === 'board'
        lowerOpenGun()
        hands.cancel()
        blade.reset()
      } else {
        if (nailing && boarding && body().alive && !body().away) {
          putAway = PUT_AWAY
          select()
          remember()
        }
        hands.hold(gun().feel.raise * 0.6 + putAway)
        nailing = false
      }
    },
    model: id => (plain.get(id) ?? plain.get(START) ?? new THREE.Group()).clone(true),

    step(dt) {
      const { input } = ctx,
        b = body(),
        can = b.alive && !b.away
      rumble.step()
      since += dt
      upBefore = up
      change = Math.max(0, change - dt)
      putAway = Math.max(0, putAway - dt)
      if (!can) pending = null
      if (can && !busy) {
        select()
        if (putAway || pending) remember()
      }
      const free = can && !busy && putAway <= 0
      const hard = free && (pending === 'melee' || input.pressed('melee'))
      if (free) {
        if ((pending === 'reload' || input.pressed('reload')) && !tool()) hands.start(ready())
        if (input.pressed('aim')) hands.hurry()
        if (!tool() && hard && blade.start(b)) {
          hands.cancel()
          hands.hold(KNIFE.ready)
        }
      }
      if (b.alive) blade.step(dt, b)
      const g = gun(),
        cuts = tool(),
        pull = free && (pending === 'fire' || input.pressed('fire'))
      if (free) pending = null
      pulled = input.held('fire') && (pulled || b.away) && !pull
      if (pull) b.steady(0.35)
      if (cuts) {
        ask.pull = pull
        ask.held = free && !pulled && input.held('fire')
        ask.aim = free && input.held('aim')
        ask.hard = hard
        ask.ready = free && change <= 0 && b.down <= 0
        if (ask.aim) b.steady(0.1)
        cuts.step(dt, b, ask, g, slot()!)
      } else
        hands.step(dt, pull, can && !pulled && input.held('fire'), free && ready(), perks.has('quickhands') ? QUICK : 1)
      handle()
      flight.step(dt)

      late = b.sprinting ? Math.min(g.feel.wake, late + dt) : Math.max(0, late - dt)
      const aim = !cuts && free && !hands.busy && change <= 0 && blade.time < 0 && b.down <= 0 && input.held('aim')
      if (aim) b.steady(0.1)
      if (!b.away) up = toward(up, aim && late <= 0 ? 1 : 0, dt / (aim ? g.feel.aim : g.feel.aim * 0.8))
      me.aiming = smooth(up)
      me.zoom = g.feel.zoom
      me.weight = g.feel.weight

      bloom = Math.max(0, bloom - g.feel.bloomBack * dt * (since < 60 / g.stats.rpm + 0.02 ? 0.25 : 1))
      if (since > g.feel.calm) round = 0
      me.spread = cone()
    },

    frame(real, alpha) {
      const at = ctx.now + alpha * STEP,
        dt = clamp(at - drawn, 0, 0.1)
      drawn = at
      see()
      pictures.frame()
      if (screen === 'loading' || screen === 'menu') return
      flight.frame(at, alpha)
      if (!out) return

      rig.root.visible = smoke.mesh.visible = !ctx.fx.shot
      const g = gun(),
        next = models.get(g.stats.id) ?? null,
        cutting = blade.time >= 0

      const lowering = change > g.feel.raise
      if (swapping && !lowering) {
        smoke.cool()
        rig.show(next)
        low = 1
        swapping = false
      }
      if (worn !== (slot()?.level ?? 0) || wears !== g.stats.id) {
        worn = slot()?.level ?? 0
        wears = g.stats.id
        marks.get(wears)?.(worn)
      }
      const mine = slot()
      if (mine?.fresh && rig.model === next && low < 0.3) {
        mine.fresh = false
        rig.admire()
      }
      const away = busy || !body().alive || rig.model !== next || lowering,
        cuts = tool()

      low = toward(
        low,
        away || (cutting && blade.time < KNIFE.ready) ? 1 : 0,
        dt / (away ? g.feel.lower : cutting ? 0.1 : g.feel.raise),
      )
      if (boarding) low = boarding.lower(dt, busy && ctx.rules?.prompt?.kind === 'board', low)

      now.since = rig.since + alpha * STEP

      const stow = g.stats.id === 'pump' && (away || (cutting && blade.time < KNIFE.ready))
      if (rig.model === next && !lowering && !stow) {
        now.spent = hands.spent
        now.pair = hands.pair
        now.stage = hands.stage
        now.part = progress()
        now.aimed = me.aimed(alpha)
        now.level = slot()?.level ?? 0
        now.empty = hands.empty
        now.resumed = hands.resumed
        now.calm = ctx.settings.fewerFlashes
        now.lit = flight.glow.intensity > 0
        now.mag = hands.loadingMag
        now.jam = !!slot()?.jam
        now.interval = 60 / g.stats.rpm
        now.held = g.stats.auto ? now.interval * 1.35 : 0.07
        now.cycle = now.calm ? (g.feel.cycle ?? 0) : pullAt(g.stats.id, g.feel.cycle)
        move = (reach?.knows(g.stats.id) ? DRILLS : MOVES)[g.stats.id] ?? MOVES.sidearm
      } else if (rig.model?.root.name === 'pump') {
        const r = ARMS.pump.feel.reload,
          elapsed = dt * (perks.has('quickhands') ? QUICK : 1)
        if (r.kind === 'single') {
          if (now.stage === 'open' && now.part >= EJECT) now.part = Math.min(1, now.part + elapsed / r.open)
          if (now.stage === 'each' && now.part > RELEASE && now.part < SEAT) {
            const step = elapsed / (now.pair ? PAIR_SECONDS : r.each)

            now.part += Math.min(step, (SEAT - now.part) * (1 - Math.exp(-14 * step)))
          }
        }
      }

      if (!ctx.settings.gore) for (const id in tools) tools[id].clearBlood()
      if (rig.model === next && !lowering && cuts) {
        cuts.frame(dt, at, next)
        move = cuts.move
      }
      cut(alpha)
      if (boarding?.active) knife.visible = false
      now.cutting = knife.visible
      rig.frame(dt, dt > 0 ? real : 0, me.aimed(alpha), smooth(low), now, move)
      if (me.motor?.on && dt > 0) smoke.shot(dt * (0.5 + 1.6 * me.motor.rev))
      smoke.frame(dt, rig.seen(hot, cuts ? 'eject' : 'muzzle') ? hot : null, ctx.camera.position, me.aiming)
    },
    dispose() {
      pictures.dispose()
    },
  }

  function progress() {
    const id = slot()?.id
    return id === 'sidearm' || (id === 'pump' && hands.stage === 'each') ? hands.part : paced(hands.part, own)
  }

  function handle() {
    const { stage } = hands,
      part = stage === 'none' ? 0 : progress(),
      before = stage === staged && part >= through ? through : 0
    staged = stage
    through = part
    if (stage === 'none') return
    const id = gun().stats.id,
      proud = (slot()?.level ?? 0) > 0
    for (const c of (reach?.knows(id) ? DRILLED : CUES)[id] ?? [])
      if (
        c.stage === stage &&
        before < c.at &&
        part >= c.at &&
        (c.bare === undefined || c.bare === hands.empty) &&
        (!c.own || proud)
      ) {
        if (id === 'pump' && c.what === 'drop') {
          const s = slot()
          if (!s?.spent) continue
          s.spent = 0
        }

        if (id === 'pump' && c.what === 'throw') {
          rig.strike('ready')
          rumble.hand('ready')
          body().punch(0.009, 0.0035)
        }
        ctx.bus.emit('weapon:handle', { weapon: id, what: c.what })
      }
  }

  function take() {
    hands.take(gun(), slot())
    tool()?.take()
    bloom = 0
    round = 0
  }
  function swapped() {
    take()
    blade.reset()
    swapping = true
    change = gun().feel.lower + gun().feel.raise
    hands.hold(change)
  }
  function select() {
    if (ctx.input.pressed('swap')) choose(1 - me.active)
    if (ctx.input.pressed('slot1')) choose(0)
    if (ctx.input.pressed('slot2')) choose(1)
  }
  function remember() {
    if (ctx.input.pressed('reload')) pending = 'reload'
    if (ctx.input.pressed('fire')) pending = 'fire'
    if (ctx.input.pressed('melee')) pending = 'melee'
  }
  function choose(at: number) {
    const to = me.slots[at],
      from = slot()
    if (!to || at === me.active) return
    pending = null
    me.active = at
    ctx.bus.emit('weapon:swap', { from: from?.id ?? null, to: to.id })
    swapped()
  }

  function cone() {
    const g = gun(),
      b = body(),
      still = 1 - me.aiming
    return (
      (lerp(g.stats.spread, g.stats.aimSpread, me.aiming) +
        bloom * lerp(1, 0.35, me.aiming) +
        Math.min(b.pace, 1.6) * Math.min(g.stats.spread, 0.03) * 0.7 * still +
        (b.grounded ? 0 : 0.03 * lerp(1, 0.5, me.aiming))) *
      lerp(1, 0.75, b.crouch)
    )
  }

  function shoot() {
    const g = gun(),
      { stats: s, feel: f } = g,
      b = body()
    b.eye(origin)
    b.look(dir)

    const kicks = ctx.settings.fewerFlashes ? 0 : 1,
      heavy = heft(slot()!.level)
    if (s.id === 'pump') {
      round = slot()!.mag ? 0 : 1
      const m = models.get(s.id)
      if (m && m.muzzle !== m.root) m.muzzle.position.x = round ? TWIN.half : -TWIN.half
    }
    const [pitch, yaw] = f.pattern[round],
      calm = lerp(1, 0.8, me.aiming) * lerp(1, 0.85, b.crouch) * kicks,
      up = s.recoil.pitch * pitch * calm,
      turn = s.recoil.yaw * yaw * calm
    round = round + 1 < f.pattern.length ? round + 1 : f.loop

    rig.kick(s.recoil.yaw * yaw, me.aiming, slot()!.mag === 0, heavy)

    const near = (lerp(heavy, 0.6, me.aiming) / heavy) * rig.share * kicks,
      blow = f.punch * near
    if (rig.seen(tip, 'muzzle'))
      tip
        .sub(origin)
        .applyAxisAngle(side.setFromMatrixColumn(ctx.camera.matrixWorld, 0), up * 0.8 * jump(ctx))
        .applyAxisAngle(UP, turn * 0.8 * jump(ctx))
    else tip.copy(dir).multiplyScalar(0.5)

    const far = tip.dot(dir)
    tip
      .addScaledVector(dir, -far)
      .multiplyScalar(1 - blow * 0.8 * jump(ctx))
      .addScaledVector(dir, far)
      .add(origin)
    ctx.bus.emit('weapon:fire', {
      weapon: s.id,
      origin: shot.ring().copy(origin),
      dir: shot.ring().copy(dir),
      muzzle: shot.ring().copy(tip),
      eject: s.id !== 'pump' && !f.cycle && !f.flight && rig.seen(port, 'eject') ? shot.ring().copy(port) : undefined,
    })
    if (f.flight) flight.launch(g, origin, dir, cone(), tip, me.aiming)
    else shot.fire(g, origin, dir, cone())

    if (kicks) {
      b.kick(up, turn, f.settle.hold, f.settle.rate, blow * 46)
      b.shake(f.shake * near, 0.12)
      b.punch(blow, f.tilt * near * (tilted = s.auto ? -tilted : Math.sign(yaw)))
    }
    b.steady(0.3)
    smoke.shot(f.heat)
    bloom = Math.min(f.bloomMax, bloom + f.bloom)
    since = 0
    me.spread = cone()
  }

  function bite(f: Gun['feel'], lethal: boolean) {
    const kill = lethal && ctx.now - held > 0.25,
      hold = kill ? f.bite.kill : f.bite.hold
    if (kill) held = ctx.now
    if (hold > 0) ctx.fx.hitStop(hold)
    if (!ctx.settings.fewerFlashes && ctx.now - bitten > 0.05) {
      bitten = ctx.now
      body().punch(f.bite.punch * (lethal ? 1.6 : 1), 0)
    }
  }

  function cut(alpha: number) {
    const t = blade.time < 0 ? -1 : blade.time + alpha * STEP
    knife.visible = t >= 0 && blade.time < KNIFE.ready
    if (!knife.visible) return
    const side = blade.side,
      went = blade.struck,
      stuck = went >= 0 && t > went,
      out = stuck ? Math.max(0, t - went - KNIFE.stick) / (KNIFE.all - went - KNIFE.stick) : 0
    const at = stuck ? went + Math.min(t - went, KNIFE.stick) * 0.12 : t,
      back = smooth(out)
    const x =
        lerp(
          key(at, [0, 0.3], [KNIFE.hit * 0.75, 0.13], [KNIFE.hit, 0], [KNIFE.hit * 1.35, -0.1], [KNIFE.all, -0.42]),
          0.2,
          back,
        ) * side,
      reach = key(at, [0, 0], [KNIFE.hit, 1], [KNIFE.hit * 1.8, 0.85], [KNIFE.all, 0]) * (1 - back)
    knife.position.set(x, -0.3 + reach * 0.21 - Math.abs(x) * 0.12, -0.24 - reach * 0.4)
    knife.rotation.set(
      0.25 - reach * 0.1,
      side * lerp(key(at, [0, -1.15], [KNIFE.hit, 0.35], [KNIFE.all, 1.35]), -0.5, back),
      lerp(key(at, [0, 0.5], [KNIFE.hit, 1.15], [KNIFE.all, 1.5]), 0.7, back),
    )
    const steel = knife.getObjectByName('body')
    if (steel) {
      steel.rotation.z = side > 0 ? Math.PI : 0
      steel.position.y = side > 0 ? -0.004 : 0
    }

    const to = blade.at
    if (!to) return
    aside.copy(to).applyMatrix4(ctx.camera.matrixWorldInverse)
    if (aside.z > -0.2) return
    const wide = rig.wide,
      home = key(at, [0, 0], [KNIFE.hit * 0.8, 1]) * (1 - back)
    turn.set(
      clamp(Math.atan2(aside.y / wide, -aside.z) + 0.08, -0.85, 0.4) * home,
      clamp(-Math.atan2(aside.x / wide, -aside.z) - 0.074 * side, -0.7, 0.7) * home,
      0,
      'YXZ',
    )
    knife.position.applyEuler(turn)
    knife.quaternion.premultiply(turned.setFromEuler(turn))
  }

  function see() {
    const [a, b] = me.slots,
      hand = slot()?.id
    for (const id in ARMS) {
      let size: number = SIZE.far
      if (id === hand || (rig.model && rig.model === models.get(id))) size = SIZE.hands
      else if (a?.id === id || b?.id === id) size = SIZE.slot
      else {
        for (const w of ctx.world.wallWeapons)
          if (w.weapon === id) size = onBoard(ctx.camera.position.distanceTo(w.position), fineness[id] ?? 0)
        if (ctx.now < hauled)
          size = Math.max(size, find === id ? SIZE.slot : !find && stats[id].crateOdds > 0 ? SIZE.crane : 0)
      }
      pictures.want(id, (fineness[id] = size))
    }

    pictures.want('arms', SIZE.hands)
    pictures.want('knife', ctx.now < hauled && blade.time < 0 ? SIZE.crane : SIZE.slot)
    if (!reach) pictures.want('hands', SIZE.crane)
  }
  function ensure(id: WeaponId) {
    if (!phone || !made || made.loaded(id) || loading.has(id)) return
    loading.add(id)
    void made
      .load(id)
      .then(root => {
        if (!root) return
        const old = models.get(id),
          active = rig.model === (old ?? null) && slot()?.id === id
        add(id, root)
        old?.root.removeFromParent()
        if (active) {
          rig.show(models.get(id) ?? null)
          wears = ''
        }
        see()
      })
      .finally(() => {
        loading.delete(id)
      })
  }
  function add(id: WeaponId, root: THREE.Object3D) {
    if (reach?.knows(id)) for (const name of ['left', 'right', 'pinch']) root.getObjectByName(name)?.removeFromParent()
    const bare = root.clone(true)
    for (const name of ['left', 'right', 'pinch', 'tie', 'cut']) bare.getObjectByName(name)?.removeFromParent()

    if (id !== 'flare') bare.getObjectByName('shell')?.removeFromParent()
    plain.set(id, made?.board(id) ?? bare)
    tools[id]?.build?.(root)
    marks.set(id, rings(id, root))
    const m = assemble(dress(root), HOLDS[id] ?? HOLDS.sidearm)
    tools[id]?.dress?.(root)
    m.root.visible = false
    rig.arm.add(m.root)
    models.set(id, m)
    if (reach?.knows(id)) reach.add(id, m)
  }

  function dress(root: THREE.Object3D) {
    const own = new Map<THREE.Material, THREE.Material>(),
      mine = (from: THREE.Material) => {
        let to = own.get(from)
        if (!to) own.set(from, (to = from.clone()))
        return to
      }
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      o.receiveShadow = true
      o.castShadow = false
      const mesh = o as THREE.Mesh
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(mine) : mine(mesh.material)
    })
    ctx.world.light(root)

    for (const mat of own.values())
      onScreen(
        mat,
        ctx.renderer.capabilities.reversedDepthBuffer,
        mat instanceof THREE.MeshStandardMaterial && mat.map && mat.normalMap && !/^(glove|oilskin|arms)/.test(mat.name)
          ? (fine ??= grain())
          : null,
        mat instanceof THREE.MeshStandardMaterial ? rig.contact : undefined,
      )
    ctx.fx.soil?.(root)
    return root
  }
  return me
}

const aside = new THREE.Vector3(),
  turn = new THREE.Euler(),
  turned = new THREE.Quaternion()
