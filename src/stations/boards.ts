import * as THREE from 'three'
import { MAX_BOARDS, STEP, type Ctx, type WindowId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { createBreaking } from './boards/breaking.ts'
import { gapeOf, hangOf } from './boards/loose.ts'
import { draw, settle, undraw } from './boards/motion.ts'
import { Nailing, type Work } from './boards/nailing.ts'
import { createPalm } from './boards/palm.ts'
import { At, BOARDS, keep, nailedUp, type Plank } from './boards/plank.ts'
import { hung, onWall } from './boards/pose.ts'
import { copy, puller, seize, tell, type Grip, type Held } from './boards/reach.ts'
import { Window } from './boards/window.ts'
import { clamp } from './build.ts'
import type { Look } from './materials.ts'
import type { Station } from './place.ts'

export { BOARDS } from './boards/plank.ts'
export type { Grip, Held } from './boards/reach.ts'

export interface Boards extends Station {
  nailed(id: WindowId): number
  press(weight: number): void
  work: Work | null
  grips: readonly Grip[]
  gripOf(id: number): Held | null
}

function hangUp(k: Plank, c: number): void {
  nailedUp(k)
  k.loosenedAt = c
  k.struck = k.seat = 3
  k.gape = gapeOf(k)
  k.hang = hangOf(k)
  k.gapeV = k.hangV = 0
  if (k.i >= c) k.state = At.Off
  hung(k, k.gape, k.hang)
  onWall(k)
  keep(k)
}

function letAllGo(w: Window): void {
  const g = w.hand
  g.on[0] = g.on[1] = 0
  g.plank = g.who = -1
  g.low = false
  copy(w.hand0, g)
  copy(w.grip, g)
  w.strain = w.rattle = w.strain0 = w.rattle0 = 0
}

function keepAll(w: Window): void {
  for (const k of w.planks) keep(k)
  copy(w.hand0, w.hand)
  w.strain0 = w.strain
  w.rattle0 = w.rattle
}

export function createBoards(ctx: Ctx, look: Look, bits: Bits): Boards {
  const windows = new Map<WindowId, Window>(),
    hint = new Map<WindowId, THREE.Vector3>(),
    material = look.own('boards'),
    nailing = new Nailing(ctx, bits, windows, createPalm(material)),
    breaking = createBreaking(ctx, bits)
  for (const s of ctx.world.windows) if (!s.open) windows.set(s.id, new Window(ctx, look, material, s, windows.size))
  const grips = Array.from(windows.values(), w => w.grip),
    want = (w: Window) => clamp(ctx.rules.boards.get(w.spot.id) ?? MAX_BOARDS, 0, MAX_BOARDS)

  function follow(w: Window, c: number) {
    const dir = hint.get(w.spot.id) ?? null
    let queue = 0
    for (const k of w.planks) {
      if (k.i >= c && k.state === At.On) {
        breaking.tear(w, k, dir, c)
        nailing.forget(k)
      } else if (k.i >= c && k.state === At.Hands && k.auto) {
        nailing.drop(k)
        k.body.vel.set(0, 0, 0.6)
        k.body.spin.set(1, 0, 1)
      } else if (k.i < c && k.state === At.Hands && !k.auto) nailing.finish(w, k)
      else if (k.i < c && (k.state === At.Off || k.state === At.Loose))
        nailing.lift(w, k, true, queue++ * BOARDS.stagger)
    }
    hint.delete(w.spot.id)
  }

  ctx.bus.on('board:break', e => {
    if (!windows.has(e.window)) return
    let d = hint.get(e.window)
    if (!d) hint.set(e.window, (d = new THREE.Vector3()))
    d.copy(e.dir)
  })
  return {
    grips,
    get work() {
      return nailing.work
    },
    press: weight => {
      nailing.press(weight)
    },
    nailed: id => windows.get(id)?.count ?? 0,
    gripOf(id) {
      for (const w of windows.values()) if (w.hand.who === id && w.hand.on[0] + w.hand.on[1] > 0) return w.told
      return null
    },
    reset() {
      nailing.reset()
      hint.clear()
      for (const w of windows.values()) {
        const c = want(w)
        letAllGo(w)
        for (const k of w.planks) {
          hangUp(k, c)
          w.write(k)
        }
        w.flush()
      }
    },
    step(dt) {
      nailing.rests(dt)
      for (const w of windows.values()) {
        const c = want(w)
        keepAll(w)
        follow(w, c)
        nailing.byHand(w, c < MAX_BOARDS && nailing.boarding(w) ? w.planks[c] : null)
        nailing.byItself(w, dt)
        const z = puller(ctx, w, c)
        seize(w, z, z ? c - 1 : -1, dt)
        breaking.pull(w, z, c, dt)
        settle(w, dt)
        tell(w, ctx.now)
      }
    },
    frame(t, dt) {
      const a = clamp(1 - (ctx.now - t) / STEP)
      for (const w of windows.values()) draw(w, a, t, dt)
      nailing.place()
      for (const w of windows.values()) undraw(w)
    },
  }
}
