// What the player fights with: two slots, the trigger, the cone of fire and the gun on screen.
// table.ts has the numbers, action.ts the trigger and the reload, shot.ts what a shot hits, rig.ts how the gun moves.
import * as THREE from 'three'
import type { Ctx, PerkId, WeaponId, WeaponStats, Weapons } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { clamp, ease, lerp, smooth, toward } from '../player/spring.ts'
import { createAction, type Slot } from './action.ts'
import * as blocks from './blocks.ts'
import { createRig, onScreen, pose, type Model } from './rig.ts'
import { createShot } from './shot.ts'
import { GUNS } from './table.ts'

/** Quick Hands: 45% faster. */
const QUICK = 1.45
const START: WeaponId = 'sidearm'

/** What src/player needs to know as well. */
export interface Arms extends Weapons { zoom: number }

export function createWeapons(ctx: Ctx): Arms {
  const stats: Record<string, WeaponStats> = {}
  for (const id in GUNS) stats[id] = GUNS[id].stats
  const body = () => ctx.player as Body
  const rig = createRig(ctx, body), shot = createShot(ctx), models = new Map<WeaponId, Model>(), plain = new Map<WeaponId, THREE.Object3D>(), extra = pose()
  const origin = new THREE.Vector3(), dir = new THREE.Vector3(), tip = new THREE.Vector3()
  const perks = new Set<PerkId>()
  let screen = 'loading', up = 0, upBefore = 0, bloom = 0, round = 0, since = 9, busy = false, change = 0, leaving: Model | null = null, open = 0

  const gun = () => GUNS[me.slots[me.active]?.id ?? START]
  const hands = createAction({
    shoot: () => shoot(),
    dry: () => ctx.bus.emit('weapon:dry', { weapon: gun().stats.id }),
    stage(stage, seconds) {
      const rate = perks.has('quickhands') ? QUICK : 1
      ctx.bus.emit('weapon:reload', { weapon: gun().stats.id, stage, seconds: seconds / rate })
      if (stage === 'in') rig.jolt(-0.25, 0.9, 0.5); else if (stage === 'out') rig.jolt(0.1, -0.5, -0.3); else if (stage === 'rack') rig.jolt(0.35, 0.6)
    },
  })

  const me: Arms = {
    stats, slots: [null, null], active: 0, aiming: 0, spread: 0.02, zoom: 1,
    get reloading() { return hands.done },

    async init() {
      ctx.bus.on('screen', e => { screen = e.screen; rig.root.visible = e.screen === 'play' || e.screen === 'pause' })
      ctx.scene.add(rig.root)
      add('sidearm', blocks.sidearm())
      me.reset()
    },
    reset() {
      me.slots[0] = full(START); me.slots[1] = null; me.active = 0
      perks.clear(); busy = false; up = upBefore = me.aiming = 0; bloom = 0; round = 0; since = 9; leaving = null; change = 0
      rig.reset(); take()
    },

    // Fills an empty slot, else replaces the gun in hand. Two of the same would be no use: one that is owned already is filled up instead.
    give(id) {
      if (!GUNS[id]) return
      const own = me.slots.findIndex(s => s?.id === id), from = me.slots[me.active]?.id ?? null
      if (own >= 0) { me.slots[own] = full(id); if (own !== me.active) choose(own); else take(); return }
      const free = me.slots.indexOf(null), at = free >= 0 ? free : me.active
      me.slots[at] = full(id); me.active = at
      ctx.bus.emit('weapon:swap', { from, to: id }); swapped()
    },
    has: id => me.slots.some(s => s?.id === id),
    refill(id) { for (const s of me.slots) if (s && (!id || s.id === id)) { s.mag = stats[s.id].mag; s.reserve = stats[s.id].reserve; if (s === slot()) hands.cancel() } },
    setPerks(now) { perks.clear(); for (const p of now) perks.add(p) },
    setBusy(on) { if (on === busy) return; busy = on; if (on) hands.cancel(); else hands.hold(gun().feel.raise * 0.6) },
    model(id) {
      return (plain.get(id) ?? plain.get(START) ?? new THREE.Group()).clone(true)
    },

    step(dt) {
      const { input } = ctx, b = body(), can = b.alive
      since += dt; upBefore = up; change = Math.max(0, change - dt)
      if (can && !busy) {
        if (input.pressed('swap')) choose(1 - me.active)
        if (input.pressed('slot1')) choose(0)
        if (input.pressed('slot2')) choose(1)
        if (input.pressed('reload')) hands.start()
      }
      const g = gun(), pull = can && !busy && input.pressed('fire')
      if (pull) b.steady(0.35)
      hands.step(dt, pull, can && input.held('fire'), can && !busy && change <= 0, perks.has('quickhands') ? QUICK : 1)

      const aim = can && !busy && !hands.busy && input.held('aim')
      if (aim) b.steady(0.1)
      up = toward(up, aim ? 1 : 0, dt / (aim ? g.feel.aim : g.feel.aim * 0.8))
      me.aiming = smooth(up); me.zoom = g.feel.zoom

      bloom = Math.max(0, bloom - g.feel.bloomBack * dt * (since < 60 / g.stats.rpm + 0.02 ? 0.25 : 1))
      if (since > g.feel.calm) round = 0
      me.spread = cone()
    },

    frame(dt, alpha) {
      if (screen === 'loading' || !rig.root.visible) return
      const live = screen === 'play' ? dt : 0, aimed = smooth(lerp(upBefore, up, alpha)), m = rig.model
      if (leaving && change <= gun().feel.raise) { leaving = null; rig.show(models.get(gun().stats.id) ?? models.get(START)!) }
      moves(live)
      rig.frame(live, aimed, busy || change > 0 && leaving ? 1 : change > 0 ? change / gun().feel.raise * 0.5 : 0, extra)
      if (m?.parts.slide) { open = ease(open, hands.stage === 'rack' ? Math.sin(hands.part * Math.PI) : slot()?.mag === 0 ? 1 : since < 0.045 ? 1 : 0, 60, live); m.parts.slide.position.z = open * 0.032 }
    },
  }

  const full = (id: WeaponId): Slot => ({ id, mag: stats[id].mag, reserve: stats[id].reserve })
  const slot = () => me.slots[me.active]
  /** The gun in `active` is in hand from now on. */
  function take() { hands.take(gun(), slot()); bloom = 0; round = 0; if (!leaving) rig.show(models.get(gun().stats.id) ?? models.get(START)!) }
  function swapped() { leaving = rig.model; take(); change = gun().feel.lower + gun().feel.raise; hands.hold(change) }
  function choose(at: number) {
    const to = me.slots[at], from = slot()
    if (!to || at === me.active) return
    me.active = at
    ctx.bus.emit('weapon:swap', { from: from?.id ?? null, to: to.id }); swapped()
  }

  function cone() {
    const g = gun(), b = body(), still = 1 - me.aiming
    return (lerp(g.stats.spread, g.stats.aimSpread, me.aiming) + bloom * lerp(1, 0.35, me.aiming)
      + Math.min(b.pace, 1.6) * g.stats.spread * 0.7 * still + (b.grounded ? 0 : 0.03 * lerp(1, 0.5, me.aiming))) * lerp(1, 0.75, b.crouch)
  }

  function shoot() {
    const g = gun(), { stats: s, feel: f } = g, b = body()
    b.eye(origin); b.look(dir)
    if (!rig.muzzle(tip)) tip.copy(origin).addScaledVector(dir, 0.5)
    ctx.bus.emit('weapon:fire', { weapon: s.id, origin: shot.ring().copy(origin), dir: shot.ring().copy(dir), muzzle: shot.ring().copy(tip) })
    shot.fire(g, origin, dir, cone())

    const [pitch, yaw] = f.pattern[round], calm = lerp(1, 0.8, me.aiming) * lerp(1, 0.85, b.crouch)
    round = round + 1 < f.pattern.length ? round + 1 : f.loop
    b.kick(s.recoil.pitch * pitch * calm, s.recoil.yaw * yaw * calm); b.shake(f.shake, 0.12); b.steady(0.3)
    rig.kick(s.recoil.yaw * yaw, me.aiming)
    bloom = Math.min(f.bloomMax, bloom + f.bloom); since = 0
    me.spread = cone()
  }

  /** The reload as it looks: the gun tips over, the magazine drops out and a new one comes up. */
  function moves(dt: number) {
    const st = hands.stage, p = smooth(hands.part), m = rig.model
    let tip = 0, drop = 0
    if (st === 'out') { tip = p; drop = clamp(p * 1.4 - 0.4, 0, 1) } else if (st === 'in') { tip = 1; drop = 1 - smooth(hands.part * 1.6 - 0.6) } else if (st === 'rack') tip = 0.55; else if (st === 'end') tip = (hands.empty ? 0.55 : 1) * (1 - p)
    extra.rz = ease(extra.rz, tip * 0.42, 18, dt); extra.rx = ease(extra.rx, tip * 0.26, 18, dt); extra.y = ease(extra.y, tip * 0.035, 18, dt); extra.x = ease(extra.x, tip * -0.035, 18, dt)
    if (m?.parts.mag) { m.parts.mag.position.set(0, -drop * 0.24, drop * 0.05); m.parts.left.position.set(-drop * 0.02, -drop * 0.24, drop * 0.05) }
  }

  function add(id: WeaponId, m: Model) {
    const bare = m.root.clone(true)
    for (const name of ['hand', 'left']) bare.getObjectByName(name)?.removeFromParent()
    plain.set(id, bare); models.set(id, m)
    // Its own materials: the same gun also hangs on the wall and lies in the crate, where nothing may be bent.
    const own = new Map<THREE.Material, THREE.Material>(), mine = (from: THREE.Material) => { let to = own.get(from); if (!to) own.set(from, to = from.clone()); return to }
    m.root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false
      o.material = Array.isArray(o.material) ? o.material.map(mine) : mine(o.material)
    })
    ctx.world.light(m.root)
    for (const mat of own.values()) onScreen(mat, ctx.renderer.capabilities.reversedDepthBuffer)
  }
  return me
}
