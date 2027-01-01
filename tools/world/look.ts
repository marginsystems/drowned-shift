// node tools/world/look.ts ROOT OUT PORT QUALITY WxH "name:x,y,z,yaw,pitch;…" [open doors] : the whole game in a build, from given eyes, no HUD
import { preview } from 'vite'
import { launch } from '../browser.ts'
import { mkdirSync } from 'node:fs'
const [root, out, port, q, size, list, open = '', tide = '0'] = process.argv.slice(2),
  [width, height] = size.split('x').map(Number)
mkdirSync(out, { recursive: true })
const server = await preview({ root, preview: { port: Number(port) }, logLevel: 'silent' }),
  b = await launch()
const p = await b.newPage({ viewport: { width, height } })
await p.addInitScript(q => localStorage.setItem('drowned-shift', JSON.stringify({ quality: q, muted: true })), q)
if (process.env.DBG)
  await p.addInitScript(d => {
    const was = WebGL2RenderingContext.prototype.shaderSource
    WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
      for (const [a, b] of JSON.parse(d) as [string, string][]) src = src.replace(a, b)
      was.call(this, sh, src)
    }
  }, process.env.DBG)
p.on('pageerror', e => console.log('ERR', e.message))
p.on('console', m => {
  if (m.type() === 'error') console.log(m.text().slice(0, 300))
})
await p.goto(server.resolvedUrls!.local[0] + '?check')
await p.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 90000 })
await p.evaluate(
  ([open, tide]) => {
    const s = __shift,
      c = s.ctx
    s.hold()
    s.start(3)
    c.zombies.spawn = () => null
    s.run(0.5)
    for (const id of open.split(',').filter(Boolean)) c.world.setDoor(id, true)
    if (+tide) {
      c.world.setTide(+tide)
      for (let i = 0; i < 900; i++) c.world.step(1 / 60)
    }
    for (const e of document.body.children) if (e.tagName !== 'CANVAS') (e as HTMLElement).style.visibility = 'hidden'
  },
  [open, tide],
)
for (const item of list.split(';')) {
  const [name, nums] = item.split(':'),
    v = nums.split(',').map(Number)
  console.log(
    name,
    JSON.stringify(
      await p.evaluate(([x, y, z, yaw, pitch]) => {
        const c = __shift.ctx
        c.camera.position.set(x, y, z)
        c.camera.rotation.set(pitch, yaw, 0, 'YXZ')
        c.camera.updateMatrixWorld()
        for (let i = 0; i < 4; i++) c.world.frame(0.5, 0.5)
        c.stations?.frame(0.016, 1)
        if (y < 0 || x < -22 || x > 22 || z < -17 || z > 17 || !(globalThis as { GUN?: unknown }).GUN) {
          const g = c.scene.getObjectByName('gun in hand')
          if (g) g.visible = x === -11 && z === -1.2
        }
        c.renderer.info.reset()
        for (let i = 0; i < 4; i++) c.fx.render(1)
        return { calls: c.renderer.info.render.calls / 4, ktris: Math.round(c.renderer.info.render.triangles / 4000) }
      }, v),
    ),
  )
  await p.screenshot({ path: `${out}/${name}.png`, timeout: 60000 })
}
await b.close()
await server.close()
