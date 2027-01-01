import type { Ctx } from '../contract.ts'
import { el, toggler, writer } from './dom.ts'
import { clock } from './words.ts'

const SKIP: Record<Ctx['input']['device'], string> = {
  mouse: 'Any key skips',
  pad: 'Any button skips',
  touch: 'Tap to skip',
}
const TITLE = { place: 0.06, hour: 0.4, gone: 0.64 } as const

interface Film {
  readonly root: HTMLElement
  frame(): void
}

export function createFilm(ctx: Ctx): Film {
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
      if (shot) say(shot.kind === 'last' && ctx.input.device === 'mouse' ? 'Click to skip' : SKIP[ctx.input.device])
    },
  }
}
