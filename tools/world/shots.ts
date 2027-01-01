// Pictures of the map from the player's eye, drawn by the game itself, with what each one costs.
// node tools/world/shots.ts [out folder] [--quality low] [--only name,name] [--tide 0..1] [--size 1440x900] [--open ""] [--dummy 4] [--built]
import { mkdirSync } from 'node:fs'
import { createServer, preview } from 'vite'
import type { dummy as Dummy } from '../../dev/world-dummy.ts'
import { launch } from '../browser.ts'

const arg = (name: string, or: string) => {
  const i = process.argv.indexOf('--' + name)
  return i > 0 ? (process.argv[i + 1] ?? '') : or
}
const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'shots'
const quality = arg('quality', 'high'),
  tide = Number(arg('tide', '0')),
  only = arg('only', ''),
  size = arg('size', '1440x900').split('x').map(Number)
// x, y (eye), z, yaw, pitch
export const VIEWS: Record<string, number[]> = {
  'packing-start': [-11, 1.65, -1.2, 0, 0],
  'packing-windows': [-6, 1.65, -9.5, 0.55, 0],
  'packing-back': [-20.5, 1.65, -13, -2.2, -0.05],
  'packing-dock-door': [-10, 1.65, -6, -1.75, 0],
  'cold-door': [-17.2, 1.65, 2.4, 3.14, -0.02],
  'cold-aisle': [-13.1, 1.65, 16.2, 0.15, 0],
  'cold-window': [-6, 1.65, 9.7, 1.57, 0],
  'boiler-door': [-2.8, 1.65, 13, -1.4, 0.02],
  'boiler-fire': [18.5, 1.65, 15.5, 1.35, 0],
  'boiler-gantry': [20, 4.85, 9.1, 1.57, -0.12],
  'boiler-nook': [4, 1.65, 7, 1.0, 0],
  'slipway-landing': [4, 4.85, 4, -0.75, -0.2],
  'slipway-slip': [10, 1.65, -2, 0, -0.03],
  'slipway-dock': [21, 1.65, -13, 2.6, 0],
  'slipway-boat': [14.6, 1.65, 1.5, -0.5, 0],
}
const at = arg('at', '')
if (at) {
  for (const k in VIEWS) delete VIEWS[k]
  at.split(';').forEach((p, i) => {
    VIEWS['at-' + (i + 1)] = p.split(',').map(Number)
  })
}
const server = process.argv.includes('--built')
  ? await preview({ preview: { port: 5230 }, logLevel: 'warn' })
  : await createServer({ server: { port: 5230 }, logLevel: 'error' })
if ('listen' in server) await server.listen()
const browser = await launch()
mkdirSync(out, { recursive: true })
try {
  const todo = Object.entries(VIEWS).filter(([name]) => !only || only.split(',').some(o => name.includes(o))),
    pages = Math.min(Number(arg('pages', '2')), todo.length)
  await Promise.all(
    Array.from({ length: pages }, async () => {
      const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } })
      page.on('pageerror', e => console.log('ERROR', e.message))
      page.on('console', m => {
        if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels|favicon/.test(m.text()))
          console.log(m.type(), m.text().slice(0, 900))
      })
      await page.addInitScript(
        q => localStorage.setItem('drowned-shift', JSON.stringify({ quality: q, muted: true })),
        quality,
      )
      await page.goto(server.resolvedUrls!.local[0] + '?check')
      await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 300000 })
      await page.addStyleTag({ content: 'body > :not(#world) { visibility: hidden !important }' })
      await page.evaluate(
        ({ tide, open }) => {
          __shift.hold()
          __shift.start(7)
          const { ctx } = __shift
          ctx.camera.children.forEach(c => {
            c.visible = false
          })
          if (open) for (const d of ctx.world.doors) ctx.world.setDoor(d.id, true)
          ctx.world.setTide(tide)
          for (let i = 0; i < 60 * 16; i++) {
            ctx.now += 1 / 60
            ctx.world.step(1 / 60)
          }
          __shift.draw(0)
        },
        { tide, open: arg('open', '1') },
      )
      for (let next; (next = todo.shift());) {
        const [name, p] = next
        const cost = await page.evaluate(
          async ([[x, y, z, yaw, pitch], ahead]) => {
            const { ctx } = __shift,
              c = ctx.camera,
              r = ctx.renderer
            c.position.set(x, y, z)
            c.rotation.set(pitch, yaw, 0, 'YXZ')
            c.updateMatrixWorld()
            for (let i = 0; i < 3; i++) ctx.world.frame(1, 1)
            if (ahead) ((await import('/dev/world-dummy.ts' as string)) as { dummy: typeof Dummy }).dummy(ctx, ahead)
            r.info.reset()
            ctx.fx.render(0)
            const gl = r.getContext()
            const t = performance.now()
            ctx.fx.render(0)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
            return {
              calls: r.info.render.calls / 2,
              triangles: r.info.render.triangles / 2,
              ms: Math.round(performance.now() - t),
              textures: r.info.memory.textures,
              geometries: r.info.memory.geometries,
            }
          },
          [p, Number(arg('dummy', '0'))] as const,
        )
        await page.screenshot({ path: `${out}/${name}${quality === 'low' ? '-low' : ''}.png`, timeout: 120000 })
        console.log(name.padEnd(18), JSON.stringify(cost))
      }
    }),
  )
} finally {
  await browser.close()
  await (server.close?.() ?? server.httpServer?.close())
}
