import { expect, it } from 'vitest'
import { createPress } from '../../src/ui/press.ts'

it('takes a click that came without its pointerdown', () => {
  const press = createPress()
  press.opened()
  expect(press.click(1)).toBe(true)
  press.opened()
  expect(press.click(1)).toBe(true)
})

it('takes an ordinary tap and the one after it opened a page', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.up(1)
  expect(press.click(1)).toBe(true)
  press.opened()
  press.down(1, 'touch', true)
  press.up(1)
  expect(press.click(1)).toBe(true)
})

it('drops the click of a finger that a page opened under', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.opened()
  press.up(1)
  expect(press.click(1)).toBe(false)
  expect(press.click(1)).toBe(true)
})

it('remembers the finger on the stick when the other one has lifted', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.down(2, 'touch', false)
  press.up(2)
  press.opened()
  press.up(1)
  expect(press.click(1)).toBe(false)
})

it('loses one click at most when a pointerup never came', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.opened()
  expect(press.click(1)).toBe(false)
  press.opened()
  expect(press.click(1)).toBe(true)
})

it('forgets a page that opened under an earlier press', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.opened()
  press.up(1)
  press.down(2, 'touch', true)
  press.up(2)
  expect(press.click(1)).toBe(true)
})

it('always takes a press of a key', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.opened()
  expect(press.click(0)).toBe(true)
})

it('keeps a resting finger apart from the tap of another one', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.down(2, 'touch', false)
  press.up(2)
  expect(press.click(1)).toBe(true)
  press.opened()
  press.up(1)
  expect(press.click(1)).toBe(false)
})

it('takes the next tap after a finger whose end got lost', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.opened()
  press.down(2, 'touch', true)
  press.up(2)
  expect(press.click(1)).toBe(true)
})

it('drops the click of a page that opened between the lift and the click', () => {
  const press = createPress()
  press.down(1, 'touch', true)
  press.up(1)
  press.opened()
  expect(press.click(1)).toBe(false)
  expect(press.click(1)).toBe(true)
})

it.each([
  ['mouse', 'touch'],
  ['touch', 'mouse'],
  ['pen', 'touch'],
])('keeps a held %s when a %s comes down', (resting, tapping) => {
  const press = createPress()
  press.down(1, resting, true)
  press.opened()
  press.down(2, tapping, true)
  press.up(2)
  expect(press.click(1)).toBe(true)
  press.up(1)
  expect(press.click(1)).toBe(false)
})
