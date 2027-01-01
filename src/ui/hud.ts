// The HUD. It is built once; after that only what has changed is written.
import type { Ctx, PickupId } from '../contract.ts'
import {
  ARC_LIFE,
  CARD_LIFE,
  COMBO,
  GAIN_LIFE,
  MARK_LIFE,
  NEWS_LIFE,
  NO_LIFE,
  coneRadius,
  fewLeft,
  type Model,
} from './model.ts'
import { createCard } from './card.ts'
import { counter, el, styler, svg, toggler, writer } from './dom.ts'
import { ICONS } from './icons.ts'
import { createForeman } from './foreman.ts'
import type { Teacher } from './teach.ts'
import { FINDS, FIND_ORDER, TINS, TIN_ORDER, money } from './words.ts'

const percent = (n: number) => (n * 100).toFixed(1) + '%',
  px = (n: number) => n.toFixed(1) + 'px',
  plain = (n: number) => n.toFixed(3)

/** A mechanical counter: wheels of digits behind a window, which roll to the number. */
function createWheels(most: number) {
  const root = el('div', 'wheels'),
    wheels = Array.from({ length: most }, () => {
      const strip = el('div', 'strip')
      for (let d = 0; d <= 9; d++) strip.append(el('b', '', String(d)))
      const wheel = el('div', 'wheel', strip)
      root.append(wheel)
      return { hide: toggler(wheel, 'hide'), roll: styler(strip, '--d', 0.5, String) }
    })
  let last = -1,
    lastSize = -1
  return {
    root,
    set(n: number, size: number) {
      if (n === last && size === lastSize) return
      last = n
      lastSize = size
      const digits = Math.max(size > 99 || n > 99 ? 3 : 2, 1)
      for (let i = 0, rest = Math.min(999, Math.max(0, Math.round(n))); i < most; i++) {
        const w = wheels[most - 1 - i]
        w.hide(i >= digits)
        w.roll(rest % 10)
        rest = Math.floor(rest / 10)
      }
      root.setAttribute('aria-label', String(n))
    },
  }
}

export function createHud(ctx: Ctx, model: Model, teacher: Teacher) {
  const { hud, arcs, gains, combo } = model
  const foreman = createForeman(ctx)
  const cause = el('span'),
    paid = el('b'),
    chain = el('i')
  const stamp = el('div', 'bounty', chain, cause, paid)
  const stampOn = toggler(stamp, 'on'),
    setCause = writer(cause),
    setBounty = counter(paid, n => '+' + n)
  const setChain = counter(chain, n => (n < 2 ? '' : '×' + n)),
    setAge = styler(stamp, '--age', 0.02, plain)

  // Aim
  const cross = el('div', 'cross', el('i'), el('i'), el('i'), el('i'), el('u'))
  const setCone = styler(cross, '--r', 0.3, px),
    setCross = styler(cross, 'opacity', 0.02, plain)
  const mark = el('div', 'mark')
  mark.append(
    svg(
      '<svg viewBox="-24 -24 48 48"><path class="half" d="M-5.2-11.8A12.9 12.9 0 0 0-5.2 11.8M5.2-11.8A12.9 12.9 0 0 1 5.2 11.8"/><circle class="ring" r="12.9"/><path class="spokes" d="M-12.5-12.5-18-18M12.5-12.5 18-18M-12.5 12.5-18 18M12.5 12.5 18 18"/></svg>',
    ),
  )
  const setMark = styler(mark, 'opacity', 0.02, plain),
    setMarkSize = styler(mark, '--s', 0.01, plain)
  let kind = ''
  const arcView = arcs.map(() => {
    const n = el(
      'div',
      'arc',
      svg(
        '<svg viewBox="-50 -106 100 24"><path d="M-43.8-89.9A100 100 0 0 1 43.8-89.9 241 241 0 0 0-43.8-89.9Z"/></svg>',
      ),
    )
    return { n, turn: styler(n, '--a', 0.01, v => v.toFixed(3) + 'rad'), see: styler(n, 'opacity', 0.02, plain) }
  })

  // Prompt
  const keyText = el('span'),
    key = el('kbd', '', keyText),
    label = el('span', 'what'),
    price = el('span', 'price'),
    cost = el('b'),
    short = el('em')
  price.append(svg(ICONS.token), cost)
  const prompt = el('div', 'prompt', el('span', 'long', 'Hold'), key, svg(ICONS.hand), label, price, short)
  const promptOn = toggler(prompt, 'on'),
    promptBroke = toggler(prompt, 'broke'),
    promptNo = toggler(prompt, 'no'),
    promptFree = toggler(prompt, 'free'),
    promptHold = toggler(prompt, 'hold')
  const setKey = writer(keyText),
    setLabel = writer(label),
    setCost = counter(cost, money),
    setShort = counter(short, n => (n < -1 ? 'full' : n < 0 ? 'not now' : n ? money(n) + ' short' : '')),
    setHeld = styler(prompt, '--held', 0.005, percent),
    setNo = styler(prompt, '--no', 0.2, px)

  // Tide staff
  const tideNo = el('b'),
    leftNo = el('b'),
    leftWord = el('span'),
    float = el('div', 'float', leftNo, leftWord),
    specialName = el('b'),
    specialMore = el('span'),
    special = el('div', 'special', specialName, specialMore),
    water = el('div', 'sea')
  const staff = el(
    'div',
    'staff',
    el('div', 'plate', el('span', '', 'Tide'), tideNo),
    el('div', 'gauge', el('div', 'scale', water), float),
    special,
  )
  const setTide = counter(tideNo),
    setLeft = writer(leftNo),
    setLeftWord = writer(leftWord),
    setSpecial = writer(specialName),
    setSpecialMore = writer(specialMore),
    specialOn = toggler(special, 'on'),
    setSea = styler(staff, '--sea', 0.002, plain),
    slackOn = toggler(staff, 'slack'),
    noTide = toggler(staff, 'none')
  let level = 0

  // Purse and body
  const total = el('b'),
    purse = el('div', 'purse', svg(ICONS.token), total),
    setTotal = counter(total, money),
    purseNo = toggler(purse, 'no')
  const gainView = gains.map(() => {
    const n = el('i', 'gain')
    purse.append(n)
    return {
      n,
      set: counter(n, v => (v < 0 ? '−' : '+') + money(Math.abs(v))),
      see: styler(n, 'opacity', 0.02, plain),
      move: styler(n, '--y', 0.01, plain),
      minus: toggler(n, 'minus'),
    }
  })
  const healthNo = el('b'),
    tin = el('div', 'tin', el('div', 'lid'), el('div', 'roll'), healthNo)
  const setHealth = counter(healthNo),
    setLid = styler(tin, '--h', 0.004, plain),
    setLong = styler(tin, '--long', 0.01, plain),
    low = toggler(tin, 'low'),
    calm = toggler(tin, 'calm')
  let since = 0
  const shelf = el('div', 'tins'),
    tinView = TIN_ORDER.map(id => {
      const n = el('div', 'lid ' + id, svg(ICONS[id]))
      n.setAttribute('role', 'img')
      n.setAttribute('aria-label', TINS[id].name)
      shelf.append(n)
      return { id, on: toggler(n, 'on') }
    })

  // Gun
  const wheels = createWheels(3),
    reserve = el('b'),
    spare = el('span', '', 'spare'),
    gunName = el('div', 'name'),
    other = el('span'),
    otherKey = el('kbd', '', 'Q'),
    second = el('div', 'other', otherKey, other)
  const gun = el('div', 'gun', gunName, el('div', 'count', wheels.root, el('div', 'spare', reserve, spare)), second)
  const setReserve = writer(reserve),
    setSpare = writer(spare),
    bare = toggler(gun, 'bare'),
    setGun = writer(gunName),
    setOther = writer(other),
    gunOn = toggler(gun, 'on'),
    otherOn = toggler(second, 'on'),
    few = toggler(gun, 'few'),
    dry = toggler(gun, 'dry'),
    loading = toggler(gun, 'loading'),
    setLoad = styler(gun, '--load', 0.01, percent)

  // A combo: a brass tag with the number stamped in. The water rises over it, and when it is under, the time is up.
  const tagNo = el('b'),
    tagPaid = el('b'),
    tagPay = el('div', 'pay', svg(ICONS.token), tagPaid),
    tag = el('div', 'combo', el('div', 'disc', el('div', 'flood'), tagNo), el('span', '', 'in a row'), tagPay)
  const setTag = counter(tagNo),
    setPaid = counter(tagPaid, n => '+' + money(n)),
    tagWasPaid = toggler(tag, 'paid'),
    tagOn = toggler(tag, 'on'),
    tagOver = toggler(tag, 'over'),
    tagMany = toggler(tag, 'many'),
    setTime = styler(tag, '--time', 0.004, plain),
    setGrow = styler(tag, '--grow', 0.005, plain),
    setKick = styler(tag, '--kick', 0.005, plain)
  tag.setAttribute('aria-hidden', 'true')

  // Finds that run, news, card
  const finds = el('div', 'finds'),
    findView = FIND_ORDER.map(id => {
      const secs = el('b'),
        n = el('div', 'tag', svg(ICONS[id]), el('span', '', FINDS[id].name), secs)
      finds.append(n)
      return {
        id,
        on: toggler(n, 'on'),
        set: counter(secs, v => v + ' s'),
        part: styler(n, '--left', 0.005, percent),
        most: 0,
        soon: toggler(n, 'soon'),
      }
    })
  const newsHead = el('b'),
    newsMore = el('span'),
    news = el('div', 'news', newsHead, newsMore),
    setNews = writer(newsHead),
    setMore = writer(newsMore),
    newsOn = toggler(news, 'on')
  news.setAttribute('role', 'status')
  // A tide comes in, or was held: its number in the letters of the title, and the water rises through them or runs off.
  const words = [0, 1].map(() => {
    const word = el('span'),
      tail = el('span')
    return { word: writer(word), tail: writer(tail), line: el('div', 'word', word, ' ', tail) }
  })
  const wet = el('div', 'lo', words[1].line),
    callHead = el('b'),
    callMore = el('span'),
    call = el(
      'div',
      'call',
      el('div', 'big', words[0].line, wet, el('div', 'top')),
      el('div', 'more', callHead, callMore),
    )
  const callOn = toggler(call, 'on'),
    callHeld = toggler(call, 'held'),
    setCallHead = writer(callHead),
    setCallMore = writer(callMore)
  call.setAttribute('role', 'status')
  wet.setAttribute('aria-hidden', 'true')
  const card = createCard(5),
    cardBox = el('div', 'slot', card.root),
    cardOn = toggler(cardBox, 'on')
  let drawn = -1

  // One line of help. {R} in it is a key.
  const helpLine = el('span'),
    help = el('div', 'help', helpLine),
    helpOn = toggler(help, 'on'),
    helpDone = toggler(help, 'done')
  let said = ''
  help.setAttribute('role', 'status')
  function teach(line: string) {
    helpOn(line !== '')
    helpDone(teacher.done)
    if (!line || line === said) return
    said = line
    helpLine.replaceChildren(
      ...line
        .split(/(\{[^}]+\})/)
        .filter(Boolean)
        .map(t => (t[0] === '{' ? el('kbd', '', t.slice(1, -1)) : t)),
    )
  }

  const root = el(
    'div',
    'hud',
    cross,
    ...arcView.map(a => a.n),
    mark,
    prompt,
    staff,
    el('div', 'body', shelf, purse, tin),
    gun,
    tag,
    finds,
    news,
    call,
    help,
    cardBox,
  )
  root.append(foreman.root, stamp)

  const gone = toggler(root, 'gone'),
    thumbs = toggler(root, 'thumbs')

  function draw(dt: number) {
    const touch = ctx.input.device === 'touch',
      calls = hud.callAge < hud.callLife
    foreman.draw(dt, !hud.down && !calls && hud.newsAge >= NEWS_LIFE)
    const fresh = hud.stampAge < 0.85 && !hud.down && !hud.away
    stampOn(fresh)
    if (fresh) {
      setChain(hud.chain)
      setCause(hud.stamp)
      setBounty(hud.bounty)
      setAge(ctx.settings.cinematic && !ctx.settings.fewerFlashes ? hud.stampAge / 0.85 : 0.3)
    }
    // With thumbs a tide is announced where the help stands.
    gone(hud.over)
    thumbs(touch)
    teach(hud.down || hud.prompt || (touch && calls) ? '' : teacher.line)
    // Aim
    if (cross.hidden !== hud.hideAim) cross.hidden = mark.hidden = hud.hideAim
    setCone(Math.min(innerHeight * 0.4, Math.max(3, coneRadius(hud.spread, ctx.camera.fov, innerHeight))))
    setCross(hud.down ? 0 : hud.weapon ? Math.max(0, 1 - hud.aiming * 1.8) * (hud.reload ? 0.35 : 1) : 0.4)
    const life = MARK_LIFE[hud.mark],
      t = hud.markAge / life
    if (t < 1 && kind !== hud.mark) {
      kind = hud.mark
      mark.dataset.kind = kind
    }
    setMark(t < 1 ? 1 - t * t * t : 0)
    setMarkSize(t < 1 ? 1.25 - 0.25 * Math.min(1, t * 4) : 1)
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i],
        on = a.age < ARC_LIFE
      if (on) arcView[i].turn(a.bearing)
      arcView[i].see(on ? (0.55 + 0.45 * a.hard) * Math.min(1, (ARC_LIFE - a.age) / 0.7) : 0)
    }

    // Prompt
    const p = hud.prompt
    promptOn(!!p)
    if (p) {
      setKey(ctx.input.device === 'pad' ? 'LB' : 'E')
      setLabel(p.label)
      promptFree(p.cost <= 0)
      setCost(Math.max(0, p.cost))
      setShort(hud.refused ? (p.kind === 'ammo' ? -2 : -1) : hud.short)
      promptBroke(hud.broke)
      promptNo(hud.refused)
      promptHold(p.hold > 0)
    }
    setHeld(hud.progress)
    // Pressed, and nothing happened: the prompt shakes its head, and when it was the price, the purse says so.
    const no = hud.noAge < NO_LIFE
    setNo(no ? Math.sin(hud.noAge * 42) * 7 * (1 - hud.noAge / NO_LIFE) : 0)
    purseNo(no && hud.noScrip)

    // Tide staff: the water glides to its height
    const gap = hud.level - level
    level = Math.abs(gap) < 0.002 ? hud.level : level + gap * Math.min(1, dt * 5)
    setSea(level)
    setTide(hud.tide)
    setSpecial(hud.special)
    setSpecialMore(hud.specialMore)
    specialOn(hud.special !== '')
    noTide(hud.tide === 0)
    slackOn(!hud.rising)
    if (hud.rising) {
      setLeft(String(hud.left))
      setLeftWord('')
    } else {
      setLeft(hud.slack === null ? '' : Math.ceil(hud.slack) + ' s')
      setLeftWord('slack water')
    }

    // Purse and body
    setTotal(hud.scrip)
    for (let i = 0; i < gains.length; i++) {
      const g = gains[i],
        v = gainView[i],
        on = g.age < GAIN_LIFE
      if (on) {
        v.set(g.amount)
        v.minus(g.amount < 0)
        v.move(g.age / GAIN_LIFE)
      }
      v.see(on ? Math.min(1, (GAIN_LIFE - g.age) / 0.45) : 0)
    }
    const h = Math.min(1, hud.health / hud.maxHealth)
    since = h < 1 ? 0 : since + dt
    setHealth(Math.ceil(hud.health))
    setLid(h)
    setLong(Math.min(2, hud.maxHealth / 100))
    low(h <= 0.35)
    calm(since > 2.5)
    for (const v of tinView) v.on(ctx.rules.perks.has(v.id))

    // Gun
    gunOn(!!hud.weapon)
    if (hud.weapon) {
      setGun(hud.weapon)
      bare(hud.bare)
    }
    // What has no rounds keeps the last numbers while they fold away.
    if (hud.weapon && !hud.bare) {
      wheels.set(hud.mag, hud.magSize)
      setReserve(hud.fuel ? '%' : String(hud.reserve))
      setSpare(hud.fuel ? 'fuel' : 'spare')
      few(fewLeft(hud.mag, hud.magSize))
      dry(hud.mag + hud.reserve === 0)
      loading(hud.reload > 0)
      setLoad(hud.reload)
    }
    otherOn(!!hud.other)
    if (hud.other) setOther(hud.other)

    // Combo
    tagOn(combo.count > 0)
    if (combo.count) {
      const kick = Math.max(0, 1 - combo.kick / 0.24)
      setTag(combo.count)
      tagMany(combo.count > 99)
      tagOver(combo.over)
      setTime(combo.over ? 1 : combo.left)
      setGrow(1 + 0.3 * Math.min(1, (combo.count - COMBO.from) / 12))
      setKick(1 + 0.24 * kick * kick)
      tagWasPaid(combo.over && combo.paid > 0)
      setPaid(combo.paid)
    }

    // Finds, news, card
    for (const v of findView) {
      const s = ctx.rules.buffs.get(v.id as PickupId) ?? 0,
        on = s > 0
      v.on(on)
      if (on) {
        v.most = Math.max(v.most, s)
        v.set(Math.ceil(s))
        v.part(s / v.most)
        v.soon(s < 5)
      } else v.most = 0
    }
    if (hud.newsAge < NEWS_LIFE) {
      setNews(hud.news)
      setMore(hud.newsMore)
    }
    newsOn(hud.newsAge < NEWS_LIFE)
    if (calls) {
      for (const w of words) {
        w.word(hud.call)
        w.tail(hud.callTail)
      }
      setCallHead(hud.callHead)
      setCallMore(hud.callMore)
      callHeld(hud.callTail !== '')
    }
    callOn(calls)
    cardOn(hud.cardAge < CARD_LIFE)
    if (drawn !== model.version && hud.cardAge < CARD_LIFE) {
      drawn = model.version
      card.draw(model.rows)
    }
  }
  return { root, draw }
}
