import * as THREE from 'three'
import { expect, it } from 'vitest'
import { covers, type Box, type Part } from '../../src/core/covers.ts'

const eye = new THREE.PerspectiveCamera(90, 1, 0.1, 100)
const ALL: Part = [-1, -1, 1, 1]

function seen(box: Box, within = ALL): Part | null {
  const part: Part = [0, 0, 0, 0]
  return covers(eye.projectionMatrix.elements, box, within, part) ? part : null
}

it('gives the part of the picture that a box covers', () => {
  const part = seen([-1, -1, -4, 1, 1, -2])!
  for (const [i, edge] of [-0.5, -0.5, 0.5, 0.5].entries()) expect(part[i]).toBeCloseTo(edge)
})

it('gives no more of it than the part one looks through', () => {
  const part = seen([-1, -1, -4, 1, 1, -2], [0, -1, 1, 0])!
  for (const [i, edge] of [0, -0.5, 0.5, 0].entries()) expect(part[i]).toBeCloseTo(edge)
})

it('covers nothing behind the eye or beside the picture, and the whole picture around the eye', () => {
  expect(seen([-1, -1, 2, 1, 1, 4])).toBeNull()
  expect(seen([5, -1, -4, 7, 1, -2])).toBeNull()
  expect(seen([-1, -1, -1, 1, 1, 1])).toEqual(ALL)
})
