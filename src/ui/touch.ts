// Two thumbs instead of a mouse. Everything goes into ctx.input.touch; the rest of the game does not know the difference.
import type { Action, Ctx, Input } from '../contract.ts'
import { el, svg, toggler } from './dom.ts'
import { ICONS } from './icons.ts'

/** Radians for a swipe over the short side of the screen: a thumb turns as far with the phone upright as on its side. */
const SWIPE = 2.5,
  REACH = 46,
  RUN = 1.25
type Hold = { kind: 'stick' | 'look' | 'button'; x: number; y: number; action?: Action }

export function createTouch(ctx: Ctx, playing: () => boolean) {
  const feed = (): Input['touch'] | undefined => ctx.input.touch
  const stickNub = el('i'),
    stick = el('div', 'stick', stickNub),
    left = el('div', 'half left', stick),
    right = el('div', 'half right')
  const key = (cls: string, name: string, icon: keyof typeof ICONS) => {
    const b = el('button', 'thumb ' + cls, svg(ICONS[icon]))
    b.type = 'button'
    b.tabIndex = -1
    b.setAttribute('aria-label', name)
    return b
  }
  const buttons: [HTMLButtonElement, Action][] = [
    [key('fire', 'Shoot', 'fire'), 'fire'],
    [key('aim', 'Aim', 'aim'), 'aim'],
    [key('reload', 'Reload', 'reload'), 'reload'],
    [key('swap', 'Change weapon', 'swap'), 'swap'],
    [key('knife', 'Knife', 'knife'), 'melee'],
    [key('use', 'Use', 'hand'), 'use'],
    [key('halt', 'Pause', 'pause'), 'pause'],
  ]
  const root = el('div', 'touch', left, right, ...buttons.map(b => b[0]))
  const aim = buttons[1][0],
    use = buttons[5][0],
    show = toggler(root, 'on'),
    canUse = toggler(use, 'on'),
    aims = toggler(aim, 'held')
  const holds = new Map<number, Hold>(),
    nodeOf = new Map(buttons.map(([n, a]) => [a, n]))
  let aiming = false,
    running = false

  const press = (a: Action, down: boolean) => feed()?.press(a, down)
  function run(on: boolean) {
    if (on !== running) {
      running = on
      press('sprint', on)
      stick.classList.toggle('run', on)
    }
  }
  function steer(h: Hold, x: number, y: number) {
    const dx = (x - h.x) / REACH,
      dy = (y - h.y) / REACH,
      n = Math.hypot(dx, dy),
      k = n > 1 ? 1 / n : 1
    feed()?.move(dx * k, -dy * k)
    run(n > RUN && -dy * k > 0.5)
    stickNub.style.transform = `translate(${(dx * k * REACH).toFixed(1)}px,${(dy * k * REACH).toFixed(1)}px)`
  }
  function look(h: Hold, x: number, y: number) {
    // The short side, not the height: the same centimetre of thumb turns as far whichever way the phone is held.
    const short = Math.max(320, Math.min(innerWidth, innerHeight)),
      turn = (SWIPE / short) * (1 - 0.45 * ctx.weapons.aiming)
    feed()?.look(-(x - h.x) * turn, -(y - h.y) * turn)
    h.x = x
    h.y = y
  }
  function drop(id: number) {
    const h = holds.get(id)
    if (!h) return
    holds.delete(id)
    if (h.kind === 'stick') {
      feed()?.move(0, 0)
      run(false)
      stick.classList.remove('held')
      stick.style.cssText = ''
      stickNub.style.transform = ''
    }
    // Two fingers can be on one button. Only the last one lets go of it.
    for (const other of holds.values()) if (h.action && other.action === h.action) return
    if (h.action) {
      nodeOf.get(h.action)?.classList.remove('down')
      if (h.action !== 'aim') press(h.action, false)
    }
  }
  /** Nothing held, nothing to do: feeding the input would make it a phone. */
  function letGo() {
    if (!holds.size && !aiming) return
    for (const id of [...holds.keys()]) drop(id)
    if (aiming) {
      aiming = false
      press('aim', false)
    }
    aims(false)
    feed()?.move(0, 0)
  }

  const take = (node: HTMLElement, start: (e: PointerEvent) => Hold) => {
    node.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button) return
      e.preventDefault()
      try {
        node.setPointerCapture(e.pointerId)
      } catch {
        /* a made-up pointer */
      }
      holds.set(e.pointerId, start(e))
    })
    node.addEventListener('pointermove', e => {
      const h = holds.get(e.pointerId)
      if (!h) return
      if (h.kind === 'stick') steer(h, e.clientX, e.clientY)
      else if (h.kind === 'look' || h.action === 'fire') look(h, e.clientX, e.clientY)
    })
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      node.addEventListener(end, e => drop(e.pointerId))
  }
  take(left, e => {
    // The stick comes to the thumb. A second finger on this side only looks.
    if ([...holds.values()].some(h => h.kind === 'stick')) return { kind: 'look', x: e.clientX, y: e.clientY }
    const r = left.getBoundingClientRect()
    stick.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;bottom:auto`
    stick.classList.add('held')
    return { kind: 'stick', x: e.clientX, y: e.clientY }
  })
  take(right, e => ({ kind: 'look', x: e.clientX, y: e.clientY }))
  for (const [node, action] of buttons) {
    take(node, e => {
      node.classList.add('down')
      if (action === 'aim') {
        aiming = !aiming
        press('aim', aiming)
        aims(aiming)
      } else press(action, true)
      return { kind: 'button', x: e.clientX, y: e.clientY, action }
    })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) letGo()
  })
  addEventListener('blur', letGo)

  // Turned upright, the game waits. Whoever goes on upright may.
  const upright = matchMedia('(orientation: portrait)')
  upright.addEventListener('change', () => {
    if (upright.matches && playing() && ctx.input.device === 'touch') {
      press('pause', true)
      press('pause', false)
    }
  })

  return {
    root,
    letGo,
    frame() {
      show(ctx.input.device === 'touch')
      canUse(!!ctx.rules.prompt)
    },
  }
}
