import * as THREE from 'three'
import { STEP, type Bus, type Ctx, type Fx } from '../contract.ts'
import { createDice } from '../core/random.ts'
import { createAir } from './air.ts'
import { markSheet, particleSheet } from './atlas.ts'
import { createBlood } from './blood.ts'
import { createBrine } from './brine.ts'
import { createDebris } from './debris.ts'
import { createBlasts } from './events/blasts.ts'
import { createBursts } from './events/bursts.ts'
import { createCases } from './events/cases.ts'
import { createChance } from './events/chance.ts'
import { createDrips } from './events/drips.ts'
import { createFittings } from './events/fittings.ts'
import { createHurt } from './events/hurt.ts'
import { createImpacts } from './events/impacts.ts'
import { createKills } from './events/kills.ts'
import { createLamps } from './events/lamps.ts'
import { createMuzzle } from './events/muzzle.ts'
import { createPlace } from './events/place.ts'
import { createTempo } from './events/tempo.ts'
import { createFilm, FILM, FILM_TIME } from './film.ts'
import { createFocus, FOCUS } from './focus.ts'
import { createFog } from './fog.ts'
import { createFrame, createLook } from './frame.ts'
import { createLoan } from './loan.ts'
import { createMarks } from './marks.ts'
import { createMoments } from './moments.ts'
import { createOpening } from './opening.ts'
import { createPace, keen, ratio } from './pace.ts'
import { createParticles } from './particles.ts'
import { createSoil } from './soil.ts'
import { createSplash } from './splash.ts'
import { createTaste } from './taste.ts'

export interface CoreFx extends Fx {
  readonly target: THREE.WebGLRenderTarget
  ratio(width: number, height: number, dense: number): number
  readonly wish: Ctx['quality'] | null
  open(): number
  film(dt: number, pressed: boolean): void
  away(on: boolean): void
  prepare(): void
  blink(): void
  seen(): THREE.WebGLRenderTarget
  dispose(): void
}

const SEED = 99

const PIECES = { brass: 48, shell: 16, plank: 36, gib: 40, bone: 14, stone: 40 }

export const VEIL = 0.92

export function createFx(ctx: Ctx, points?: number): CoreFx {
  const dice = createDice(SEED),
    chance = createChance(() => dice.random()),
    now = () => ctx.now
  const frame = createFrame(ctx.renderer, chance.random),
    look = createLook(),
    particles = createParticles(particleSheet(), 1400, now),
    marks = createMarks(markSheet(), 700, now),
    onCases = { value: new THREE.Color() },
    debris = createDebris(PIECES, onCases),
    air = createAir(420),
    fog = createFog(),
    soil = createSoil()
  const blood = createBlood(ctx, particles, marks, chance.random),
    splash = createSplash(ctx, particles, marks, chance.random),
    brine = createBrine(ctx, particles, chance.random)
  const pace = createPace(ctx.quality === 'low', points),
    moments = createMoments(),
    loan = createLoan(ctx.camera),
    film = createFilm(ctx, loan),
    opening = createOpening(ctx, loan),
    focus = createFocus(ctx),
    taste = createTaste(ctx)
  const bursts = createBursts(ctx, particles, chance),
    lamps = createLamps(ctx, particles, film),
    drips = createDrips(ctx, look, chance),
    tempo = createTempo(ctx, moments),
    muzzle = createMuzzle(ctx, particles, chance, bursts, lamps),
    eject = createCases(ctx, debris, chance),
    impacts = createImpacts(ctx, marks, debris, chance, bursts),
    blasts = createBlasts(ctx, { particles, marks, chance, bursts, lamps, drips, look }),
    kills = createKills(ctx, { blood, debris, soil, spatter: frame.spatter, chance, bursts, drips, tempo }),
    hurt = createHurt(ctx, look, frame.spatter, drips),
    fittings = createFittings(debris, chance, bursts),
    place = createPlace(ctx, { particles, onCases, chance, bursts, lamps, drips, fog })
  let real = 0,
    playing = false,
    menu = false,
    paused = false,
    auto = true,
    sharpen = 0,
    lit = false

  function cut() {
    loan.back()
    if (opening.shot) frame.blink()
    opening.stop()
    if (film.stop()) moments.stop()
    fx.shot = null
  }

  function listen() {
    const on: Bus['on'] = (name, answer) => ctx.bus.on(name, answer)
    brine.listen()
    on('weapon:fire', e => {
      muzzle.fire(e)
      eject(e.weapon, e.eject)
    })
    on('weapon:cycle', e => eject(e.weapon, e.eject))
    on('weapon:impact', e => {
      impacts.hit(e.point, e.normal, e.surface, e.weapon)
      if (e.weapon === 'pump') muzzle.pellet(e.point)
    })
    on('blast', e => blasts.boom(e.at, e.radius))
    on('zombie:hit', e => {
      blood.hit(e)
      splash.hit(e.id)
    })
    on('foreman:down', () => {
      if (ctx.settings.cinematic && !ctx.settings.fewerFlashes) tempo.hitStop(0.085)
    })
    on('zombie:die', e => kills.die(e))
    on('zombie:land', e => {
      splash.land(e)
      film.land(e)
    })
    on('zombie:growl', e => place.growl(e.at))
    on('board:break', e => fittings.breakBoard(e))
    on('board:fix', e => fittings.fixBoard(e))
    on('door:open', e => fittings.openDoor(e))
    on('crate', e => fittings.moveCrate(e))
    on('player:hurt', e => {
      cut()
      hurt.blow(e)
    })
    on('player:down', e => {
      if (e.revives) {
        look.wash.set(0.5, 0.75, 0.8, 0.75)
        tempo.revive()
      }
      taste.stop()
    })
    on('pickup:take', e => {
      if (e.pickup === 'deadcalm') look.wash.set(0.65, 0.95, 1.1, 0.8)
    })
    on('perk', e => {
      if (e.owned) taste.ask(e.perk)
    })
    on('tide:start', e => place.tide(e.tide))
    on('moment', e => {
      if (!ctx.settings.cinematic || !moments.start(e.kind)) return
      tempo.moment()
      film.ask(e)
      focus.ask(e)
      kills.beads(e)
    })
    on('run:over', () => tempo.end())
    on('screen', e => {
      cut()
      playing = e.screen === 'play'
      menu = e.screen === 'menu'
      paused = e.screen === 'pause'
      if (menu) tempo.menu()
    })
    on('graphics:restored', () => {
      frame.blink()
      frame.spatter.lost()
    })
  }

  function aim(dt: number) {
    look.rush = film.rush
    look.focus = film.focus || opening.focus
    look.lift = film.dark ? film.focus : 0

    focus.frame(dt, fx.shot ? 0 : moments.depth)
    look.spot = focus.spot
    look.pale = FOCUS.pale * moments.depth

    const distance = film.distance || focus.distance,
      strength = ctx.settings.fewerFlashes ? 0 : film.distance ? 1 : focus.visibility,
      ease = 1 - Math.exp(-dt * 8)
    if (distance > 0) look.subject.x += (distance - look.subject.x) * ease
    look.subject.y += (strength - look.subject.y) * ease
  }

  function float(time: number) {
    const { uniforms } = air
    uniforms.time.value = time
    ctx.camera.getWorldPosition(uniforms.eye.value)
    uniforms.light.value.copy(place.air)
    uniforms.amount.value = place.sea ? 0.5 : 0.75
    if (place.sea) uniforms.wind.value.set(0.35, -0.12, 0.2)
    else uniforms.wind.value.set(0.04, -0.015, 0.02)
  }

  const fx: CoreFx = {
    target: frame.target,
    seen: () => frame.seen(),
    prepare: () => frame.spatter.prepare(),
    blink: () => frame.blink(),
    timeScale: 1,
    shot: null,
    hitStop: seconds => tempo.hitStop(seconds),
    takeStop: () => tempo.takeStop(),
    soil: root => soil.dress(root),
    film(dt, pressed) {
      if (playing && film.frame(dt, pressed)) {
        moments.stretch(FILM_TIME.hold, FILM.wait + film.shot!.seconds - FILM_TIME.early - FILM_TIME.hold)
        particles.veil.value.set(0, ctx.now)
      }
      if (fx.shot && !film.shot) moments.stop()
      opening.frame(dt, pressed)
      if (opening.cut()) frame.blink()
      fx.shot = opening.shot ?? film.shot
    },
    away(on) {
      if (on) {
        film.put()
        opening.put()
      } else loan.back()
    },
    open() {
      const seconds = opening.begin()
      fx.shot = opening.shot
      return seconds
    },
    init: () =>
      new Promise(done => {
        ctx.scene.add(particles.mesh, marks.mesh, debris.group, air.points, lamps.muzzle, lamps.blast)
        ctx.world.light(debris.group)
        listen()
        done()
      }),
    reset() {
      particles.clear()
      marks.clear()
      debris.clear()
      loan.back()
      film.stop()
      opening.stop()
      fx.shot = null
      moments.reset()
      tempo.reset()
      fx.timeScale = 1
      taste.stop()
      blood.reset()
      splash.reset()
      brine.reset()
      impacts.reset()
      blasts.reset()
      lamps.reset()
      place.reset()
      hurt.reset()
      drips.reset()
      frame.spatter.reset()
      soil.reset()
      fog.reset()
      frame.blink()
      look.wash.w = look.fade = 0
      dice.seed(SEED)
    },
    step(dt) {
      debris.step(dt, ctx.world)
      fog.step(dt, ctx.rules)
      place.light(dt)
      brine.step(dt)
      place.step(dt)
      blasts.step(dt)
    },
    frame(dt, alpha) {
      real += dt
      if (!lit && ctx.world.glows) {
        lit = true
        particles.lamps(ctx.world.glows)
      }
      const time = ctx.now < 0 ? ctx.now : Math.max(0, ctx.now - STEP + alpha * STEP),
        shown = playing ? ctx.now + alpha * STEP * Math.min(1, (1 - fx.timeScale) * 2) : time
      particles.show(shown)
      marks.time.value = shown
      if (film.focus > 0) particles.veil.value.x = (VEIL * film.focus) / FILM.focus
      debris.frame(alpha)
      lamps.frame(playing ? shown : ctx.now, real, blasts.fire)
      fx.timeScale = tempo.frame(dt, playing)

      aim(dt)
      look.eye = !fx.shot
      look.gore = ctx.settings.gore
      frame.spatter.frame(dt, ctx.camera.aspect)
      soil.frame(playing ? dt : 0, place.sea ? 0.8 : 0, look.gore)
      hurt.frame(dt, playing, tempo.over, !!fx.shot)
      look.wash.w = Math.max(0, look.wash.w - dt * 1.5 * (0.3 + look.wash.w))
      taste.frame(look.wash)
      drips.frame(playing ? dt : 0)
      float(time)

      if ((playing || menu) && dt > 0 && ctx.settings.quality === 'auto') pace.frame(dt * 1000, playing)
    },
    render(dt) {
      const mist = ctx.scene.fog instanceof THREE.FogExp2 ? ctx.scene.fog : null
      frame.keen = ctx.settings.fewerFlashes ? 0 : sharpen
      if (mist) fog.put(mist, place.air)
      try {
        frame.render(ctx.scene, ctx.camera, look, real, paused ? 0 : dt, ctx.world.glows)
      } finally {
        if (mist) fog.back(mist)
      }
    },
    ratio(width, height, dense) {
      const now = ctx.settings.quality === 'auto'
      pace.fit(width, height, dense)
      if (now && !auto) pace.set(ctx.quality === 'low')
      auto = now
      const drawn = now ? pace.ratio : ratio(ctx.quality === 'low', dense)
      sharpen = keen(drawn / dense)
      return drawn
    },
    get wish() {
      return ctx.settings.quality === 'auto' ? pace.wish : null
    },
    resize() {
      frame.resize(ctx.quality)
      air.uniforms.tall.value = frame.target.height
    },
    dispose() {
      frame.dispose()
    },
  }

  ctx.bus.on('quality', e => {
    if ((e.quality === 'low') !== pace.low) pace.set(e.quality === 'low')
  })
  return fx
}
