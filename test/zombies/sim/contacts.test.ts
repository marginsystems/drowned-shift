import { expect, it } from 'vitest'
import type { Rig } from '../../../src/zombies/motion.ts'
import { createContacts } from '../../../src/zombies/sim/contacts.ts'
import type { Roster } from '../../../src/zombies/sim/roster.ts'

it('a contact that is used again knows nothing of the limb and the way of the shot before', () => {
  const contacts = createContacts({ bodies: [] } as unknown as Rig, { list: [] } as unknown as Roster)
  const first = contacts.next()
  Object.assign(first, { bone: 7, dx: 1, dy: 0, dz: 0 })
  let again = contacts.next()
  for (let i = 0; i < 1000 && again !== first; i++) again = contacts.next()
  expect(again).toBe(first)
  expect([again.bone, again.dx, again.dy, again.dz]).toEqual([undefined, undefined, undefined, undefined])
})
