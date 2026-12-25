// A shot has the picture for itself: two narrow bars, and in the lower one how to leave it. When to show them says the style.
import type { Ctx } from '../contract.ts'
import { el, writer } from './dom.ts'

const SKIP: Record<Ctx['input']['device'], string> = { mouse: 'Any key skips', pad: 'Any button skips', touch: 'Tap to skip' }

export function createFilm(ctx: Ctx) {
  const skip = el('span'), say = writer(skip), root = el('div', 'film', el('i'), el('i', '', skip))
  root.setAttribute('aria-hidden', 'true')
  return { root, frame() { say(SKIP[ctx.input.device]) } }
}
