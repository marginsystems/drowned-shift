// How heavy the game may get. The stations were one piece of 260,000 triangles that was drawn from everywhere, and 1.3 GB of pictures were on the graphics card. That once
// made a laptop with 8 GB freeze for seconds, and nothing had said so. Neither number depends on the graphics card, so they are the same here.
import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import type { Light } from 'three'

interface Picture {
  width: number
  height: number
  videoWidth?: number
  videoHeight?: number
  naturalWidth?: number
  naturalHeight?: number
}
type Named =
  | 'bindTexture'
  | 'texStorage2D'
  | 'texStorage3D'
  | 'texImage3D'
  | 'generateMipmap'
  | 'compressedTexImage2D'
  | 'compressedTexSubImage2D'
  | 'compressedTexImage3D'
  | 'compressedTexSubImage3D'
  | 'copyTexImage2D'
  | 'deleteTexture'
  | 'framebufferTexture2D'
  | 'framebufferTextureLayer'
  | 'drawArrays'
  | 'drawArraysInstanced'
  | 'drawElements'
  | 'drawElementsInstanced'
  | 'drawRangeElements'
  | 'bindBuffer'
  | 'deleteBuffer'
  | 'bindRenderbuffer'
  | 'renderbufferStorage'
  | 'renderbufferStorageMultisample'
  | 'deleteRenderbuffer'
/** What each call of a graphics context comes with. The sixth of texImage2D is the border when there is a size, and the picture when there is none. */
export type Calls = { [K in Named]: Parameters<WebGL2RenderingContext[K]> } & {
  texImage2D: [kind: number, level: number, f: number, w: number, h: number, o: Picture, ...more: unknown[]]
  bufferData: [kind: number, src: number | ArrayBufferView | null, use: number]
}
export type Methods<K extends string> = Record<K, (...a: unknown[]) => unknown>
type List = Int32Array | number[]
type Lists<A> = { [I in keyof A]: A[I] extends number ? number : List }
type Batches = { [K in keyof WEBGL_multi_draw]: Lists<Parameters<WEBGL_multi_draw[K]>> }
interface Level {
  kind: number
  level: number
  f: number
  w: number
  h: number
  d: number
}
interface Piece {
  name: string
  all: number
  draws: number
  one: number
}

declare global {
  interface Window {
    __drawn: { triangles: number; largest: number }
    __card(): { pictures: number; unknown: string[] }
  }
}

/** They stand just above what the game has. They go down when it gets lighter, and never up without a reason in the pull request.
 *  frame: triangles of one frame, all its passes together: the picture, the shadows and the mirror in wet floors, which has the rooms once more.
 *  aside: triangles that the parts draw for themselves in one frame, on top of that. When a door has opened, the lamps look anew at how far their light goes, for 42 frames.
 *  piece: triangles of one draw. A larger one cannot be left out where only a corner of it is in sight.
 *  pictures: megabytes on the graphics card with their smaller levels, without what is drawn into, as that grows with the window.
 *  Raised from 700 to 750 MB after main grew from 668 MB (d825022) to 715 MB with the opening shots and new weapons (15bc853..dbb4936). */
export const LIMITS = { frame: 900_000, aside: 250_000, piece: 160_000, pictures: 750 }

/** Before the page is opened: keeps the size of every picture on the graphics card, and of what is drawn. */
export function count() {
  const G = WebGL2RenderingContext.prototype as unknown as Methods<keyof Calls | 'getExtension'>,
    now: Record<number, WebGLTexture | null> = {},
    card = new Map<WebGLTexture | null, Map<string, Level>>(),
    target = new Set<WebGLTexture | null>(),
    unknown = new Set<string>()
  // Bytes of a point, by the format it is stored in.
  const BYTES: Record<number, number> = {
    0x8229: 1,
    0x822b: 2,
    0x822d: 2,
    0x81a5: 2,
    0x1908: 4,
    0x8236: 4,
    0x8058: 4,
    0x8c43: 4,
    0x8c3a: 4,
    0x8c3d: 4,
    0x8059: 4,
    0x822e: 4,
    0x822f: 4,
    0x81a6: 4,
    0x8cac: 4,
    0x88f0: 4,
    0x881a: 8,
    0x8230: 8,
    0x8cad: 8,
    0x8814: 16,
  }
  const per = (f: number) => {
    if (!(f in BYTES)) unknown.add('0x' + f.toString(16))
    return BYTES[f] ?? 4
  }
  const on = <K extends keyof Calls>(name: K, see: (a: Calls[K]) => void) => {
    const was = G[name]
    G[name] = function (...a) {
      see(a as Calls[K])
      return was.apply(this, a)
    }
  }
  // Every level of every side of a picture, whichever way it got its size. A cube is bound as one and filled side by side.
  const bound = (kind: number) => now[kind >= 0x8515 && kind <= 0x851a ? 0x8513 : kind],
    fixed = new Set<WebGLTexture | null>()
  const put = (kind: number, level: number, f: number, w: number, h: number, d: number) => {
    const t = bound(kind),
      all = card.get(t) ?? new Map<string, Level>()
    card.set(t, all)
    all.set(`${kind} ${level}`, { kind, level, f, w, h, d })
  }
  const below = (kind: number, n: number, f: number, w: number, h: number, d: number) => {
    for (let i = 0; i < n; i++)
      put(kind, i, f, Math.max(1, w >> i), Math.max(1, h >> i), kind === 0x806f ? Math.max(1, d >> i) : d)
  }
  on('bindTexture', ([kind, t]) => {
    now[kind] = t
  })
  on('texStorage2D', ([kind, n, f, w, h]) => {
    fixed.add(now[kind])
    for (let i = 0; i < (kind === 0x8513 ? 6 : 1); i++) below(kind === 0x8513 ? 0x8515 + i : kind, n, f, w, h, 1)
  })
  on('texStorage3D', ([kind, n, f, w, h, d]) => {
    fixed.add(now[kind])
    below(kind, n, f, w, h, d)
  })
  on('texImage2D', a => {
    const [kind, level, f, w, h, o] = a
    if (a.length > 6) put(kind, level, f, w, h, 1)
    else put(kind, level, f, o.videoWidth ?? o.naturalWidth ?? o.width, o.videoHeight ?? o.naturalHeight ?? o.height, 1)
  }) // with a size, or with an image that has one
  on('texImage3D', ([kind, level, f, w, h, d]) => put(kind, level, f, w, h, d))
  on('generateMipmap', ([kind]) => {
    if (!fixed.has(now[kind]))
      for (const { kind: side, level, f, w, h, d } of [...(card.get(now[kind])?.values() ?? [])])
        if (!level) below(side, 1 + Math.floor(Math.log2(Math.max(w, h, side === 0x806f ? d : 1))), f, w, h, d)
  })
  for (const name of ['compressedTexImage2D', 'compressedTexImage3D', 'copyTexImage2D'] as const)
    on(name, () => unknown.add(name))
  on('deleteTexture', ([t]) => {
    card.delete(t)
    fixed.delete(t)
  })
  on('framebufferTexture2D', a => target.add(a[3]))
  on('framebufferTextureLayer', a => target.add(a[2]))
  // Every triangle that is drawn, whoever draws it, and the largest thing since somebody set it to 0. Many of a kind in one draw are one thing: each of them is small, or is left out by itself.
  const all = (window.__drawn = { triangles: 0, largest: 0 }),
    some = (mode: number, points: number) =>
      mode === 4 ? points / 3 : mode === 5 || mode === 6 ? Math.max(0, points - 2) : 0
  const drawn = (mode: number, points: number, copies = 1) => {
    all.triangles += some(mode, points) * copies
    all.largest = Math.max(all.largest, some(mode, points))
  }
  on('drawArrays', ([mode, , n]) => drawn(mode, n))
  on('drawArraysInstanced', ([mode, , n, copies]) => drawn(mode, n, copies))
  on('drawElements', ([mode, n]) => drawn(mode, n))
  on('drawElementsInstanced', ([mode, n, , , copies]) => drawn(mode, n, copies))
  on('drawRangeElements', ([mode, , , n]) => drawn(mode, n))
  // A batch is one piece, whatever is in it: it goes to the graphics card as a whole.
  const extension = G.getExtension,
    batch = (mode: number, counts: List, from: number, n: number, copies?: List, first = 0) => {
      let one = 0
      for (let i = 0; i < n; i++) {
        const t = some(mode, counts[from + i])
        one += t
        all.triangles += t * (copies ? copies[first + i] : 1)
      }
      all.largest = Math.max(all.largest, one)
    }
  G.getExtension = function (name) {
    const e = extension.call(this, name) as (Methods<keyof Batches> & { seen?: boolean }) | null
    if (name !== 'WEBGL_multi_draw' || !e || e.seen) return e
    const see = <K extends keyof Batches>(fn: K, f: (a: Batches[K]) => void) => {
      const was = e[fn]
      e[fn] = function (...a) {
        f(a as Batches[K])
        return was.apply(e, a)
      }
    }
    e.seen = true
    see('multiDrawElementsWEBGL', ([mode, counts, from, , , , n]) => batch(mode, counts, from, n))
    see('multiDrawArraysWEBGL', ([mode, , , counts, from, n]) => batch(mode, counts, from, n))
    see('multiDrawElementsInstancedWEBGL', ([mode, counts, from, , , , copies, first, n]) =>
      batch(mode, counts, from, n, copies, first),
    )
    see('multiDrawArraysInstancedWEBGL', ([mode, , , counts, from, copies, first, n]) =>
      batch(mode, counts, from, n, copies, first),
    )
    return e
  }
  window.__card = () => {
    let n = 0
    for (const [t, all] of card) if (!target.has(t)) for (const { f, w, h, d } of all.values()) n += w * h * d * per(f)
    return { pictures: n / 1048576, unknown: [...unknown] }
  }
}

/** On high quality, with every door open and two dozen of the drowned in the rooms: the heaviest frame there is, seen from every window in four directions. */
export async function heaviest(page: Page, url: string, part = 1, parts = 1) {
  await page.addInitScript(count)
  await page.addInitScript(() =>
    localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', muted: true })),
  )
  await page.goto(url + '?check')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 240000, polling: 200 })
  // The close versions of the drowned come after the menu, and they have the largest pictures.
  await page.waitForFunction(() => __shift.ctx.scene.getObjectByName('drowned-close'), null, {
    timeout: 240000,
    polling: 200,
  })
  // The stations come late as well, and nothing says when the last one is in: so until nothing has come for two seconds.
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    const have = () => {
      let n = 0
      __shift.ctx.scene.traverse(() => n++)
      return n + ' ' + window.__card().pictures
    }
    for (let was = '', same = 0; same < 4;) {
      await new Promise(r => setTimeout(r, 500))
      const is = have()
      same = is === was ? same + 1 : 0
      was = is
    }
  })
  return page.evaluate(
    ({ part, parts }) => {
      const s = __shift,
        c = s.ctx,
        r = c.renderer,
        w = c.world.windows,
        eye = c.player.position
      s.hold()
      s.start(5)
      c.rules.step = () => {}
      c.player.hurt = () => {}
      for (const d of c.world.doors) c.world.setDoor(d.id, true)
      s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }
      for (let i = 0; i < 24; i++) c.zombies.spawn(w[i % w.length], { health: 1e6, gait: 'run', damage: 0 })
      const draw = r.renderBufferDirect,
        places: [string, number, number][] = [
          ['the start', eye.x, eye.z],
          ...w.map((o): [string, number, number] => [o.id, o.inside.x, o.inside.z]),
        ],
        mine = places.filter((_, i) => i % parts === part - 1)
      let pieces = new Map<string, Piece>()
      const unseen = new Set<string>(),
        drawn = window.__drawn
      r.renderBufferDirect = (camera, scene, g, m, o, group) => {
        const from = drawn.triangles,
          theirs = r.info.render.triangles,
          name = o.name || o.parent?.name || o.type
        drawn.largest = 0
        draw.call(r, camera, scene, g, m, o, group)
        const n = drawn.triangles - from,
          p = pieces.get(name) ?? { name, all: 0, draws: 0, one: 0 }
        p.all += n
        p.draws++
        p.one = Math.max(p.one, drawn.largest)
        pieces.set(name, p)
        if (r.info.render.triangles - theirs > n + 1) unseen.add(name) // three.js has drawn more than was counted here, so there is a way to draw that count() does not know
      }
      /** The triangles of all that is drawn meanwhile, in every pass and by every part. */
      const during = (what: () => void) => {
        pieces = new Map()
        const from = drawn.triangles
        what()
        return drawn.triangles - from
      }
      const most = () =>
        [...pieces.values()]
          .sort((a, b) => b.all - a.all)
          .slice(0, 5)
          .map(p => `${p.name} ${Math.round(p.all)} in ${p.draws}`)
      // Here only the parts draw, like the lamps, which look anew at how far their light goes when a door has opened. That comes on top of any picture, so it has its own limit.
      const aside = { triangles: 0, most: [] as string[] }
      for (let i = 0; i < 240; i++) {
        const all = during(() => s.run(1 / 20))
        if (all > aside.triangles) {
          aside.triangles = all
          aside.most = most()
        }
      }
      let shadows = 0
      c.scene.traverse(o => {
        if ((o as Light).isLight && o.castShadow) shadows++
      })
      const out = {
        shadows,
        aside,
        frame: { triangles: 0, view: '', most: [] as string[] },
        piece: { triangles: 0, name: '', view: '' },
        views: 0,
      }
      for (const [name, x, z] of mine)
        for (let k = 0; k < 4; k++) {
          eye.set(x, eye.y, z)
          c.player.yaw = (k * Math.PI) / 2
          s.run(1 / 60)
          s.draw(0)
          out.views++ // not this one: the first after a jump still has some of what was in sight before
          // The lamps draw their shadows in turns, one with each frame, and whose turn it is depends on how long the menu was there. So all of them get theirs.
          const view = `${name}, turned by ${k * 90}°`
          for (let i = 0; i < shadows; i++) {
            const all = during(() => s.draw(0))
            if (all > out.frame.triangles) out.frame = { triangles: all, view, most: most() }
            for (const p of pieces.values())
              if (p.one > out.piece.triangles) out.piece = { triangles: Math.round(p.one), name: p.name, view }
          }
        }
      r.renderBufferDirect = draw
      return { ...out, ...window.__card(), unseen: [...unseen], drowned: c.zombies.alive }
    },
    { part, parts },
  )
}

const n = (x: number) => Math.round(x).toLocaleString('en')
/** Says what the heaviest frame has, and fails when it is over a limit. */
export async function limits(page: Page, url: string, part = 1, parts = 1) {
  const r = await heaviest(page, url, part, parts),
    over: string[] = []
  assert.deepEqual(r.unknown, [], 'pictures of a kind whose size is not known here')
  assert.deepEqual(r.unseen, [], 'drawn in a way that is not counted here')
  if (r.frame.triangles > LIMITS.frame)
    over.push(
      `${n(r.frame.triangles)} triangles in one frame, and ${n(LIMITS.frame)} are allowed: at ${r.frame.view}. The most have ${r.frame.most.join(', ')}`,
    )
  if (r.aside.triangles > LIMITS.aside)
    over.push(
      `${n(r.aside.triangles)} triangles in one frame that a part draws for itself, and ${n(LIMITS.aside)} are allowed: after the doors have opened. The most have ${r.aside.most.join(', ')}`,
    )
  if (r.piece.triangles > LIMITS.piece)
    over.push(
      `${n(r.piece.triangles)} triangles in one piece, and ${n(LIMITS.piece)} are allowed: ${r.piece.name}, seen at ${r.piece.view}. Divide it, so that what is out of sight can be left out`,
    )
  if (r.pictures > LIMITS.pictures)
    over.push(`${n(r.pictures)} MB of pictures on the graphics card, and ${LIMITS.pictures} are allowed`)
  assert.deepEqual(over, [], 'too heavy for a laptop with 8 GB (tools/limits.ts)')
  return `${n(r.frame.triangles)} triangles in one frame at most, ${n(r.aside.triangles)} more after a door has opened, ${n(r.piece.triangles)} in one piece, ${n(r.pictures)} MB of pictures, ${r.drowned} of the drowned up`
}
