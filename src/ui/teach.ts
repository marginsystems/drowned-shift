// First-run help: one line at a time, when it is needed, gone once it was done. No DOM in here.
// In the words, {R} is a key. Each line is written for the device in use.
import type { Ctx } from '../contract.ts'
import { fewLeft } from './model.ts'

type Device = Ctx['input']['device']
export type LessonId = 'reload' | 'shoot' | 'melee' | 'run' | 'walk' | 'aim' | 'swap' | 'spend'
interface Lesson { id: LessonId; needs(): boolean; say: Record<Device, string> }
const MOST = 12, PAUSE = 1.2, AGAIN = 40, LINGER = 0.7

export function createTeacher(ctx: Ctx, learned: Set<LessonId>, keep: () => void) {
  let walked = 0, turned = 0, yaw = 0, kills = 0, hurt = false, fresh = true
  const last = { x: 0, z: 0 }
  const slot = () => ctx.weapons.slots[ctx.weapons.active]
  const near = () => { const p = ctx.player.position; for (const z of ctx.zombies.list) if (z.state === 'chase' || z.state === 'attack') { const dx = z.position.x - p.x, dz = z.position.z - p.z; if (dx * dx + dz * dz < 4.84) return true } return false }
  // What needs a hand now stands before what can wait.
  const LESSONS: Lesson[] = [
    { id: 'reload', needs: () => { const s = slot(), full = (s && ctx.weapons.stats[s.id]?.mag) ?? 8; return !!s && s.reserve > 0 && fewLeft(s.mag, full) && ctx.weapons.reloading === 0 }, say: { mouse: '{R} to reload', pad: '{X} to reload', touch: 'Tap the magazine to reload' } },
    { id: 'melee', needs: near, say: { mouse: '{V} cuts what is close, and pays the most', pad: '{RB} cuts what is close, and pays the most', touch: 'Tap the knife to cut what is close' } },
    { id: 'shoot', needs: () => ctx.zombies.alive > 0, say: { mouse: 'They are at the windows. Shoot for the head: it pays more', pad: 'They are at the windows. Shoot for the head: it pays more', touch: 'They are at the windows. Hold the big button to shoot, drag on it to aim' } },
    { id: 'run', needs: () => hurt, say: { mouse: 'Hold {Shift} to run. Do not let them close in', pad: 'Press the left stick to run. Do not let them close in', touch: 'Push the stick to its edge to run' } },
    { id: 'walk', needs: () => true, say: { mouse: '{W}{A}{S}{D} to walk, the mouse to look', pad: 'Left stick to walk, right stick to look', touch: 'Left thumb walks, right thumb looks' } },
    { id: 'aim', needs: () => kills > 0, say: { mouse: 'Hold the right mouse button to aim', pad: 'Hold the left trigger to aim', touch: 'Tap the sight to aim' } },
    { id: 'swap', needs: () => ctx.weapons.slots.filter(Boolean).length > 1, say: { mouse: '{Q} changes the weapon', pad: '{Y} changes the weapon', touch: 'Tap the arrows to change the weapon' } },
    { id: 'spend', needs: () => ctx.rules.phase === 'slack' && ctx.rules.tide > 0 && ctx.rules.scrip >= 750, say: { mouse: 'Scrip opens doors and buys the guns on the walls', pad: 'Scrip opens doors and buys the guns on the walls', touch: 'Scrip opens doors and buys the guns on the walls' } },
  ]
  const wait = new Map<LessonId, number>()
  let now: Lesson | null = null, age = 0, rest = 1, done = false

  const learn = (id: LessonId) => { if (!learned.has(id)) { learned.add(id); keep() } if (now?.id === id) done = true }
  ctx.bus.on('zombie:die', e => { if (e.by !== 'pickup') { kills++; learn('shoot') } })
  ctx.bus.on('weapon:reload', () => learn('reload'))
  ctx.bus.on('melee', () => learn('melee'))
  ctx.bus.on('buy', () => learn('spend'))
  ctx.bus.on('weapon:swap', e => { if (e.from !== null) learn('swap') })
  ctx.bus.on('player:hurt', () => { hurt = true })

  const teacher = {
    /** The line to show, or an empty one. */
    line: '',
    /** It was just done: it may leave with a nod. */
    done: false,
    clear() { now = null; age = 0; rest = 1; done = false; teacher.line = ''; teacher.done = false; walked = turned = kills = 0; hurt = false; fresh = true; wait.clear() },
    /** Everything from the start, for whoever asks for it. */
    forget() { learned.clear(); keep(); teacher.clear() },
    update(dt: number) {
      const p = ctx.player
      if (!fresh) {
        const step = Math.hypot(p.position.x - last.x, p.position.z - last.z)
        if (step < 1) walked += step
        if (dt > 0 && step / dt > 5.2 && step < 1) learn('run')
        turned += Math.abs(p.yaw - yaw)
      }
      fresh = false; last.x = p.position.x; last.z = p.position.z; yaw = p.yaw
      if (walked > 1.5 && turned > 0.6) learn('walk')
      if (ctx.weapons.aiming > 0.6) learn('aim')
      for (const [id, t] of wait) { if (t <= dt) wait.delete(id); else wait.set(id, t - dt) }

      // A prompt says what to do here and now. The line waits until it has gone, and one that was done meanwhile is not shown again.
      if (ctx.rules.prompt) {
        if (done) { now = null; done = teacher.done = false; rest = PAUSE }
        teacher.line = ''
        return
      }
      if (now) {
        age += dt
        if (done && !teacher.done) { teacher.done = true; age = MOST - LINGER }
        if (age >= MOST || !done && age > 2.5 && !now.needs()) { if (!done) wait.set(now.id, AGAIN); now = null; done = false; rest = PAUSE; teacher.line = ''; teacher.done = false }
      } else if ((rest -= dt) <= 0) {
        for (const l of LESSONS) if (!learned.has(l.id) && !wait.has(l.id) && l.needs()) { now = l; age = 0; done = false; break }
      }
      if (now) teacher.line = now.say[ctx.input.device]
    },
    ids: LESSONS.map(l => l.id) as readonly LessonId[],
    get current() { return now?.id ?? null },
  }
  return teacher
}
export type Teacher = ReturnType<typeof createTeacher>
