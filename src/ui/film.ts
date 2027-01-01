// A shot has the picture for itself: two narrow bars, and in the lower one how to leave it. When to show them says the style.
// The opening has a title too, as in a film: where one is, and when.
import type { Ctx } from '../contract.ts'
import { el, toggler, writer } from './dom.ts'
import { clock } from './words.ts'

const SKIP: Record<Ctx['input']['device'], string> = {
  mouse: 'Any key skips',
  pad: 'Any button skips',
  touch: 'Tap to skip',
}
/** How far the opening is when the place is named, when the hour is, and when both go: fading takes 0.3 s, and at 0.7 of 5 s the camera is in the hall. */
export const TITLE = { place: 0.06, hour: 0.4, gone: 0.64 } as const

export function createFilm(ctx: Ctx) {
  const skip = el('span'),
    say = writer(skip),
    title = el('div', 'where', el('b', '', 'Kelpholm Cannery'), el('span', '', 'Night shift, ' + clock(0))),
    root = el('div', 'film', title, el('i'), el('i', '', skip))
  const place = toggler(title, 'place'),
    hour = toggler(title, 'hour')
  root.setAttribute('aria-hidden', 'true')
  return {
    root,
    frame() {
      const { shot = null } = ctx.fx ?? {},
        k = shot?.kind === 'opening' ? shot.k : 1,
        on = k < TITLE.gone
      place(on && k >= TITLE.place)
      hour(on && k >= TITLE.hour)
      // Keys to walk with end the opening, but not the shot for the last of a tide: whoever fights taps them all the time.
      if (shot) say(shot.kind === 'last' && ctx.input.device === 'mouse' ? 'Click to skip' : SKIP[ctx.input.device])
    },
  }
}
