// What the tests of the rules do with the cannery: stand somewhere, press, shoot, and play on to a tide.
import { Vector3 } from 'three'
import type { HitPart } from '../../src/contract.ts'
import { TIDE } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'

/** Stands in front of a spot and looks at it. */
export function standAt(c: Cannery, spot: { position: Vector3; yaw: number }, metres = 1.2) {
  c.player.position
    .copy(spot.position)
    .add(new Vector3(-Math.sin(spot.yaw), 0, -Math.cos(spot.yaw)).multiplyScalar(metres))
  c.play.lookAt = spot.position.clone()
}
export const by = <T extends { id: string }>(list: readonly T[], id: string) => list.find(x => x.id === id)!
export function press(c: Cannery) {
  c.play.use = true
  c.step()
  c.play.use = false
  c.step()
}
export function hold(c: Cannery, seconds: number) {
  c.play.use = true
  c.run(seconds)
  c.play.use = false
  c.step()
}
export function shoot(
  c: Cannery,
  amount = 1e9,
  part: HitPart = 'torso',
  how: 'gun' | 'melee' | 'blast' | 'pickup' = 'gun',
  inside = false,
) {
  const b = inside ? c.zombies.bodies.find(z => z.state === 'chase' || z.state === 'attack') : c.zombies.bodies[0]
  if (b) c.zombies.damage(c.aim(b, part), amount, { weapon: 'sidearm', dir: new Vector3(0, 0, -1), push: 0, by: how })
}
export async function risen(seed = 1) {
  const c = await startCannery(seed)
  c.run(TIDE.first + 3)
  return c
}
/** Kills whoever is up, or only who is inside, some a second, until the tide with this number is over. */
export function clearTo(c: Cannery, tide: number, inside = false, seconds = 900) {
  c.player.hurt = () => {}
  for (let t = 0; t < seconds * 30; t++) {
    c.step(1 / 30)
    if (t % 10 === 0) shoot(c, 1e9, 'torso', 'gun', inside)
    if (c.rules.tide >= tide && c.rules.phase === 'slack') return true
  }
  return false
}
/** Everything rules shows of itself, for comparing. */
export function state(c: Cannery) {
  const { rules: r } = c
  return JSON.stringify([
    r.tide,
    r.phase,
    r.left,
    r.scrip,
    r.kills,
    r.headshots,
    [...r.perks],
    [...r.boards],
    [...r.openDoors],
    [...r.buffs],
    r.prompt,
    r.progress,
    r.special ?? null,
    c.weapons.busy,
  ])
}
