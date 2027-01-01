import { expect, it } from 'vitest'
import { readPast } from '../../src/ui/words.ts'

it('reads the last run back from whatever this computer kept', () => {
  const run = { tide: 4, seconds: 65, scrip: 1240, kills: 30, headshots: 9, combo: 6, streak: 12 }
  expect(readPast(JSON.parse(JSON.stringify(run)))).toEqual(run)
  for (const nothing of [null, undefined, 'yes', 7, true]) expect(readPast(nothing)).toBeNull()
  const none = { tide: 0, seconds: 0, scrip: 0, kills: 0, headshots: 0, combo: 0, streak: 0 }
  expect(readPast({ tide: 'four', seconds: null, scrip: [1240], other: 3 })).toEqual(none)
  expect(readPast(JSON.parse('{"tide":-1,"seconds":1e999,"kills":-1e999}'))).toEqual(none)
  expect(readPast({ tide: NaN, kills: 2.5 })).toEqual(none)
  expect(readPast({ seconds: 65.5 })?.seconds).toBe(65.5)
})
