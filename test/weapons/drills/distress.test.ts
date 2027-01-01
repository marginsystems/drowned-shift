import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { play, pause } from '../handled.ts'
import { V } from '../vector.ts'

afterEach(pause)

describe('the arms on the guns', () => {
  it.each([
    [0, false],
    [1, false],
    [0, true],
  ] as const)(
    'the Distress Call, level %i, fewer flashes %s: throws its empty shell up out of the barrel once, and the next one is not seen before the hand is there',
    async (level, calm) => {
      const p = await play('flare', 0, level),
        old = p.look.reach.root.getObjectByName('old shell')!,
        shell = p.model.parts.get('shell')!.node,
        at = V()
      p.ctx.settings.fewerFlashes = calm
      const hand = p.look.reach.arms.left.bones.get('hand')!,
        eye = new THREE.Matrix4(),
        tan = Math.tan(THREE.MathUtils.degToRad(p.ctx.camera.fov / 2))
      let thrown = 0,
        was = false,
        first: THREE.Vector3 | null = null,
        high = -9,
        alone = 0,
        near = Infinity,
        i = 0
      expect(p.slot.mag).toBe(0)
      while (p.slot.mag === 0 && i++ < 200) {
        p.step()
        if (old.visible && !was) thrown++
        was = old.visible
        p.ctx.scene.updateMatrixWorld(true)
        if (was) {
          old.getWorldPosition(at)
          first ??= at.clone()
          high = Math.max(high, at.y - first.y)
        }

        if (!first || near < 0.12) continue
        shell.getWorldPosition(at)
        near = at.distanceTo(V().setFromMatrixPosition(hand.matrixWorld))
        at.applyMatrix4(eye.copy(p.ctx.camera.matrixWorld).invert())
        if (shell.visible && near >= 0.16 && Math.abs(at.y / at.z) < tan) alone++
      }
      expect(thrown).toBe(calm ? 0 : 1)
      expect(alone).toBe(0)
      if (!calm) expect(near).toBeLessThan(0.12)
      if (!calm) expect(high, 'a magazine would fall at once').toBeGreaterThan(0.03)
    },
  )
})
