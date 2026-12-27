// Everything in the world that a player uses. rules decides, this part shows it: it reads ctx.rules, listens to the bus
// and never takes scrip or gives a weapon. What is on screen always follows from rules, the events only add the movement.
import { STEP, type Ctx, type DoorId, type Spot, type Stations } from '../contract.ts'
import { createBits, type Bits } from './bits.ts'
import { createBoards, type Boards } from './boards.ts'
import { createCrane, type Crane } from './crane.ts'
import { createDoors, type Doors } from './doors.ts'
import { createHands, type Hands } from './hands.ts'
import { createLockers, type Lockers } from './lockers.ts'
import { createLook, type Look } from './materials.ts'
import { createPickups, type Pickups } from './pickups.ts'
import { loan, type Station } from './place.ts'
import { createWall } from './wall.ts'

export interface AllStations extends Stations { boards: Boards; doors: Doors; crane: Crane | null; lockers: Lockers; pickups: Pickups; hands: Hands; look: Look; bits: Bits }

export function createStations(ctx: Ctx): AllStations {
  const look = createLook(ctx)
  let all: Station[] = [], last = 0
  const it = {} as AllStations
  // The spots belong to the world and the models to the weapons, and all parts load at the same time.
  // So nothing is built before everybody is ready: at the first reset, step or frame.
  function build() {
    if (all.length) return
    const lamp = loan(); it.bits = createBits(ctx)
    it.boards = createBoards(ctx, look, it.bits); it.doors = createDoors(ctx, look, it.bits, lamp); it.crane = createCrane(ctx, look, it.bits, lamp)
    it.lockers = createLockers(ctx, look); it.pickups = createPickups(ctx, look, it.bits)
    it.hands = createHands(ctx, look, it.boards)
    all = [it.boards, it.doors, createWall(ctx, look), it.lockers, it.pickups, it.hands]
    if (it.crane) all.push(it.crane)
    look.root.add(it.bits.mesh); ctx.scene.add(look.root)
    // From here on nothing new comes: all that is rigid becomes one mesh.
    look.root.updateMatrixWorld(true); look.solid.seal(look.root); look.decal.seal(look.root)
    ctx.world.light(look.root)
    for (const s of all) s.reset()
  }
  const follow = () => { look.root.updateMatrixWorld(); look.solid.sync(look.root); look.decal.sync(look.root) }
  Object.defineProperty(it, 'crateAt', { enumerable: true, get(): Spot { return it.crane?.at ?? ctx.world.crates[0] ?? ctx.world.start } })
  return Object.assign(it, {
    look,
    grip: (id: number) => it.boards?.gripOf(id) ?? null,
    machine: (id: DoorId) => { build(); return it.doors.machine(id) },
    init: () => look.load(),
    reset() { build(); it.bits.clear(); for (const s of all) s.reset(); follow(); last = ctx.now },
    step(dt: number) { build(); for (const s of all) s.step(dt) },
    frame(_dt: number, alpha: number) {
      build()
      // Drawn between the last two steps. Simulation time stands still in a pause, and so does everything here.
      const t = ctx.now + (Math.min(alpha, 1) - 1) * STEP, dt = Math.min(Math.max(0, t - last), 0.1); last = t
      for (const s of all) s.frame(t, dt)
      it.bits.frame(dt)
      follow()
    },
  })
}
