import { describe, expect, it } from 'vitest'
import { asked } from '../../tools/check/asked.ts'

const known = ['screens', 'light', 'mobile']

describe('what the browser check is asked for', () => {
  it('is every check, or the ones that are named, or one part of the light', () => {
    expect(asked([], known)).toEqual({ shots: false, names: [], part: 1, parts: 1 })
    expect(asked(['screens', '--shots', 'light'], known)).toEqual({
      shots: true,
      names: ['screens', 'light'],
      part: 1,
      parts: 1,
    })
    expect(asked(['light', '2/3'], known)).toEqual({ shots: false, names: ['light'], part: 2, parts: 3 })
  })
  it.each([
    ['a check that does not exist', ['lihgt'], 'no check is called lihgt'],
    ['a part that does not exist', ['light', '4/3'], 'a part is written like'],
    ['a part that is no number', ['light', 'a/3'], 'a part is written like'],
    ['two parts', ['light', '1/3', '2/3'], 'one part at a time, not 1/3 and 2/3'],
    ['a part of everything', ['2/3'], 'only the check called light'],
    ['a part of the light and all of another', ['light', 'screens', '2/3'], 'only the check called light'],
  ])('is refused when it is %s', (_, words, why) => {
    expect(() => asked(words, known)).toThrow(why)
  })
})
