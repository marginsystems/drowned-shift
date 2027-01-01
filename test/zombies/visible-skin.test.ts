import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { plainBody, plainRig } from '../../src/zombies/fallback.ts'
import { B, BONES, readRig } from '../../src/zombies/motion.ts'
import { Drowned, Mode } from '../../src/zombies/sim.ts'
import { View } from '../../src/zombies/view.ts'

const eye = new Vector3(0, 1.68, 1),
  dir = new Vector3(0, 0, -1)
function scene() {
  const rig = readRig(plainRig),
    z = new Drowned(),
    view = new View(rig, plainBody(), 1)
  z.mode = Mode.Chase
  z.body = 0
  z.outfit = -1
  z.wp.set(rig.bodies[0].rest)
  for (let i = 0; i < BONES; i++) z.wq[4 * i + 3] = 1
  z.pp.set(z.wp)
  z.pq.set(z.wq)
  const camera = new PerspectiveCamera(75, 1.5, 0.01, 30)
  camera.position.copy(eye)
  return {
    z,
    view,
    draw: (gore = true) => view.frame([z], 1, camera, 5, 0, gore),
    hit: () => view.surfaceRay([z], 1, eye, dir, 1.1),
  }
}

/** Distinct depths make a stale level of detail or a reversed hit order observable. */
function patch(bone: number, depth: number) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-0.1, 1.58, depth, 0.1, 1.58, depth, 0, 1.78, depth], 3))
  g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
  g.setAttribute('skinIndex', new Float32BufferAttribute([bone, 0, 0, 0, bone, 0, 0, 0, bone, 0, 0, 0], 4))
  g.setAttribute('skinWeight', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4))
  return g
}

describe('the silhouette under the cleaver', () => {
  it('tests the full sleeve only while Blood is off, including changes within a tick', () => {
    const { z, draw, hit } = scene()
    // Put the last quarter of the upper arm between camera and face.
    const shoulder = new Vector3().fromArray(z.wp, 3 * B.armL)
    const elbow = new Vector3().fromArray(z.wp, 3 * B.foreL)
    const shift = new Vector3(0, eye.y, 0.28).sub(shoulder.clone().lerp(elbow, 0.75))
    shoulder.add(shift).toArray(z.wp, 3 * B.armL)
    elbow.add(shift).toArray(z.wp, 3 * B.foreL)
    z.gone[B.foreL] = z.gone[B.handL] = 1
    z.stump[B.armL] = 0.3
    draw()
    expect(hit()?.part).toBe('head')
    draw(false)
    expect(hit()?.bone).toBe(B.armL)
    draw()
    expect(hit()?.part).toBe('head')
  })

  it.each([
    [B.head, 0.26, 'head'],
    [B.indexL, 0.24, 'arm'],
    [B.head, 0.17, 'torso'],
  ] as const)('keeps the closer triangle of both high-detail meshes for bone %i at z=%f', (bone, depth, part) => {
    const { view, hit, draw } = scene()
    const close = view.refine([
      { near: patch(bone, depth), far: patch(B.spine3, 0.2), material: new MeshStandardMaterial() },
    ])
    for (const m of close.children) (m.onAfterRender as () => void)()
    view.closeOn = true
    draw()
    expect(hit()?.part).toBe(part)
    expect(hit()?.point.z).toBeCloseTo(Math.max(depth, 0.2), 5)
    view.closeOn = false
    draw()
    expect(hit()?.point.z).toBeLessThan(0.2)
  })
})
