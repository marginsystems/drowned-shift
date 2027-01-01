import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { HIGH, WINDOW, floorAt, outsideGround } from '../../src/world/layout.ts'
import { RADIUS, TALL, facing, length, openAll, stands, world } from './world.ts'

const down = new THREE.Vector3(0, -1, 0)
function pushed(p: THREE.Vector3) {
  const q = p.clone()
  for (let i = 0; i < 4; i++) world.move(q, new THREE.Vector3(1e-4, -0.01, 0), RADIUS, TALL)
  return Math.hypot(q.x - p.x, q.z - p.z)
}
beforeEach(() => world.reset())

describe('places', () => {
  it('has everything the design asks for, with ids that stay', () => {
    expect(world.windows.map(w => w.id)).toEqual([
      'window-packing-1',
      'window-packing-2',
      'window-packing-3',
      'window-cold-1',
      'window-cold-2',
      'window-boiler-1',
      'window-boiler-2',
      'window-slipway-1',
      'window-slipway-2',
      'window-slipway-3',
      'slip',
    ])
    expect(world.doors.map(d => d.id)).toEqual(['freezer-door', 'dock-shutter', 'boiler-shutter', 'net-gate'])
    expect(world.wallWeapons.map(w => w.id)).toEqual([
      'wall-lever',
      'wall-pump',
      'wall-machete',
      'wall-cleaver',
      'wall-smg',
      'wall-carbine',
      'wall-lmg',
      'wall-saw',
    ])
    expect(world.perks.map(p => p.id)).toEqual(['tin-secondwind', 'tin-quickhands', 'tin-ironbelly', 'tin-sealegs'])
    expect(world.crates.map(c => c.id)).toEqual(['crane-dock', 'crane-cold', 'crane-boiler'])
    expect(world.zones.map(z => z.id)).toEqual(['packing', 'cold', 'boiler', 'slipway'])
  })
  it('puts every spot on the floor of its own zone', () => {
    for (const s of [
      world.start,
      ...world.windows,
      ...world.doors,
      ...world.wallWeapons,
      ...world.perks,
      ...world.crates,
    ]) {
      expect(world.zoneAt(s.position.clone().addScaledVector(facing(s.yaw), 0.3)), s.id).toBe(s.zone)
      const eye = s.position
          .clone()
          .addScaledVector(facing(s.yaw), 0.05)
          .setY(s.position.y + 0.3),
        hit = world.ray(eye, down, 1)
      expect(hit, s.id).not.toBeNull()
      expect(hit!.point.y, s.id).toBeCloseTo(s.position.y, 1)
    }
  })
  it('has room for a player at every spot, and a way from the start to each', () => {
    openAll()
    for (const s of stands()) {
      expect(pushed(s.at), s.id).toBeLessThan(0.02)
      const way = world.path(world.start.position, s.at)
      expect(way.length, s.id).toBeGreaterThan(1)
      expect(way.at(-1)!.distanceTo(s.at), s.id).toBeLessThan(0.05)
    }
  })
  it('puts the cleaver within a short walk of the start with all doors closed', () => {
    const rack = world.wallWeapons.find(w => w.id === 'wall-cleaver')!
    expect(rack).toMatchObject({ weapon: 'cleaver', zone: world.start.zone })
    const stand = rack.position.clone().addScaledVector(facing(rack.yaw), 1.2)
    const way = world.path(world.start.position, stand)
    expect(way.at(-1)!.distanceTo(stand)).toBeLessThan(0.05)
    expect(length(way)).toBeLessThan(3)
    const eye = stand.clone().setY(1.65),
      board = rack.position.clone().setY(1.44)
    expect(world.ray(eye, board.clone().sub(eye).normalize(), board.distanceTo(eye) - 0.05)).toBeNull()
  })
  it('shows head and shoulders of whoever stands at a window', () => {
    for (const w of world.windows) {
      if (w.id === 'slip') continue
      const out = w.outside.clone().sub(w.position).setY(0).normalize()
      for (const far of [0.7, 1.4]) {
        const at = w.position.clone().addScaledVector(out, far),
          ground = outsideGround(at.x, at.z)
        expect(ground + 1.45, w.id + ' shoulders').toBeGreaterThan(w.sill + 0.25)
        expect(ground + 1.8, w.id + ' head').toBeLessThan(WINDOW.top)
      }
    }
  })
  it('has windows that open to the ground outside, which rises out of the sea', () => {
    for (const w of world.windows) {
      expect(w.outside.y, w.id).toBeCloseTo(outsideGround(w.outside.x, w.outside.z), 1)
      if (w.id === 'slip') continue
      const from = w.position.clone().addScaledVector(facing(w.yaw), 1).setY(1.7),
        dir = w.outside.clone().setY(1.7).sub(from)
      expect(world.ray(from, dir, dir.length()), w.id).toBeNull()
      expect(world.path(w.outside, world.start.position), w.id).toEqual([])
    }
  })
  it('has high windows that are shut and out of reach', () => {
    for (const h of HIGH) {
      const name = `${h.axis} ${h.at}`,
        y = (h.y0 + h.y1) / 2,
        inward = -Math.sign(h.wall)
      const point = (far: number, up: number) =>
        h.axis === 'x'
          ? new THREE.Vector3(h.at, up, h.wall + inward * far)
          : new THREE.Vector3(h.wall + inward * far, up, h.at)
      const floor = floorAt(point(1, 0).x, point(1, 0).z, y)
      expect(floor, name).not.toBeNull()
      expect(h.y0 - floor!.y, name + ' above the floor').toBeGreaterThan(3)
      const hit = world.ray(point(1, y), point(-1, y).sub(point(1, y)), 2)
      expect(hit, name + ' lets shots out').not.toBeNull()
      expect(
        world.windows.some(w => w.position.distanceTo(point(0, 0)) < 1 && w.sill > 2.4),
        name,
      ).toBe(false)
    }
  })
})
