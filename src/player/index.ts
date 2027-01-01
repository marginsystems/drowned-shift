// The body the player looks out of: walking, falling, health and the camera.
//
// Position moves in steps of 1/60 s and is drawn between the last two. Look does not wait for a step: it goes straight into yaw
// and pitch on the frame it arrives, so that aiming has no lag on a fast screen.
import * as THREE from 'three'
import { STEP, type Ctx, type PerkId, type Player, type Surface } from '../contract.ts'
import type { Arms } from '../weapons/index.ts'
import { createHelp } from './help.ts'
import { Spring, clamp, ease, lerp, smooth, toward } from './spring.ts'
import { TUNE as T, jump } from './tune.ts'

/** What src/weapons needs to know as well. Both folders have one owner; everybody else uses Player. */
export interface Body extends Player {
  grounded: boolean
  sprinting: boolean
  /** 0 standing .. 1 crouched. */
  crouch: number
  /** 0..1, what is left of the sprint. */
  breath: number
  /** Steps walked: a foot lands at every whole number. And the same between two steps of the clock, for everything that swings with the stride. */
  stride: number
  strideDrawn: number
  /** 0 standing still .. 1 walking .. about 1.5 sprinting, softened. */
  pace: number
  /** Radians turned since the last drawn frame, for the sway of the gun. */
  turned: { yaw: number; pitch: number }
  /** Metres per second gained since the last drawn frame, along the view and to its right, for what trails behind the body. */
  surge: { along: number; side: number }
  /** Seconds left on the floor with Second Wind. */
  down: number
  /** The camera is somewhere else for a shot, or came back within this step: no press counts, and nothing turns the view. */
  away: boolean
  /** Not sprinting for a moment: a shot, a knife, an aimed gun. */
  steady(seconds: number): void
  /** The aim hangs for `hold` seconds and comes back by `rate`. A shot also drives the shoulder back at `drive` metres per second. */
  kick(pitch: number, yaw: number, hold?: number, rate?: number, drive?: number): void
  /** A blow to the eye that turns nothing: the picture jumps closer by this share and tilts by so many radians, and is back within a tenth of a second. */
  punch(closer: number, tilt: number): void
  /** Goes at this speed for so many seconds, for the lunge of the knife. */
  dash(x: number, z: number, seconds: number): void
}

/** How long the view takes to begin its way back after a shot. */
const SOFT = 0.08

export function createPlayer(ctx: Ctx): Body {
  const position = new THREE.Vector3(),
    before = new THREE.Vector3(),
    velocity = new THREE.Vector3()
  const wish = new THREE.Vector3(),
    delta = new THREE.Vector3(),
    part = new THREE.Vector3(),
    from = new THREE.Vector3(),
    flat = new THREE.Vector3(),
    up = new THREE.Vector3()
  const perks = new Set<PerkId>()
  let screen = 'loading'
  let ground: Surface = 'concrete',
    offGround = 0,
    wantJump = 9,
    jumped = false,
    sinceHurt = 99,
    calm = 0,
    grace = 0,
    resting = false
  let crouched = false,
    crouchBefore = 0,
    strideBefore = 0,
    lift = 0,
    liftBefore = 0,
    dead = 0
  // The weight of the head: it trails the legs. How much of a sprint the eye shows, and the speed at the end of the last step.
  const carry = new Spring(2.6, 0.5)
  let rush = 0,
    hadX = 0,
    hadZ = 0
  // The slide starts moving immediately. The shoulder takes the weight one step later.
  const shoulder = new Spring(4.2, 1)
  let shoulderBefore = 0
  // Aim: where the kick wants the view, and how much of it is on screen.
  const aim = { pitch: 0, yaw: 0, still: 0, hold: 0.12, rate: 9.5 },
    aimBefore = { pitch: 0, yaw: 0 },
    shown = { pitch: 0, yaw: 0 }
  // Only for the eye, never for the aim.
  const dip = new Spring(3.2, 0.62),
    roll = new Spring(2.6, 0.55),
    nod = new Spring(3.4, 0.5),
    tilt = new Spring(7, 0.55),
    lean = new Spring(2.4, 1)
  const shakes = { amount: 0, left: 0, long: 1, t: 0 }
  const dashing = { x: 0, z: 0, left: 0 },
    help = createHelp(ctx),
    pull = { yaw: 0, pitch: 0 }
  let fov = 0,
    drawn = 0,
    closer = 0,
    shot = false

  const body: Body = {
    position,
    velocity,
    yaw: 0,
    pitch: 0,
    health: T.health,
    maxHealth: T.health,
    alive: true,
    radius: T.radius,
    grounded: true,
    sprinting: false,
    crouch: 0,
    breath: 1,
    stride: 0,
    strideDrawn: 0,
    pace: 0,
    turned: { yaw: 0, pitch: 0 },
    surge: { along: 0, side: 0 },
    down: 0,
    away: false,

    async init() {
      ctx.bus.on('screen', e => {
        screen = e.screen
      })
      body.reset()
    },

    reset() {
      position.copy(ctx.world.start.position)
      before.copy(position)
      velocity.set(0, 0, 0)
      body.yaw = ctx.world.start.yaw
      body.pitch = 0
      perks.clear()
      body.maxHealth = T.health
      body.health = T.health
      body.alive = true
      body.down = 0
      body.grounded = true
      body.sprinting = false
      body.crouch = crouchBefore = 0
      body.breath = 1
      body.stride = strideBefore = body.strideDrawn = 0.5
      body.pace = 0
      carry.rest()
      shoulder.rest()
      shoulderBefore = rush = hadX = hadZ = body.surge.along = body.surge.side = 0
      crouched = false
      offGround = 0
      wantJump = 9
      jumped = false
      sinceHurt = 99
      calm = grace = 0
      resting = false
      lift = liftBefore = 0
      dead = 0
      aim.pitch = aim.yaw = aimBefore.pitch = aimBefore.yaw = shown.pitch = shown.yaw = pull.yaw = pull.pitch = 0
      aim.still = 9
      body.away = shot = false
      for (const s of [dip, roll, nod, tilt, lean]) s.rest()
      closer = shakes.left = shakes.amount = dashing.left = 0
      help.reset()
    },

    eye(out) {
      return out.copy(position).setY(position.y + eyeHeight(body.crouch))
    },
    look(out) {
      return direction(out, body.yaw + aim.yaw, body.pitch + aim.pitch)
    },

    hurt(damage, at) {
      if (!body.alive || body.down > 0 || grace > 0 || damage <= 0) return
      body.health = Math.max(0, body.health - damage)
      sinceHurt = 0
      // The view is knocked away from where the blow came from.
      flat.subVectors(position, at).setY(0)
      if (flat.lengthSq() > 1e-6) flat.normalize()
      else flat.set(0, 0, 1)
      const right = flat.x * Math.cos(body.yaw) - flat.z * Math.sin(body.yaw),
        ahead = -flat.x * Math.sin(body.yaw) - flat.z * Math.cos(body.yaw),
        hard = clamp(damage / 34, 0.4, 1.6) * ctx.settings.shake
      roll.v += -right * 0.9 * hard
      nod.v += (-0.55 + ahead * -0.35) * hard
      velocity.addScaledVector(flat, 1.1)
      ctx.bus.emit('player:hurt', { damage, health: body.health, from: at })
      if (body.health > 0) return
      if (perks.has('secondwind')) {
        body.down = T.downFor
        ctx.bus.emit('player:down', { revives: true })
      } else {
        body.alive = false
        ctx.bus.emit('player:down', { revives: false })
      }
    },
    heal(amount) {
      if (body.alive) body.health = Math.min(body.maxHealth, body.health + amount)
    },

    setPerks(now) {
      const was = perks.has('ironbelly')
      perks.clear()
      for (const p of now) perks.add(p)
      const is = perks.has('ironbelly')
      body.maxHealth = is ? T.ironbelly : T.health
      if (is && !was) body.health = body.maxHealth
      body.health = Math.min(body.health, body.maxHealth)
    },

    // Half of the kick is on screen in the very frame of the shot, the rest follows within three.
    kick(pitch, yaw, hold = 0.12, rate = 9.5, drive = 0) {
      const k = jump(ctx)
      if (k && !ctx.settings.fewerFlashes) shoulder.v += drive
      aim.pitch += pitch * k
      aim.yaw += yaw * k
      aimBefore.pitch += pitch * k
      aimBefore.yaw += yaw * k
      aim.still = 0
      aim.hold = hold
      aim.rate = rate
      shown.pitch += pitch * k * 0.5
      shown.yaw += yaw * k * 0.5
    },
    shake(amount, seconds) {
      const left = shakes.left > 0 ? (shakes.amount * shakes.left) / shakes.long : 0
      if (amount < left) return
      shakes.amount = amount
      shakes.left = shakes.long = Math.max(seconds, 0.02)
    },
    punch(by, turn) {
      const k = jump(ctx)
      closer = Math.min(T.punchMost, closer + by * k)
      tilt.x += turn * k * 0.4
      tilt.v += turn * k * 45
    },
    steady(seconds) {
      calm = Math.max(calm, seconds)
    },
    dash(x, z, seconds) {
      dashing.x = x
      dashing.z = z
      dashing.left = seconds
    },

    step(dt) {
      before.copy(position)
      crouchBefore = body.crouch
      strideBefore = body.stride
      liftBefore = lift
      const now = !!ctx.fx.shot
      body.away = now || shot
      shot = now
      turn()
      assist(dt)
      settleAim(dt)
      shoulderBefore = shoulder.x
      if (ctx.settings.fewerFlashes || !ctx.settings.shake) {
        shoulderBefore = 0
        shoulder.rest()
      } else shoulder.step(dt)
      if (!body.alive) dead += dt
      heal(dt)
      walk(dt)
    },

    frame(_dt, alpha) {
      if (screen === 'play') turn()
      if (screen === 'loading') return
      // Everything the camera does by itself goes by the clock of the simulation: it holds its breath with a hit stop and in the pause.
      const at = ctx.now + alpha * STEP,
        passed = clamp(at - drawn, 0, 0.1)
      drawn = at
      draw(passed, alpha)
    },
  }

  const eyeHeight = (crouch: number) => {
    const h = lerp(T.eyeTall, T.eyeShort, smooth(crouch))
    if (body.down > 0) return lerp(0.5, h, smooth(1 - body.down / 0.7) * +(body.down < 0.7))
    return body.alive ? h : lerp(h, 0.24, smooth(dead / 0.75))
  }

  // Pulling down against the climb of a gun uses the climb up first. Otherwise the view would dive when the kick recovers.
  function turn() {
    const l = ctx.input.takeLook()
    if (!l.yaw && !l.pitch) return
    if (!body.alive || body.away || ctx.fx.shot) return
    const slow = help.slow
    let yaw = l.yaw * slow,
      pitch = l.pitch * slow
    body.turned.yaw += yaw
    body.turned.pitch += pitch
    if (pitch * aim.pitch < 0) {
      const eat = Math.sign(pitch) * Math.min(Math.abs(pitch), Math.abs(aim.pitch))
      aim.pitch += eat
      aimBefore.pitch += eat
      shown.pitch += eat
      pitch -= eat
    }
    if (yaw * aim.yaw < 0) {
      const eat = Math.sign(yaw) * Math.min(Math.abs(yaw), Math.abs(aim.yaw))
      aim.yaw += eat
      aimBefore.yaw += eat
      shown.yaw += eat
      yaw -= eat
    }
    body.yaw += yaw
    body.pitch = clamp(body.pitch + pitch, -T.pitchMax, T.pitchMax)
  }
  function assist(dt: number) {
    pull.yaw = pull.pitch = 0
    if (body.away) help.reset()
    else help.step(dt, pull)
    body.yaw += pull.yaw
    body.pitch = clamp(body.pitch + pull.pitch, -T.pitchMax, T.pitchMax)
  }
  function settleAim(dt: number) {
    aim.still += dt
    aimBefore.pitch = aim.pitch
    aimBefore.yaw = aim.yaw
    // It lets go softly: from almost still to its full rate within SOFT seconds, most of them before the end of the hold.
    const rate = lerp(1.5, aim.rate, smooth((aim.still - aim.hold) / SOFT + 0.6))
    aim.pitch = ease(aim.pitch, 0, rate, dt)
    aim.yaw = ease(aim.yaw, 0, rate, dt)
    aim.pitch = Math.min(aim.pitch, T.pitchMax - body.pitch)
  }

  // Full again regenWait + regenTime after the last hit, however much was gone.
  function heal(dt: number) {
    sinceHurt += dt
    grace = Math.max(0, grace - dt)
    if (body.down > 0) {
      body.down -= dt
      if (body.down <= 0) {
        body.down = 0
        body.health = body.maxHealth
        grace = T.graceFor
        ctx.zombies.blast(position, 3.2, 30, 'secondwind')
      }
      return
    }
    if (body.alive && sinceHurt > T.regenWait && body.health < body.maxHealth) {
      const left = T.regenWait + T.regenTime - (sinceHurt - dt)
      body.health =
        left <= dt
          ? body.maxHealth
          : Math.min(body.maxHealth, body.health + ((body.maxHealth - body.health) * dt) / left)
    }
  }

  function walk(dt: number) {
    const { input } = ctx,
      can = body.alive && body.down <= 0 && !body.away,
      goes = can || (body.down > 0 && !body.away),
      sea = perks.has('sealegs')
    let x = goes ? input.move.x : 0,
      y = goes ? input.move.y : 0
    const much = Math.hypot(x, y)
    if (much > 1) {
      x /= much
      y /= much
    }
    calm = Math.max(0, calm - dt)

    // Crouch is held. Standing up waits until there is room for the head.
    if (!body.away) crouched = can && (input.held('crouch') || (crouched && !room()))
    body.crouch = toward(body.crouch, crouched ? 1 : 0, dt / T.crouchTime)

    // Sprint: forward only, until out of breath, then not again before some of it is back.
    if (body.breath <= 0) resting = true
    else if (body.breath > T.sprintLow || !input.held('sprint')) resting = false
    body.sprinting =
      can &&
      input.held('sprint') &&
      y > 0.5 &&
      !crouched &&
      !resting &&
      calm <= 0 &&
      ctx.weapons.aiming < 0.4 &&
      !input.held('aim')
    body.breath = clamp(
      body.breath + (body.sprinting ? -dt / (sea ? T.seaLegsFor : T.sprintFor) : dt / T.sprintBack),
      0,
      1,
    )

    let top = body.sprinting ? T.sprint * (sea ? T.seaLegsSpeed : 1) : lerp(T.walk, T.crouch, smooth(body.crouch))
    if (y < 0) top *= T.back
    if (!body.sprinting) top = lerp(top, Math.min(top, T.aim), ctx.weapons.aiming)
    if (body.down > 0) top = T.down
    top *= (ctx.weapons as Partial<Arms>).weight ?? 1
    const sin = Math.sin(body.yaw),
      cos = Math.cos(body.yaw)
    wish.set((x * cos - y * sin) * top, 0, (-x * sin - y * cos) * top)

    // Speed goes to the wanted one along a straight line, so that a turn does not swing wide.
    const more = wish.lengthSq() > 0.01,
      gathers = body.sprinting && velocity.x * wish.x + velocity.z * wish.z > T.walk * top
    const rate = body.grounded ? (more ? (gathers ? T.gather : T.ground) : T.stop) : more ? T.air : 0
    flat.set(wish.x - velocity.x, 0, wish.z - velocity.z)
    const gap = flat.length(),
      by = rate * dt
    if (gap > by && gap > 0) flat.multiplyScalar(by / gap)
    if (body.grounded || more) {
      velocity.x += flat.x
      velocity.z += flat.z
    }
    if (dashing.left > 0) {
      const last = dashing.left <= dt
      dashing.left -= dt
      velocity.x = dashing.x * (last ? 0.2 : 1)
      velocity.z = dashing.z * (last ? 0.2 : 1)
    }

    wantJump = can && input.pressed('jump') ? 0 : wantJump + dt
    offGround = body.grounded ? 0 : offGround + dt
    if (can && wantJump <= T.early && !jumped && offGround <= T.coyote && room()) {
      velocity.y = T.jump
      jumped = true
      body.grounded = false
      wantJump = 9
      offGround = 9
    } else if (body.grounded) velocity.y = 0
    if (!body.grounded) velocity.y = Math.max(velocity.y - T.gravity * dt, -T.fall)

    travel(dt)

    const speed = Math.hypot(velocity.x, velocity.z)
    body.pace = ease(body.pace, body.grounded ? speed / T.walk : 0, 9, dt)
    if (body.grounded && speed > 0.4) {
      const had = Math.floor(body.stride)
      body.stride += (speed * dt) / (body.sprinting ? T.strideSprint : crouched ? T.strideCrouch : T.strideWalk)
      if (Math.floor(body.stride) > had) ctx.bus.emit('player:step', { at: position, surface: ground, speed })
    }
    // What was gained in this step: no more than legs can do, so that a wall or a lunge is not a blow to the neck, and little at the pace of a walk.
    const gainX = velocity.x - hadX,
      gainZ = velocity.z - hadZ,
      hard = clamp(Math.max(speed, Math.hypot(hadX, hadZ)) / T.sprint, 0.25, 1),
      along = clamp(-gainX * sin - gainZ * cos, -1, 1) * hard
    hadX = velocity.x
    hadZ = velocity.z
    body.surge.along += along
    body.surge.side += clamp(gainX * cos - gainZ * sin, -1, 1) * hard
    carry.v -= along * T.carry
    lift = ease(lift, 0, 16, dt)
    if (Math.abs(lift) < 1e-4) lift = 0
  }

  // Is there room to stand up, over the whole width of the body?
  function room() {
    if (body.crouch < 0.05) return true
    up.copy(position)
    const rise = T.tall - lerp(T.tall, T.short, body.crouch)
    for (let i = 0; i < 4; i++)
      if (ctx.world.move(up, part.set(0, rise / 4, 0), T.radius, T.tall - rise).hitHead) return false
    return true
  }

  // In pieces shorter than half the body, so that no speed carries it through a wall.
  function travel(dt: number) {
    const height = lerp(T.tall, T.short, body.crouch),
      was = body.grounded,
      falling = velocity.y
    delta.copy(velocity).multiplyScalar(dt)
    const far = delta.length(),
      pieces = Math.max(1, Math.ceil(far / (T.radius * 0.5)))
    let on: Surface | null = null,
      wall = false,
      head = false
    from.copy(position)
    for (let i = 0; i < pieces; i++) {
      part.copy(delta).multiplyScalar(1 / pieces)
      const fromX = position.x,
        fromY = position.y,
        fromZ = position.z,
        want = Math.hypot(part.x, part.z)
      let r = ctx.world.move(position, part, T.radius, height)
      on = r.ground
      wall ||= r.hitWall
      head ||= r.hitHead
      // Stopped by something low: try again from a step higher and come down on it.
      if (r.hitWall && was && want > 1e-5 && Math.hypot(position.x - fromX, position.z - fromZ) < want * 0.95) {
        up.set(fromX, fromY, fromZ)
        ctx.world.move(up, part.set(0, T.step, 0), T.radius, height)
        const rose = up.y - fromY
        ctx.world.move(up, part.set(delta.x / pieces, 0, delta.z / pieces), T.radius, height)
        const got = Math.hypot(up.x - fromX, up.z - fromZ),
          had = Math.hypot(position.x - fromX, position.z - fromZ)
        r = ctx.world.move(up, part.set(0, -rose - 0.02, 0), T.radius, height)
        if (got > had + 1e-4 && r.ground && up.y > fromY + 0.01) {
          position.copy(up)
          on = r.ground
          lift -= up.y - fromY
        }
      }
    }
    // Walking down a step or a ramp: stay on it rather than fall for a few frames.
    if (was && !jumped && !on) {
      up.copy(position)
      const r = ctx.world.move(up, part.set(0, -T.stick, 0), T.radius, height)
      if (r.ground) {
        if (position.y - up.y > 0.03) lift += position.y - up.y
        position.copy(up)
        on = r.ground
      }
    }
    if (on && velocity.y <= 0) {
      ground = on
      if (!was) {
        const hit = -falling
        if (hit > 1.5) {
          dip.v -= Math.min(hit * T.land + hit * hit * T.landHard, T.landMost)
          ctx.bus.emit('player:land', { speed: hit })
        }
      }
      body.grounded = true
      jumped = false
      velocity.y = 0
    } else body.grounded = false
    if (head && velocity.y > 0) velocity.y = 0
    // What a wall took away is gone, so that nothing is stored up against it.
    if (wall && dt > 0) {
      const gx = (position.x - from.x) / dt,
        gz = (position.z - from.z) / dt
      if (Math.abs(gx) < Math.abs(velocity.x)) velocity.x = gx
      if (Math.abs(gz) < Math.abs(velocity.z)) velocity.z = gz
    }
  }

  function draw(dt: number, alpha: number) {
    // All of it between two steps, also how far the sights are up: in slow motion there are three pictures or more to a step.
    const cam = ctx.camera,
      k = ctx.settings.shake,
      arms = ctx.weapons as Partial<Arms> & typeof ctx.weapons,
      aiming = arms.aimed?.(alpha) ?? arms.aiming
    shown.pitch = ease(shown.pitch, lerp(aimBefore.pitch, aim.pitch, alpha), 55, dt)
    shown.yaw = ease(shown.yaw, lerp(aimBefore.yaw, aim.yaw, alpha), 55, dt)
    dip.step(dt)
    roll.step(dt)
    nod.step(dt)
    tilt.step(dt)
    closer = ease(closer, 0, 15, dt)
    const stride = (body.strideDrawn = lerp(strideBefore, body.stride, alpha)),
      phase = stride * Math.PI
    const side = velocity.x * Math.cos(body.yaw) - velocity.z * Math.sin(body.yaw)
    lean.step(dt, -clamp(side / T.walk, -1, 1) * 0.011 * k)
    rush = ease(rush, body.sprinting ? 1 : 0, 9, dt)
    const ahead = carry.step(dt, body.sprinting ? T.sprintLean : 0) * k * (1 - 0.85 * aiming)
    // A few millimetres of the stride: enough to feel feet, not enough to read as shaking. The eye is lowest when a foot lands.
    const bob = body.pace * (1 - 0.75 * aiming) * k
    const eye =
      eyeHeight(lerp(crouchBefore, body.crouch, alpha)) +
      lerp(liftBefore, lift, alpha) +
      (dip.x - Math.abs(ahead) * 0.55) * k +
      Math.abs(Math.sin(phase)) * (0.011 + 0.004 * rush) * bob
    cam.position.lerpVectors(before, position, alpha)
    cam.position.y += eye
    const sway = Math.sin(phase) * 0.0055 * bob
    cam.position.x += Math.cos(body.yaw) * sway - Math.sin(body.yaw) * ahead
    cam.position.z -= Math.sin(body.yaw) * sway + Math.cos(body.yaw) * ahead

    let sp = 0,
      sy = 0,
      sr = 0
    if (shakes.left > 0) {
      shakes.left -= dt
      shakes.t += dt
      const a = shakes.amount * k * smooth(shakes.left / shakes.long),
        t = shakes.t
      sp = a * (Math.sin(t * 61) * 0.6 + Math.sin(t * 37 + 2) * 0.4) * 0.5
      sy = a * (Math.sin(t * 53 + 1) * 0.6 + Math.sin(t * 29 + 4) * 0.4) * 0.5
      sr = a * (Math.sin(t * 43 + 3) * 0.7 + Math.sin(t * 71) * 0.3)
    }
    const fallen = body.alive ? 0 : smooth(dead / 0.75),
      floor = body.down > 0 ? smooth(Math.min((T.downFor - body.down) / 0.35, body.down / 0.7)) : 0
    cam.rotation.order = 'YXZ'
    cam.rotation.set(
      clamp(
        body.pitch -
          pull.pitch * (1 - alpha) +
          shown.pitch +
          nod.x * 0.12 +
          sp +
          dip.x * 0.03 * k -
          ahead * 0.1 +
          Math.cos(phase * 2) * 0.0007 * bob,
        -1.56,
        1.56,
      ),
      body.yaw - pull.yaw * (1 - alpha) + shown.yaw + sy,
      lean.x + roll.x * 0.12 + tilt.x + sr + Math.sin(phase) * 0.0012 * bob + fallen * 1.2 + floor * 0.35,
    )

    // Move along the optical axis so the target stays in the middle. Leave the
    // player's eye, movement and ray origin alone even during sustained fire.
    if (!ctx.settings.fewerFlashes)
      cam.translateZ(k * Math.min(T.recoilTravel, lerp(shoulderBefore, shoulder.x, alpha)))
    const zoom = arms.zoom ?? 1,
      run = body.sprinting ? 1.045 : 1
    fov = ease(fov || ctx.settings.fov, ctx.settings.fov * run, 8, dt)
    const now = THREE.MathUtils.radToDeg(
      2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(fov) / 2) / lerp(1, zoom, aiming)) * (1 - closer)),
    )
    if (Math.abs(cam.fov - now) > 1e-3) {
      cam.fov = now
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
  }
  return body
}

export function direction(out: THREE.Vector3, yaw: number, pitch: number) {
  const c = Math.cos(pitch)
  return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c)
}
