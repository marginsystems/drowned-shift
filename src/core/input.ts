import type { Action, Input, Settings } from '../contract.ts'

const KEYS: Record<string, Action> = {
  KeyR: 'reload',
  KeyV: 'melee',
  KeyE: 'use',
  KeyF: 'use',
  KeyQ: 'swap',
  Space: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  KeyC: 'crouch',
  Digit1: 'slot1',
  Digit2: 'slot2',
  KeyP: 'pause',
  Escape: 'pause',
}
const WALK: Record<string, [number, number]> = {
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}
const MOUSE: (Action | undefined)[] = ['fire', 'melee', 'aim']
const PAD: (Action | undefined)[] = [
  'jump',
  'crouch',
  'reload',
  'swap',
  'use',
  'melee',
  'aim',
  'fire',
  undefined,
  'pause',
  'sprint',
  'melee',
  'use',
  undefined,
  'slot1',
  'slot2',
]
const PER_PIXEL = 0.0021
const TURN = { x: 3.6, y: 2.2 }
const DEAD = 0.14,
  JUMP = 500

export interface Bot {
  move: { x: number; y: number }
  held: Set<Action>
  tap: Set<Action>
  yaw: number
  pitch: number
  think?(): void
}
export interface Touch {
  move(x: number, y: number): void
  look(yaw: number, pitch: number): void
  press(a: Action, down: boolean): void
}
export interface CoreInput extends Input {
  touch: Touch
  poll(dt: number): void
  begin(): void
  end(): void
  readonly waiting: boolean
  takeAny(): 0 | 1 | 2
  clear(): void
  active: boolean
  lock(): void
  unlock(): void
  readonly locked: boolean
  bot: Bot | null
  dispose(): void
}

export function stick(x: number, y: number): { x: number; y: number } {
  const n = Math.hypot(x, y)
  if (n < DEAD) return { x: 0, y: 0 }
  const k = Math.min(1, (n - DEAD) / (1 - DEAD - 0.04)) / n
  return { x: x * k, y: y * k }
}

export function createInput(
  canvas: HTMLElement,
  settings: Pick<Settings, 'sensitivity'>,
  onPause: () => void,
  onLost: () => void,
): CoreInput {
  const down = { keys: new Set<string>(), mouse: new Set<Action>(), pad: new Set<Action>(), touch: new Set<Action>() }
  const fresh = new Set<Action>(),
    thumb = { x: 0, y: 0 },
    left = { x: 0, y: 0 },
    was: boolean[] = []
  const quit = new AbortController(),
    listen = { signal: quit.signal }
  let yaw = 0,
    pitch = 0,
    refused = 0,
    padGone = false,
    wheel = 0,
    last = 'mouse',
    skip = false,
    raw = true,
    asking = false,
    silent = false,
    any: 0 | 1 | 2 = 0
  let again: ReturnType<typeof setTimeout> | undefined

  const press = (a: Action) => {
    if (a === 'pause') onPause()
    else if (input.active) {
      fresh.add(a)
      any = 2
    }
  }
  const isLocked = () => document.pointerLockElement === canvas
  const onControl = (e: Event) =>
    e.target instanceof Element && e.target.closest('button,a,input,select,label,[data-ui]') !== null

  const input: CoreInput = {
    move: { x: 0, y: 0 },
    device: 'mouse',
    active: false,
    bot: null,
    takeLook() {
      const v = { yaw, pitch }
      yaw = pitch = 0
      return v
    },
    held(a) {
      if (!input.active) return false
      if (input.bot) return input.bot.held.has(a)
      if (down.mouse.has(a) || down.pad.has(a) || down.touch.has(a)) return true
      for (const code of down.keys) if (KEYS[code] === a) return true
      return false
    },
    pressed: a => fresh.has(a),
    touch: {
      move(x, y) {
        input.device = 'touch'
        thumb.x = x
        thumb.y = y
        settle()
      },
      look(y, p) {
        input.device = 'touch'
        if (input.active) turn(y, p)
      },
      press(a, on) {
        input.device = 'touch'
        if (on && !down.touch.has(a)) press(a)
        if (on && input.active) down.touch.add(a)
        else down.touch.delete(a)
      },
    },
    poll(dt) {
      readPad(dt)
      settle()
    },
    begin() {
      const b = input.bot
      if (!b) return
      b.think?.()
      input.move.x = b.move.x
      input.move.y = b.move.y
      yaw += b.yaw
      pitch += b.pitch
      b.yaw = b.pitch = 0
      for (const a of b.tap) fresh.add(a)
      b.tap.clear()
    },
    end() {
      fresh.clear()
    },
    get waiting() {
      return fresh.size > 0
    },
    takeAny() {
      const v = any
      any = 0
      return v
    },
    clear() {
      any = 0
      down.keys.clear()
      down.mouse.clear()
      down.pad.clear()
      down.touch.clear()
      fresh.clear()
      yaw = pitch = thumb.x = thumb.y = left.x = left.y = 0
      settle()
    },
    lock() {
      if (input.device !== 'mouse' || input.bot || isLocked() || asking) return
      const ask = () =>
        (canvas.requestPointerLock as (o?: object) => Promise<void> | undefined).call(
          canvas,
          raw ? { unadjustedMovement: true } : undefined,
        )
      asking = true
      try {
        const answer = ask()
        silent = !answer
        answer
          ?.catch((e: Error) => {
            if (raw && e.name === 'NotSupportedError') {
              raw = false
              return ask()
            }
            return undefined
          })
          .catch(() => {})
          .finally(() => {
            asking = false
          })
      } catch {
        refused++
        asking = false
      }
    },
    unlock() {
      if (isLocked()) document.exitPointerLock()
    },
    get locked() {
      return isLocked()
    },
    dispose() {
      quit.abort()
      clearTimeout(again)
    },
  }
  function turn(y: number, p: number) {
    yaw += y * settings.sensitivity
    pitch += p * settings.sensitivity
  }
  function settle() {
    if (input.bot) return
    let x = thumb.x + left.x,
      y = thumb.y + left.y
    for (const code of down.keys) {
      const w = WALK[code]
      if (w) {
        x += w[0]
        y += w[1]
      }
    }
    const n = Math.max(1, Math.hypot(x, y))
    input.move.x = x / n
    input.move.y = y / n
  }
  function readPad(dt: number) {
    if (padGone) return
    let pad: Gamepad | null | undefined
    try {
      pad = navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard')
    } catch {
      padGone = true
      return
    }
    if (!pad) {
      if (was.length) {
        was.length = 0
        down.pad.clear()
        left.x = left.y = 0
      }
      return
    }
    const l = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0),
      r = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0)
    if (l.x || l.y || r.x || r.y) input.device = 'pad'
    left.x = input.active ? l.x : 0
    left.y = input.active ? -l.y : 0
    const bend = Math.hypot(r.x, r.y)
    if (input.active) turn(-r.x * bend * TURN.x * dt, -r.y * bend * TURN.y * dt)
    pad.buttons.forEach((b, i) => {
      const a = PAD[i],
        on = b.pressed || b.value > 0.35
      if (on && !was[i] && input.active) any = 2
      if (a && on !== (was[i] ?? false)) {
        if (on) {
          input.device = 'pad'
          press(a)
          if (input.active) down.pad.add(a)
        } else down.pad.delete(a)
      }
      was[i] = on
    })
  }

  addEventListener(
    'keydown',
    e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const a = KEYS[e.code],
        walks = e.code in WALK
      if (input.active && !e.repeat && !down.keys.has(e.code)) any = walks && any < 2 ? 1 : 2
      if (input.active && e.code === 'Tab') e.preventDefault()
      if (!a && !walks) return
      if (input.active) {
        e.preventDefault()
        input.device = 'mouse'
      }
      if (a && !e.repeat && !down.keys.has(e.code)) press(a)
      if (input.active) {
        down.keys.add(e.code)
        settle()
      }
    },
    listen,
  )
  addEventListener(
    'keyup',
    e => {
      down.keys.delete(e.code)
      settle()
    },
    listen,
  )
  addEventListener(
    'pointerdown',
    e => {
      last = e.pointerType
      if (last === 'touch') input.device = 'touch'
      else if (input.device === 'touch') input.device = 'mouse'
      if (input.active) any = 2
    },
    { capture: true, ...listen },
  )
  addEventListener(
    'mousedown',
    e => {
      if (!input.active || last === 'touch' || onControl(e)) return
      e.preventDefault()
      input.device = 'mouse'
      if (!isLocked()) {
        input.lock()
        if (refused < 2) return
      }
      const a = MOUSE[e.button]
      if (a) {
        press(a)
        down.mouse.add(a)
      }
    },
    listen,
  )
  addEventListener(
    'mouseup',
    e => {
      const a = MOUSE[e.button]
      if (a) down.mouse.delete(a)
    },
    listen,
  )
  addEventListener(
    'mousemove',
    e => {
      if (!input.active || last === 'touch' || !(isLocked() || refused > 1)) return
      if (skip) {
        skip = false
        return
      }
      if (Math.abs(e.movementX) > JUMP || Math.abs(e.movementY) > JUMP) return
      turn(-e.movementX * PER_PIXEL, -e.movementY * PER_PIXEL)
    },
    listen,
  )
  addEventListener(
    'wheel',
    e => {
      if (!input.active || onControl(e)) return
      const now = performance.now()
      if (now - wheel > 220 && Math.abs(e.deltaY) > 2) {
        wheel = now
        press('swap')
      }
    },
    { passive: true, ...listen },
  )
  addEventListener(
    'contextmenu',
    e => {
      if (input.active) e.preventDefault()
    },
    listen,
  )
  addEventListener('blur', () => input.clear(), listen)
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (silent) asking = false
      if (!isLocked()) {
        down.mouse.clear()
        if (!asking) onLost()
        return
      }
      refused = 0
      skip = true
      if (!input.active) input.unlock()
    },
    listen,
  )
  document.addEventListener(
    'pointerlockerror',
    () => {
      if (silent) asking = false
      refused++
      clearTimeout(again)
      again = setTimeout(() => {
        if (input.active) input.lock()
      }, 1300)
    },
    listen,
  )
  return input
}
