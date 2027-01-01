import { expect, it } from 'vitest'
import { read } from '../../src/sound/tape.ts'

const BODY = 64

function file(table: unknown): ArrayBuffer {
  const head = new TextEncoder().encode(JSON.stringify(table)),
    out = new Uint8Array(4 + head.length + BODY)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  return out.buffer
}

it('reads a cut of either kind up to the last byte of the file', () => {
  const cuts = read(
    file({
      'pump.near': [
        [0, 2 * BODY, 88, 5],
        [BODY - 8, 8, -1],
      ],
    }),
  ).get('pump.near')!
  expect(cuts.map(c => [c.x.length, c.at])).toEqual([
    [2 * BODY, 5],
    [8, 0],
  ])
  for (const c of cuts) expect(c.x.every(Number.isFinite)).toBe(true)
})

it.each([
  ['no cut', []],
  ['a place before the file', [[-1, 8, 0]]],
  ['half a place', [[0.5, 8, 0]]],
  ['no length', [[0, 0, 0]]],
  ['a length below nothing', [[0, -8, 0]]],
  ['a step that does not exist', [[0, 8, 89]]],
  ['a step below that of 8 bits', [[0, 8, -2]]],
  ['a loudest sample before the cut', [[0, 8, 0, -1]]],
  ['a loudest sample after the cut', [[0, 8, 0, 8]]],
  ['a word for a number', [[0, '8', 0]]],
  ['too little', [[0, 8]]],
  ['a cut that ends after the file', [[0, 2 * BODY + 2, 0]]],
  ['a cut of 8 bits that ends after the file', [[BODY - 7, 8, -1]]],
])('takes a table with %s for a broken file', (_, list) => {
  expect(() => read(file({ 'pump.near': list }))).toThrow('pump.near')
})

it('takes a list, a word or nothing for a broken table', () => {
  for (const table of [[], [[[0, 8, 0]]], 'table', null]) expect(() => read(file(table))).toThrow('no table')
})
