// Checks mobile (430x739, touch / pointer: coarse) download size, graphics memory, script memory, upright UI, lazy weapon loading, and pagehide teardown.
// Run standalone after `npm run build`: node tools/mobile.ts [--shots]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import type { Browser } from 'playwright-core'
import { preview } from 'vite'
import { launch, watch } from './browser.ts'
import type { Calls, Methods } from './limits.ts'

interface Level {
  k: number
  level: number
  f: number
  w: number
  h: number
  d: number
  compressed?: boolean
}

declare global {
  interface Window {
    __gpu(): {
      texturesMB: number
      buffersMB: number
      renderbuffersMB: number
      totalMB: number
      compressedCount: number
    }
  }
}

export const BUDGET = {
  /** Megabytes (decimal, 1e6) downloaded before the menu appears. */
  downloadMB: 25,
  /** Megabytes (MiB, 1048576) of textures + renderbuffers + geometry buffers on WebGL2. */
  graphicsMB: 250,
  /** Megabytes (MiB, 1048576) of JS heap in use. */
  scriptMB: 100,
}

/** Injected before load: tracks WebGL2 textures (uncompressed + compressed), renderbuffers, and buffers. */
export function trackGpu() {
  const G = WebGL2RenderingContext.prototype as unknown as Methods<keyof Calls>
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
    0x1903: 1,
    0x8227: 2,
    0x1907: 3,
    // Compressed GPU texture formats (bytes per texel: 0.5 for 4bpp, 1 for 8bpp)
    0x83f0: 0.5,
    0x83f1: 0.5,
    0x8c4c: 0.5,
    0x8c4d: 0.5, // DXT1 / BC1
    0x83f2: 1,
    0x83f3: 1,
    0x8c4e: 1,
    0x8c4f: 1, // DXT3 / DXT5 / BC2 / BC3
    0x8e8c: 1,
    0x8e8d: 1, // BPTC / BC7
    0x9274: 0.5,
    0x9275: 0.5, // ETC2 RGB8
    0x9278: 1,
    0x9279: 1, // ETC2 RGBA8
    0x93b0: 1,
    0x93d0: 1, // ASTC 4x4
  }
  const per = (f: number) => BYTES[f] ?? 4
  const texBound: Record<number, WebGLTexture | null> = {},
    texMap = new Map<WebGLTexture | null, Map<string, Level & { bytes: number }>>(),
    texFixed = new Set<WebGLTexture | null>(),
    bufBound: Record<number, WebGLBuffer | null> = {},
    bufMap = new Map<WebGLBuffer | null, number>(),
    rbMap = new Map<WebGLRenderbuffer | null, number>()
  let rbBound: WebGLRenderbuffer | null = null,
    compressedCount = 0
  const on = <K extends keyof Calls>(name: K, fn: (a: Calls[K]) => void) => {
    const was = G[name]
    G[name] = function (...a) {
      fn(a as Calls[K])
      return was.apply(this, a)
    }
  }
  const bucket = (k: number) => texBound[k >= 0x8515 && k <= 0x851a ? 0x8513 : k]
  const setTex = (k: number, level: number, bytes: number, meta: Level) => {
    const t = bucket(k)
    if (!t) return
    let m = texMap.get(t)
    if (!m) texMap.set(t, (m = new Map<string, Level & { bytes: number }>()))
    m.set(`${k} ${level}`, { bytes, ...meta })
  }
  const fillMips = (k: number, levels: number, f: number, w: number, h: number, d: number) => {
    for (let i = 0; i < levels; i++) {
      const mw = Math.max(1, w >> i),
        mh = Math.max(1, h >> i),
        md = k === 0x806f ? Math.max(1, d >> i) : d
      setTex(k, i, mw * mh * md * per(f), { k, level: i, f, w: mw, h: mh, d: md })
    }
  }
  on('bindTexture', ([k, t]) => {
    texBound[k] = t
  })
  on('texStorage2D', ([k, n, f, w, h]) => {
    texFixed.add(texBound[k])
    for (let i = 0; i < (k === 0x8513 ? 6 : 1); i++) fillMips(k === 0x8513 ? 0x8515 + i : k, n, f, w, h, 1)
  })
  on('texStorage3D', ([k, n, f, w, h, d]) => {
    texFixed.add(texBound[k])
    fillMips(k, n, f, w, h, d)
  })
  on('texImage2D', a => {
    const [k, level, f, w, h, o] = a
    const tw = a.length > 6 ? w : (o?.videoWidth ?? o?.naturalWidth ?? o?.width ?? 0)
    const th = a.length > 6 ? h : (o?.videoHeight ?? o?.naturalHeight ?? o?.height ?? 0)
    setTex(k, level, tw * th * per(f), { k, level, f, w: tw, h: th, d: 1 })
  })
  on('texImage3D', ([k, level, f, w, h, d]) => setTex(k, level, w * h * d * per(f), { k, level, f, w, h, d }))
  on('compressedTexImage2D', a => {
    compressedCount++
    const [k, level, f, w, h, , data] = a
    const bytes = data?.byteLength ?? Math.ceil(w * h * per(f))
    setTex(k, level, bytes, { k, level, f, w, h, d: 1, compressed: true })
  })
  on('compressedTexSubImage2D', a => {
    compressedCount++
    const [k, level, , , w, h, f, data] = a
    const bytes = data?.byteLength ?? Math.ceil(w * h * per(f))
    setTex(k, level, bytes, { k, level, f, w, h, d: 1, compressed: true })
  })
  on('compressedTexImage3D', a => {
    compressedCount++
    const [k, level, f, w, h, d, , data] = a
    const bytes = data?.byteLength ?? Math.ceil(w * h * d * per(f))
    setTex(k, level, bytes, { k, level, f, w, h, d, compressed: true })
  })
  on('compressedTexSubImage3D', a => {
    compressedCount++
    const [k, level, , , , w, h, d, f, data] = a
    const bytes = data?.byteLength ?? Math.ceil(w * h * d * per(f))
    setTex(k, level, bytes, { k, level, f, w, h, d, compressed: true })
  })
  on('generateMipmap', ([k]) => {
    const t = texBound[k]
    if (!t || texFixed.has(t)) return
    for (const e of [...(texMap.get(t)?.values() ?? [])]) {
      if (e.level === 0 && !e.compressed)
        fillMips(e.k, 1 + Math.floor(Math.log2(Math.max(e.w, e.h, e.k === 0x806f ? e.d : 1))), e.f, e.w, e.h, e.d)
    }
  })
  on('deleteTexture', ([t]) => {
    texMap.delete(t)
    texFixed.delete(t)
  })
  on('bindBuffer', ([k, b]) => {
    bufBound[k] = b
  })
  on('bufferData', ([k, src]) => {
    const b = bufBound[k]
    if (b) bufMap.set(b, typeof src === 'number' ? src : (src?.byteLength ?? 0))
  })
  on('deleteBuffer', ([b]) => {
    bufMap.delete(b)
  })
  on('bindRenderbuffer', ([, r]) => {
    rbBound = r
  })
  on('renderbufferStorage', ([, f, w, h]) => {
    if (rbBound) rbMap.set(rbBound, w * h * per(f))
  })
  on('renderbufferStorageMultisample', ([, s, f, w, h]) => {
    if (rbBound) rbMap.set(rbBound, w * h * per(f) * Math.max(1, s))
  })
  on('deleteRenderbuffer', ([r]) => {
    rbMap.delete(r)
  })

  window.__gpu = () => {
    let textures = 0,
      buffers = 0,
      renderbuffers = 0
    for (const m of texMap.values()) for (const e of m.values()) textures += e.bytes
    for (const n of bufMap.values()) buffers += n
    for (const n of rbMap.values()) renderbuffers += n
    return {
      texturesMB: textures / 1048576,
      buffersMB: buffers / 1048576,
      renderbuffersMB: renderbuffers / 1048576,
      totalMB: (textures + buffers + renderbuffers) / 1048576,
      compressedCount,
    }
  }
}

export async function phoneCheck(browser: Browser, url: string, { shots = false } = {}) {
  const wrong: string[] = []
  const context = await browser.newContext({
    viewport: { width: 430, height: 739 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  })
  try {
    const page = await context.newPage()
    watch(page, wrong)
    await page.addInitScript(trackGpu)
    await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ muted: true })))

    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Performance.enable')
    const reqUrls = new Map<string, string>()
    const fetched: { path: string; bytes: number }[] = []
    let wireBytes = 0,
      bodyBytes = 0,
      frozen = false
    cdp.on('Network.responseReceived', e => {
      reqUrls.set(e.requestId, e.response.url)
    })
    cdp.on('Network.loadingFinished', e => {
      if (frozen) return
      const u = reqUrls.get(e.requestId) ?? ''
      if (!u.startsWith(url)) return
      wireBytes += e.encodedDataLength
      fetched.push({ path: u.slice(url.length), bytes: e.encodedDataLength })
    })
    page.on('response', async res => {
      if (frozen || !res.url().startsWith(url)) return
      try {
        const b = await res.body()
        bodyBytes += b.byteLength
      } catch {
        /* ignore aborted */
      }
    })

    await page.goto(url + '?check&seed=7')
    await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 240000, polling: 100 })
    await page.waitForTimeout(300)
    frozen = true

    const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches)
    assert.equal(coarse, true, 'mobile context must match (pointer: coarse)')

    const gpu = await page.evaluate(() => window.__gpu())
    const { metrics } = await cdp.send('Performance.getMetrics')
    const jsHeapMB = (metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1048576
    const downloadMB = Math.max(wireBytes, bodyBytes) / 1e6

    if (shots) {
      mkdirSync('shots', { recursive: true })
      await page.screenshot({ path: 'shots/mobile-01-menu.png' })
    }

    // Verify phone-specific asset selection and budgets before menu.
    const paths = fetched.map(f => f.path)
    assert.ok(
      paths.some(p => p.includes('world/phone/light-moon.ktx2')),
      'phone must load KTX2 light maps',
    )
    assert.ok(gpu.compressedCount >= 3, `expected >= 3 compressed textures uploaded, got ${gpu.compressedCount}`)
    assert.ok(!paths.some(p => p.includes('world/open-')), 'phone must skip opening plate images')
    assert.ok(!paths.some(p => p.includes('world/rooms-thin.bin')), 'phone must skip rooms-thin.bin')
    assert.ok(!paths.some(p => p.includes('zombies/close.glb')), 'phone must skip zombies/close.glb')
    assert.ok(
      !paths.some(p => p.includes('weapons/cleaver.glb') || p.includes('weapons/pump.glb')),
      'phone must lazy-load non-starting weapons',
    )
    assert.ok(!paths.some(p => p.includes('sound/guns.bin')), 'phone must defer sound/guns.bin until first tap')

    assert.ok(downloadMB < BUDGET.downloadMB, `phone download ${downloadMB.toFixed(2)} MB >= ${BUDGET.downloadMB} MB`)
    assert.ok(
      gpu.totalMB < BUDGET.graphicsMB,
      `phone graphics ${gpu.totalMB.toFixed(1)} MB (tex ${gpu.texturesMB.toFixed(1)}, buf ${gpu.buffersMB.toFixed(1)}, rb ${gpu.renderbuffersMB.toFixed(1)}) >= ${BUDGET.graphicsMB} MB`,
    )
    assert.ok(jsHeapMB < BUDGET.scriptMB, `phone script heap ${jsHeapMB.toFixed(1)} MB >= ${BUDGET.scriptMB} MB`)

    // Verify upright menu wording and interactive Start / Settings without blocking portrait play.
    const turnText = await page.locator('.turn').innerText()
    assert.equal(turnText.trim(), 'Wider view: hold the phone sideways')
    assert.ok(!turnText.includes('Turn the phone on its side'))
    await page.getByRole('button', { name: 'Settings' }).tap()
    await page.waitForSelector('.menus[data-page="settings"]', { timeout: 10000 })
    await page.getByRole('button', { name: 'Back' }).tap()
    await page.waitForSelector('.menus[data-page="menu"]', { timeout: 10000 })

    // Start a shift upright and verify play runs and lazy weapon loading works cleanly.
    await page.evaluate(() => __shift.start(7, false))
    await page.waitForFunction(() => document.body.dataset.screen === 'play' && __shift.ctx.now > 0.2, null, {
      timeout: 60000,
    })
    if (shots) await page.screenshot({ path: 'shots/mobile-02-play.png' })

    const pumpReq = page.waitForResponse(r => r.url().includes('weapons/pump.glb') && r.ok(), { timeout: 30000 })
    await page.evaluate(() => __shift.ctx.weapons.give('pump'))
    await pumpReq
    await page.waitForTimeout(300)
    const gpuAfterWeapon = await page.evaluate(() => window.__gpu())
    assert.ok(
      gpuAfterWeapon.totalMB < BUDGET.graphicsMB,
      `phone graphics after lazy weapon ${gpuAfterWeapon.totalMB.toFixed(1)} MB >= ${BUDGET.graphicsMB} MB`,
    )

    // Verify pagehide teardown: persisted=true (bfcache) MUST keep WebGL alive; persisted=false MUST release it.
    const bfcacheAlive = await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
      return !__shift.ctx.renderer.getContext().isContextLost() && !__shift.lost()
    })
    assert.equal(bfcacheAlive, true, 'pagehide with persisted=true must leave WebGL context alive for bfcache')

    const afterUnload = await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
      const gl = __shift.ctx.renderer.getContext()
      return { lost: gl.isContextLost(), gpu: window.__gpu() }
    })
    assert.equal(afterUnload.lost, true, 'pagehide with persisted=false must lose/free the WebGL context')
    assert.ok(
      afterUnload.gpu.totalMB < gpuAfterWeapon.totalMB * 0.25,
      `expected most WebGL resources disposed before loseContext, left: ${JSON.stringify(afterUnload.gpu)} vs ${gpuAfterWeapon.totalMB.toFixed(1)} MB`,
    )

    assert.deepEqual(wrong, [], `console/page errors on mobile: ${wrong.join('\n')}`)

    return `phone 430x739 touch: ${downloadMB.toFixed(1)} MB download (<${BUDGET.downloadMB}), ${gpu.totalMB.toFixed(0)} MB graphics (tex ${gpu.texturesMB.toFixed(0)}, buf ${gpu.buffersMB.toFixed(0)}, rb ${gpu.renderbuffersMB.toFixed(0)}, <${BUDGET.graphicsMB}), ${jsHeapMB.toFixed(0)} MB script (<${BUDGET.scriptMB}), after lazy gun ${gpuAfterWeapon.totalMB.toFixed(0)} MB, after pagehide ${afterUnload.gpu.totalMB.toFixed(1)} MB + lost`
  } finally {
    await context.close()
  }
}

if (process.argv[1]?.endsWith('mobile.ts')) {
  const server = await preview({ preview: { port: 5212 }, logLevel: 'warn' }),
    url = server.resolvedUrls!.local[0]
  const browser = await launch()
  try {
    const summary = await phoneCheck(browser, url, { shots: process.argv.includes('--shots') })
    console.log('ok  ' + summary)
  } finally {
    await browser.close()
    await server.close()
  }
}
