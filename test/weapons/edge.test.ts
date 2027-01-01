import * as THREE from 'three'
import { afterEach, expect, it } from 'vitest'
import { GUN_FOV } from '../../src/weapons/screen.ts'
import { play, pause } from './handled.ts'
import { V } from './vector.ts'

afterEach(pause)

it.each([
  ['fire', 1.6, false],
  ['melee', 390 / 844, false],
  ['fire', 1.6, true],
  ['melee', 1.6, true],
] as const)('places the cleaver edge on the hit frame for %s at aspect %f, calm %s', async (key, aspect, calm) => {
  const { ctx, step, keys, model } = await play('cleaver', 0)
  const camera = ctx.camera,
    point = V()
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  ctx.settings.fewerFlashes = calm
  let hits = 0
  ctx.zombies.surfaceRay = (eye, dir, max) => {
    if (max < 0.65 || Math.abs(dir.x) > 0.23) return null
    return {
      id: 1,
      part: 'arm',
      point: eye.clone().addScaledVector(dir, 0.65),
      normal: dir.clone().negate(),
      distance: 0.65,
    }
  }
  ctx.zombies.damage = hit => {
    point.copy(hit.point)
    hits++
  }
  keys.tap(key)
  for (let i = 0; i < 36 && !hits; i++) step()
  expect(hits).toBe(1)
  const blade = model.root.getObjectByName('body') as THREE.Mesh
  const positions = blade.geometry.getAttribute('position'),
    tris = blade.geometry.index!
  const half = Math.tan((GUN_FOV * Math.PI) / 360)
  for (const alpha of [0, 0.5, 1]) {
    ctx.player.frame(0, alpha)
    ctx.weapons.frame(0, alpha)
    camera.updateMatrixWorld()
    blade.updateWorldMatrix(true, false)
    const target = point.clone().project(camera)
    const projected = Array.from({ length: positions.count }, (_, i) => {
      const p = V()
        .fromBufferAttribute(positions, i)
        .applyMatrix4(blade.matrixWorld)
        .applyMatrix4(camera.matrixWorldInverse)
      return V(p.x / (-p.z * half), p.y / (-p.z * half))
    })
    const screen = V(target.x * aspect, target.y),
      line = new THREE.Line3(),
      closest = V()
    let distance = Infinity
    for (let i = 0; i < tris.count; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = tris.getX(i + j),
          b = tris.getX(i + ((j + 1) % 3))
        if (Math.max(positions.getY(a), positions.getY(b)) > -0.089) continue
        line.set(projected[a], projected[b]).closestPointToPoint(screen, true, closest)
        distance = Math.min(distance, closest.distanceTo(screen) * 450)
      }
    expect(distance).toBeLessThan(3)
  }
})

it('brings the cleaver handle inside a tall display without moving the strike', async () => {
  const { ctx, keys, step, model } = await play('cleaver', 0)
  const eye = () => V().setFromMatrixPosition(model.root.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
  ctx.camera.aspect = 390 / 844
  ctx.camera.updateProjectionMatrix()
  step()
  const handle = eye(),
    half = Math.tan((GUN_FOV * Math.PI) / 360)
  expect(handle.x).toBeGreaterThan(0)
  expect(handle.x).toBeLessThan(-handle.z * half * ctx.camera.aspect)
  const tip = V(0, 0, -0.234).applyMatrix4(model.root.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
  expect(tip.y).toBeLessThan(-0.008)
  keys.tap('fire')
  for (let i = 0; i < 11; i++) step()
  const contact = eye()
  ctx.camera.aspect = 1.6
  ctx.camera.updateProjectionMatrix()
  ctx.weapons.frame(0, 1)
  expect(eye().distanceTo(contact)).toBeLessThan(0.001)
})
