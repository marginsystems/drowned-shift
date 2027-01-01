// Every screen that is not the game itself. The water is the interface's own clock: it rises while the game loads, stands
// halfway up the title in the menu, runs out when the shift starts and closes over everything at the end.
import type { Ctx, Screen, Ui } from '../contract.ts'
import { createCard } from './card.ts'
import { el, svg, toggler, writer } from './dom.ts'
import { ICONS } from './icons.ts'
import { COMBO, type Model } from './model.ts'
import { createSettings } from './settings.ts'
import { TINS, TIN_ORDER, length, money, tell, lastTime } from './words.ts'

type Page = 'loading' | 'menu' | 'pause' | 'over' | 'settings' | 'controls' | 'credits' | 'none'

/** What it does, with keys and mouse, on a pad, on glass. */
const CONTROLS: [string, string, string, string][] = [
  ['Walk', 'W A S D', 'Left stick', 'Left thumb, anywhere on the left'],
  ['Look', 'Mouse', 'Right stick', 'Right thumb, anywhere on the right'],
  ['Shoot', 'Left button', 'Right trigger', 'The big button. Drag on it to aim'],
  ['Aim', 'Right button', 'Left trigger', 'The sight'],
  ['Reload', 'R', 'X', 'The magazine'],
  ['Use, hold to nail planks', 'E or F', 'LB', 'The hand'],
  ['Change weapon', 'Q, 1, 2, wheel', 'Y', 'The arrows'],
  ['Gutting knife with a gun', 'V, middle button', 'RB', 'The knife'],
  ['Swing blade or run saw', 'Left button', 'Right trigger', 'The big button'],
  ['Heavy chop or saw lunge', 'V, middle button', 'RB', 'The knife'],
  ['Run', 'Shift', 'Left stick, press', 'Push the stick past its edge'],
  ['Jump', 'Space', 'A', ''],
  ['Crouch', 'C', 'B', ''],
  ['Pause', 'Escape', 'Start', 'Top right'],
  ['Sound', 'M', '', 'Top right, in the menus'],
]

/** Who made what is not ours. ASSETS.md has every file. The first motion row has to be here: its licence asks for the names. */
const CREDITS: [string, string][] = [
  [
    'The game',
    'Margin Systems. Built with AI agents. Open source under the MIT licence: github.com/marginsystems/drowned-shift',
  ],
  [
    'Walks and runs of the drowned',
    '100STYLE by Ian Mason, Sebastian Starke and Taku Komura, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0). Cut to loops and fitted to our skeleton',
  ],
  ['Falls, blows and climbs', 'Mesh2Motion and Quaternius, CC0'],
  [
    'Arms and hands of the player',
    'First-Person Arm & Hand - Fingerless Gloves by Exactly, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0). New skeleton, skin, gloves and sleeves',
  ],
  ['Bodies and clothes', 'The MakeHuman community, CC0'],
  [
    'The Tallyman',
    'Based on “Service Pistol” by Mateusz Sadek, Poly Haven, CC0. New finish, emblem and lettering by us',
  ],
  [
    'The Netmender',
    'Based on “Sten Submachine Gun - War Quotes” by Moreno Huisman (sketchfab.com/3d-models/sten-submachine-gun-war-quotes-442dc7055e8640a28680da90f1298f9b), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Longshoreman',
    'Based on “Henry Lever-Action Rifle” by Zverev Kirill (sketchfab.com/3d-models/henry-lever-action-rifle-98000c9642354a65b3203f76403128db), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Gaffer',
    'Based on “Harpoon rifle” by Horizzon (sketchfab.com/3d-models/harpoon-rifle-5456adeff51947d5bf66a4563bb3821f), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Distress Call',
    'Based on “Walther Model SLD” by linx_567 (sketchfab.com/3d-models/walther-model-sld-eb4d8175da6e4e3792936724a6b52ea8), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Gullscare',
    'Based on “Ithaca Model 37 Riot Shotgun” by 8sianDude (sketchfab.com/3d-models/ithaca-model-37-riot-shotgun-8caca0af16a74184bb63758f7b58c22a), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Breakwater',
    'Based on “US M1_carbine” by kolstow (sketchfab.com/3d-models/us-m1-carbine-40a95e0d521342589a6127f135ae3c65), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'The Foghorn',
    'Based on “Bren Mk1 LMG” by maximiliaanmaene (sketchfab.com/3d-models/bren-mk1-lmg-df74f7e3720d469e8bf425407e7ddc34), licensed under CC BY 4.0. New finish, emblem and lettering by us',
  ],
  [
    'Dock Cleaver',
    'Adapted from NVIDIA SimReady utensil_knife_cleaver_b01, CC BY 4.0. Grip, blood and lighting by Margin Systems',
  ],
  [
    'The Kelpcutter',
    'Handle and bolster adapted from “Machete” by Ulan Cabanilla, Poly Haven, CC0. Blade by Margin Systems',
  ],
  ['The Keelhauler', 'Model by Margin Systems. Chainsaw recordings by Joseph Sardin, BigSoundBank.com, CC0'],
  ['Surfaces, scanned things and the sky', 'Poly Haven, CC0'],
  [
    'Lettering',
    'Bowlby One and Stardos Stencil by Vernon Adams, IBM Plex Sans Condensed by IBM, Courier Prime by its project authors, SIL Open Font License 1.1',
  ],
]

/** A frame may be refused the pads, and then asking throws. */
function pads() {
  try {
    return navigator.getGamepads?.() ?? []
  } catch {
    return []
  }
}

export function createMenus(ctx: Ctx, model: Model, ui: Pick<Ui, 'on'>, teachAgain: () => void) {
  const titleA = [el('span'), el('span')],
    titleB = [el('span'), el('span')]
  const dry = el('h1', 'title', titleA[0], titleB[0]),
    wet = el('div', 'title', titleA[1], titleB[1])
  wet.setAttribute('aria-hidden', 'true')
  const title = (a: string, b: string) => {
    for (const t of titleA) t.textContent = a
    for (const t of titleB) t.textContent = b
  }
  const water = el('div', 'water', el('div', 'waves'), el('div', 'under', wet)),
    air = el('div', 'air', dry)
  const warp = svg(
    '<svg class="defs" aria-hidden="true"><filter id="drowned" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".006 .045" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter></svg>',
  )

  const button = (text: string, run: () => void, cls = 'plain') => {
    const b = el('button', cls, el('span', '', text))
    b.type = 'button'
    b.addEventListener('click', run)
    return b
  }
  const root = el('div', 'menus')
  const fresh = new Set<string>() // the keys that went down since this page opened
  let screen: Screen = 'loading',
    page: Page = 'loading',
    back: Page = 'menu',
    before = 0,
    told = -1

  // Loading
  const percent = el('b', '', '0%'),
    what = el('span', '', 'Coming in on the ferry'),
    loading = el('section', 'page loading', el('div', 'tidemark', percent, what))
  loading.setAttribute('role', 'progressbar')
  loading.setAttribute('aria-label', 'Loading')
  loading.setAttribute('aria-valuemin', '0')
  loading.setAttribute('aria-valuemax', '100')
  const setPercent = writer(percent),
    setWhat = writer(what),
    warms = toggler(loading, 'warming')
  let done = 0

  // Menu
  const record = el('p', 'record'),
    maker = el('a', 'maker', 'Built by ', el('b', '', 'Mergestorm'))
  maker.href = 'https://mergestorm.ai/?utm_source=drowned-shift&utm_medium=game&utm_campaign=built-by'
  maker.target = '_blank'
  maker.rel = 'noopener'
  // The arcade's frame may open no tab. The page around it may, and OWA.open says true when it has passed the address on. Without it, or after a no, the link opens itself.
  // The link lets go of the focus, so that whoever comes back stands on the main button again.
  const away = (a: HTMLAnchorElement) =>
    a.addEventListener('click', e => {
      a.blur()
      if ((globalThis as { OWA?: { open?(url: string): boolean } }).OWA?.open?.(a.href)) e.preventDefault()
    })
  away(maker)
  const practice = button('Try cleaver + double barrel', () => ui.on.play('practice'), 'practice')
  practice.append(el('small', '', 'Practice · No score'))
  const links = el(
    'div',
    'menu-links',
    button('Settings', () => open('settings')),
    button('Controls', () => open('controls')),
    button('Credits', () => open('credits')),
  )
  const menu = el(
    'section',
    'page menu',
    el(
      'div',
      'acts',
      button('Start the shift', () => ui.on.play(), 'main'),
      practice,
      links,
      maker,
    ),
    record,
  )

  // Pause
  const owned = el('ul', 'owned')
  const restart = button('Start over', () => ui.on.restart())
  const pause = el(
    'section',
    'page pause',
    el(
      'div',
      'acts',
      button('Back to work', () => ui.on.resume(), 'main'),
      button('Settings', () => open('settings')),
      button('Controls', () => open('controls')),
      restart,
      button('Main menu', () => ui.on.quit()),
    ),
    owned,
  )

  // The end
  const card = createCard(12),
    said = el('p', 'said'),
    how = el('p', 'how'),
    mark = el('p', 'mark-to-beat'),
    hint = el('p', 'hint'),
    sums = el('dl', 'sums')
  const againRun = button('Start another shift', () => ui.on.restart(), 'main')
  const over = el(
    'section',
    'page over',
    el(
      'div',
      'tally',
      said,
      how,
      mark,
      sums,
      hint,
      el(
        'div',
        'acts',
        againRun,
        button('Main menu', () => ui.on.quit()),
      ),
    ),
    el('div', 'desk', card.root),
  )

  const settings = createSettings(ctx, () => quiet())
  const settingsPage = el(
    'section',
    'page sub',
    el('h2', '', 'Settings'),
    el('div', 'scroll', settings.root),
    el(
      'div',
      'acts',
      button('Back', () => open(back)),
    ),
  )
  const table = el(
    'table',
    '',
    el(
      'thead',
      '',
      el('tr', '', el('th', '', ''), el('th', 'desk-keys', 'Keyboard and mouse'), el('th', 'pad-keys', 'Gamepad')),
    ),
    el(
      'tbody',
      '',
      ...CONTROLS.map(([a, b, c, d]) =>
        el(
          'tr',
          d ? '' : 'desk-keys',
          el('th', '', a),
          el('td', 'desk-keys', b),
          el('td', 'pad-keys', c),
          el('td', 'glass', d),
        ),
      ),
    ),
  )
  const again = button('Show the first-run help again', () => {
    teachAgain()
    again.firstElementChild!.textContent = 'The help starts over with your next step'
  })
  const controlsPage = el(
    'section',
    'page sub',
    el('h2', '', 'Controls'),
    el('div', 'scroll', table),
    el(
      'div',
      'acts wide',
      button('Back', () => open(back)),
      again,
    ),
  )

  // An address in a credit can be followed to the model it is about.
  const linked = (text: string) =>
    text.split(/(sketchfab\.com\/[\w./-]+)/).map((s, i) => {
      if (i % 2 === 0) return s
      const a = el('a', '', s)
      a.href = 'https://' + s
      a.target = '_blank'
      a.rel = 'noopener'
      away(a)
      return a
    })
  const credits = el(
    'dl',
    'credits',
    ...CREDITS.flatMap(([what, who]) => [el('dt', '', what), el('dd', '', ...linked(who))]),
  )
  const creditsPage = el(
    'section',
    'page sub',
    el('h2', '', 'Credits'),
    el('div', 'scroll', credits),
    el(
      'div',
      'acts',
      button('Back', () => open(back)),
    ),
  )

  const pages: Record<Exclude<Page, 'none'>, HTMLElement> = {
    loading,
    menu,
    pause,
    over,
    settings: settingsPage,
    controls: controlsPage,
    credits: creditsPage,
  }
  // The top left corner belongs to the arcade.
  const sound = el('button', 'sound', svg(ICONS.sound))
  sound.type = 'button'
  const quiet = () => {
    sound.setAttribute('aria-pressed', String(!ctx.settings.muted))
    sound.setAttribute('aria-label', ctx.settings.muted ? 'Turn sound on' : 'Turn sound off')
  }
  const mute = () => {
    ctx.settings.muted = !ctx.settings.muted
    ctx.settings.save()
    quiet()
    settings.read()
  }
  sound.addEventListener('click', mute)
  const turn = el('p', 'turn', svg(ICONS.phone), el('span', '', 'Wider view: hold the phone sideways'))
  // It stands from the first picture on, in the same place while the game loads and in the menu: there is lightning behind the menu
  // already. It is not a part of the loading page, whose content a screen reader leaves out.
  const flashes = el(
    'p',
    'flashes',
    el('b', '', 'Warning: flashing lights'),
    el(
      'span',
      '',
      el('span', 'which', 'Gunfire, lightning and failing lamps flash in this game. '),
      'This can set off seizures in people with photosensitive epilepsy. Normal shooting can flash more than is recommended for them; “Fewer flashes” cuts that down, but is no guarantee. If you feel unwell, stop playing.',
    ),
  )
  // The switch of the settings again, where those it is for read about the flashes. Only in the menu, and where there is room.
  const less = button('', () => {
      ctx.settings.fewerFlashes = !ctx.settings.fewerFlashes
      ctx.settings.save()
      dim()
    }),
    dim = () => {
      less.firstElementChild!.textContent = 'Fewer flashes: ' + (ctx.settings.fewerFlashes ? 'on' : 'off')
    }
  flashes.append(less)
  // Tab goes by this order: from the menu to the switch.
  root.append(warp, el('div', 'shade'), air, water, ...Object.values(pages), flashes, sound, turn)

  // A list that goes on fades out at its lower edge: a phone shows no scroll bar.
  const lists = [...root.querySelectorAll<HTMLElement>('.scroll')],
    fade = () => {
      for (const l of lists) l.classList.toggle('overflowing', l.scrollTop + l.clientHeight < l.scrollHeight - 4)
    },
    sized = new ResizeObserver(fade)
  for (const l of lists) {
    l.addEventListener('scroll', fade, { passive: true })
    sized.observe(l)
    sized.observe(l.firstElementChild!)
  }

  function open(next: Page) {
    const from = page
    page = next
    root.dataset.from = from
    root.dataset.page = next
    fresh.clear()
    root.dataset.device = ctx.input.device
    quiet()
    dim()
    less.inert = next !== 'menu'
    for (const [name, node] of Object.entries(pages)) {
      const on = name === next
      node.classList.toggle('on', on)
      node.inert = !on
    }
    if (next === 'none') {
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      return
    }
    if (next === 'settings') settings.read()
    // Coming back, the button that led away has the focus again.
    const node = pages[next],
      again =
        (from === 'settings' || from === 'controls' || from === 'credits') &&
        [...node.querySelectorAll('button')].find(b => b.textContent?.toLowerCase() === from)
    aim(again || node.querySelector<HTMLElement>('.main') || first(node))
  }
  const stops = (node: HTMLElement) =>
    [
      ...node.querySelectorAll<HTMLElement>('button,input,.credits a'),
      ...(node === menu && less.checkVisibility() ? [less] : []),
    ].filter(n => !(n instanceof HTMLInputElement && n.type === 'radio' && !n.checked))
  const first = (node: HTMLElement) => stops(node).find(n => n.localName !== 'a')

  function tellEnd() {
    const r = model.result(),
      t = tell(r.before ? r : { ...r, before: { tide: before, scrip: 0 } })
    told = model.version
    said.textContent = t.said
    how.textContent = t.how
    mark.textContent = ctx.practice ? 'Practice run. Scores and records stay unchanged.' : t.mark
    hint.textContent = t.next
    againRun.firstElementChild!.textContent = ctx.practice ? 'Practice again' : 'Start another shift'
    // A number that beats the last run says what it was then.
    const rows: [string, string, string][] = [
      ['On shift', length(r.seconds), lastTime(r.seconds, r.past?.seconds, length)],
      ['Scrip', money(r.scrip), lastTime(r.scrip, r.past?.scrip)],
      ['Put down', money(r.kills), lastTime(r.kills, r.past?.kills)],
      ['In the head', money(r.headshots), lastTime(r.headshots, r.past?.headshots)],
    ]
    if (r.combo >= COMBO.from) rows.push(['Best combo', money(r.combo), lastTime(r.combo, r.past?.combo)])
    if (r.streak > 1) rows.push(['Longest streak', money(r.streak), lastTime(r.streak, r.past?.streak)])
    sums.replaceChildren(
      ...rows.map(([what, now, then], i) => {
        const n = el('div', '', el('dt', '', what), el('dd', '', now), ...(then ? [el('dd', 'then', then)] : []))
        n.style.setProperty('--i', String(i))
        return n
      }),
    )
    card.draw(model.rows, true)
  }

  function show(next: Screen) {
    screen = next
    // The record to beat is the one from before this run: rules has the new one by the time this page opens.
    if (next !== 'over') before = ctx.rules?.best?.tide ?? 0
    if (next === 'loading') title('Drowned', 'Shift')
    if (next === 'menu') {
      title('Drowned', 'Shift')
      const best = ctx.rules.best
      record.textContent = best?.tide ? `Longest shift: tide ${best.tide}, ${money(best.scrip)} scrip earned` : ''
    }
    if (next === 'pause') {
      title('Paused', '')
      restart.firstElementChild!.textContent = ctx.practice ? 'Restart practice' : 'Start over'
      owned.replaceChildren(
        ...TIN_ORDER.filter(id => ctx.rules.perks.has(id)).map(id =>
          el('li', '', el('b', '', TINS[id].name), el('span', '', TINS[id].does)),
        ),
      )
    }
    if (next === 'over') {
      title('Drowned', '')
      tellEnd()
    }
    back = next === 'pause' ? 'pause' : 'menu'
    open(next === 'play' ? 'none' : next)
  }

  // The arcade's frame may only take the focus once somebody has clicked into it. Until then nothing asks for it.
  function aim(to: HTMLElement | null | undefined) {
    if (document.hasFocus()) to?.focus({ preventScroll: true })
  }
  addEventListener('focus', () => {
    const node = page === 'none' ? null : pages[page]
    if (node && !node.contains(document.activeElement) && document.activeElement !== less)
      aim(node.querySelector<HTMLElement>('.main') || first(node))
  })

  // Keys and pad walk through the page the same way.
  function step(by: number) {
    const node = page === 'none' ? null : pages[page]
    if (!node) return
    const all = stops(node),
      at = all.indexOf(document.activeElement as HTMLElement)
    const to = all[at < 0 ? 0 : (at + by + all.length) % all.length]
    aim(to)
    // In a list that is longer than its window, the window comes along.
    const list = to?.closest('.scroll')
    if (!list) return
    const a = to!.getBoundingClientRect(),
      b = list.getBoundingClientRect()
    list.scrollTop += a.top < b.top ? a.top - b.top - 8 : a.bottom > b.bottom ? a.bottom - b.bottom + 8 : 0
  }
  function change(by: number) {
    const at = document.activeElement
    if (!(at instanceof HTMLInputElement)) {
      step(by)
      return
    }
    if (at.type === 'range') {
      if (by > 0) at.stepUp()
      else at.stepDown()
      at.dispatchEvent(new Event('input', { bubbles: true }))
    } else if (at.type === 'checkbox') at.click()
    else {
      const all = [...at.closest('.choice')!.querySelectorAll('input')],
        to = all[Math.min(all.length - 1, Math.max(0, all.indexOf(at) + by))]
      if (to !== at) {
        to.focus()
        to.click()
      }
    }
  }
  const isSub = () => page === 'settings' || page === 'controls' || page === 'credits'
  function leave() {
    if (isSub()) open(back)
  }
  // Before the first click into the arcade's frame nothing has the focus. The pad then means the main button.
  function press() {
    const at = document.activeElement
    if (at instanceof HTMLElement && root.contains(at)) at.click()
    else if (page !== 'none') pages[page].querySelector<HTMLElement>('.main')?.click()
  }
  const byKeys = (on: boolean) => {
    document.documentElement.classList.toggle('keys', on)
  }
  addEventListener(
    'keydown',
    e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // Whoever dies while they walk or jump still holds the key when the end comes, and the browser repeats it. It was not pressed
      // on this page, so it does nothing here, or the next run would begin before anybody has seen how this one ended.
      if (!e.repeat) fresh.add(e.code)
      else if (page !== 'none' && !fresh.has(e.code)) {
        e.preventDefault()
        return
      }
      if (e.code === 'KeyM' && !e.repeat) {
        mute()
        return
      }
      if (page === 'none' || page === 'loading') return
      if (e.code === 'Tab') {
        byKeys(true)
        return
      }
      const sub = isSub()
      const act = (
        {
          ArrowUp: () => step(-1),
          ArrowDown: () => step(1),
          ArrowLeft: () => change(-1),
          ArrowRight: () => change(1),
          KeyW: () => step(-1),
          KeyS: () => step(1),
          Escape: leave,
        } as Record<string, () => void>
      )[e.code]
      // On a page inside the pause, Escape goes back to the pause. Core would take it for the end of the pause.
      if (act) {
        byKeys(true)
        act()
        e.preventDefault()
        if (e.code !== 'Escape' || sub) e.stopPropagation()
      } else if (e.code === 'Enter' && document.activeElement instanceof HTMLInputElement && !e.repeat) {
        byKeys(true)
        press()
        e.preventDefault()
      }
    },
    { capture: true },
  )
  // The finger that opened a page lifts over it, and the browser calls that a click on whatever has come to lie there. It is not one.
  let pressedOn: Page = page
  addEventListener(
    'pointerdown',
    () => {
      byKeys(false)
      pressedOn = page
    },
    { capture: true },
  )
  root.addEventListener(
    'click',
    e => {
      if (e.detail && pressedOn !== page) {
        e.stopPropagation()
        e.preventDefault()
      }
    },
    { capture: true },
  )
  addEventListener(
    'pointermove',
    e => {
      if (e.movementX || e.movementY) byKeys(false)
    },
    { passive: true },
  )

  // Core hears Start and Escape in every screen. The rest of the pad is asked here, once per frame, only in the menus. A button that was already down when the page opened does not count.
  let was = 0xffff,
    repeat = 0
  function pad(dt: number) {
    if (page === 'none' || page === 'loading') {
      was = 0xffff
      return
    }
    let now = 0
    for (const g of pads()) {
      if (!g) continue
      const on = (i: number) => g.buttons[i]?.pressed
      if (on(0)) now |= 1
      if (on(1)) now |= 2
      if (on(12) || g.axes[1] < -0.55) now |= 8
      if (on(13) || g.axes[1] > 0.55) now |= 16
      if (on(14) || g.axes[0] < -0.55) now |= 32
      if (on(15) || g.axes[0] > 0.55) now |= 64
    }
    let fresh = now & ~was
    if (now & 120 && (now & 120) === (was & 120)) {
      repeat -= dt
      if (repeat < 0) {
        fresh |= now & 120
        repeat = 0.09
      }
    } else repeat = 0.4
    was = now
    if (!fresh) return
    byKeys(true)
    if (fresh & 8) step(-1)
    if (fresh & 16) step(1)
    if (fresh & 32) change(-1)
    if (fresh & 64) change(1)
    if (fresh & 1) press()
    else if (fresh & 2) {
      if (page === 'pause') ui.on.resume()
      else leave()
    }
  }

  title('Drowned', 'Shift')
  open('loading')
  return {
    root,
    show,
    progress(part: number, label: string) {
      done = Math.max(done, Math.min(1, Number.isFinite(part) ? part : 0))
      const p = Math.floor(done * 100 + 1e-6)
      root.style.setProperty('--done', done.toFixed(3))
      setPercent(p + '%')
      loading.setAttribute('aria-valuenow', String(p))
      // All is here, and the shaders are built. Nobody knows how far that is, so there is no number. A word about a failure comes first.
      const warming = done === 1 && !('failed' in document.body.dataset)
      warms(warming)
      if (warming) setWhat('Warming up the lamps')
      else if (label) setWhat(label)
    },
    frame(dt: number) {
      pad(dt)
      if (screen === 'over' && told !== model.version) tellEnd()
    },
  }
}
