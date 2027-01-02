import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDebris } from '../../src/fx/debris.ts'
import { floor } from './room.ts'

describe('debris', () => {
  const room = { brass: 3, shell: 1, plank: 1, gib: 2, stone: 4, bone: 1 }

  it('falls, bounces, lies still on the floor and is gone in the end', () => {
    const d = createDebris(room),
      brass = d.group.getObjectByName('fx:brass') as THREE.InstancedMesh,
      m = new THREE.Matrix4()
    let landed = 0
    d.add('brass', 0, 1.4, 0, 1.5, 1, 0, 20, 1, 6, () => 0.3)
    for (let i = 0; i < 300; i++) {
      d.step(1 / 60, floor, () => {
        landed++
      })
      d.frame(1)
    }
    expect(landed).toBeGreaterThan(1)
    expect(d.awake).toBe(0)
    brass.getMatrixAt(0, m)
    expect(m.elements[13]).toBeGreaterThan(0)
    expect(m.elements[13]).toBeLessThan(0.03)
    for (let i = 0; i < 120; i++) {
      d.step(1 / 60, floor)
      d.frame(1)
    }
    brass.getMatrixAt(0, m)
    expect(m.elements[0]).toBe(0)
  })

  it('keeps to its room', () => {
    const d = createDebris(room)
    for (let i = 0; i < 50; i++) d.add('brass', i, 1, 0, 0, 0, 0, 0, 1, 9, () => 0.4)
    d.step(1 / 60, floor)
    expect(d.awake).toBe(3)
  })

  it('starts hidden with zero count, grows on add, and hides again once empty or cleared', () => {
    const d = createDebris(room),
      brass = d.group.getObjectByName('fx:brass') as THREE.InstancedMesh
    expect(brass.visible).toBe(false)
    expect(brass.count).toBe(0)
    d.add('brass', 0, 1, 0, 0, 0, 0, 0, 1, 0.05, () => 0.5)
    d.frame(1)
    expect(brass.visible).toBe(true)
    expect(brass.count).toBe(1)
    for (let i = 0; i < 10; i++) {
      d.step(1 / 60, floor)
      d.frame(1)
    }
    expect(brass.visible).toBe(false)
    expect(brass.count).toBe(0)
    d.add('brass', 0, 1, 0, 0, 0, 0, 0, 1, 5, () => 0.5)
    d.frame(1)
    expect(brass.visible).toBe(true)
    d.clear()
    expect(brass.visible).toBe(false)
    expect(brass.count).toBe(0)
  })
})
