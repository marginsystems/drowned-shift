import { MAX_BOARDS, type Ctx, type ZombieView } from '../contract.ts'
import { fewLeft } from './model.ts'

type Device = Ctx['input']['device']
const PAY = 'Hits and kills pay scrip, for doors and the guns on the walls'
const LAST = 'The last one only walks. Nail up and spend while it lives'
const LAST_FROM = 3
const IDS = [
  'reload',
  'shoot',
  'melee',
  'run',
  'walk',
  'aim',
  'swap',
  'spend',
  'board',
  'last',
  'goal',
  'cut',
  'saw',
] as const
export type LessonId = (typeof IDS)[number]

interface Lesson {
  id: LessonId
  needs(): boolean
  say: Record<Device, string>
  urgent?: true
  once?: true
  brief?: true
}

export interface Teacher {
  readonly line: string
  readonly done: boolean
  readonly current: LessonId | null
  readonly ids: readonly LessonId[]
  clear(): void
  forget(): void
  update(dt: number): void
}

const isLesson = (id: unknown): id is LessonId => (IDS as readonly unknown[]).includes(id)

export function readLearned(kept: unknown): Set<LessonId> {
  return new Set(Array.isArray(kept) ? kept.filter(isLesson) : [])
}

const MOST = 12,
  PAUSE = 1.2,
  AGAIN = 40,
  LINGER = 0.7
const ONCE = 7,
  READ = 3

export function createTeacher(
  ctx: Ctx,
  learned: Set<LessonId>,
  keep: () => void,
  headline: (head: string, more: string, seconds: number) => void = () => {},
): Teacher {
  let begun = 0,
    walked = 0,
    turned = 0,
    yaw = 0,
    kills = 0,
    hurt = false,
    fresh = true
  const last = { x: 0, z: 0 }
  const slot = () => ctx.weapons.slots[ctx.weapons.active]
  const blade = () => {
    const s = slot(),
      t = s && ctx.weapons.stats[s.id]
    return t?.kind === 'melee' ? t : null
  }
  const close = (z: ZombieView) => {
    const p = ctx.player.position,
      dx = z.position.x - p.x,
      dz = z.position.z - p.z
    return dx * dx + dz * dz < 4.84
  }
  const near = () => {
    for (const z of ctx.zombies.list) if ((z.state === 'chase' || z.state === 'attack') && close(z)) return true
    return false
  }
  const calm = () => {
    if (ctx.rules.phase !== 'slack' || !ctx.rules.tide) return false
    for (const n of ctx.rules.boards.values()) if (n < MAX_BOARDS) return true
    return false
  }
  const alone = () => {
    const r = ctx.rules
    if (r.phase !== 'rising' || r.tide < LAST_FROM || r.special || r.left !== 1 || ctx.zombies.alive !== 1) return false
    for (const z of ctx.zombies.list)
      if (z.state !== 'dying' && z.state !== 'gone') return z.gait === 'walk' && !close(z)
    return false
  }
  const LESSONS: Lesson[] = [
    {
      id: 'reload',
      urgent: true,
      needs: () => {
        const s = slot(),
          full = (s && ctx.weapons.stats[s.id]?.mag) ?? 8
        return !!s && s.reserve > 0 && fewLeft(s.mag, full) && ctx.weapons.reloading === 0
      },
      say: { mouse: '{R} to reload', pad: '{X} to reload', touch: 'Tap the magazine to reload' },
    },
    {
      id: 'melee',
      urgent: true,
      needs: () => !blade() && near(),
      say: {
        mouse: '{V} cuts what is close, and pays the most',
        pad: '{RB} cuts what is close, and pays the most',
        touch: 'Tap the knife to cut what is close',
      },
    },
    {
      id: 'cut',
      once: true,
      needs: () => !!blade() && !blade()!.fuel && ctx.zombies.alive > 0,
      say: {
        mouse: 'Strike with the left button. Hold the right one first and it comes from above',
        pad: 'Strike with the right trigger. Hold the left one first and it comes from above',
        touch: 'Tap the big button to strike. Tap the sight first and it comes from above',
      },
    },
    {
      id: 'saw',
      once: true,
      needs: () => !!blade()?.fuel && ctx.zombies.alive > 0,
      say: {
        mouse: 'Hold the left button and lean on them. It burns fuel, and its board has more',
        pad: 'Hold the right trigger and lean on them. It burns fuel, and its board has more',
        touch: 'Hold the big button and lean on them. It burns fuel, and its board has more',
      },
    },
    {
      id: 'shoot',
      needs: () => !blade() && ctx.zombies.alive > 0,
      say: {
        mouse: 'They are at the windows. Shoot for the head: it pays more',
        pad: 'They are at the windows. Shoot for the head: it pays more',
        touch: 'They are at the windows. Hold the big button to shoot, drag on it to aim',
      },
    },
    {
      id: 'board',
      once: true,
      brief: true,
      needs: calm,
      say: {
        mouse: 'Slack water: hold {E} at a window to nail its planks back up',
        pad: 'Slack water: hold {LB} at a window to nail its planks back up',
        touch: 'Slack water: hold the hand at a window to nail its planks back up',
      },
    },
    { id: 'last', once: true, brief: true, needs: alone, say: { mouse: LAST, pad: LAST, touch: LAST } },
    { id: 'spend', once: true, needs: () => kills > 0 && !near(), say: { mouse: PAY, pad: PAY, touch: PAY } },
    {
      id: 'run',
      needs: () => hurt,
      say: {
        mouse: 'Hold {Shift} to run. Do not let them close in',
        pad: 'Press the left stick to run. Do not let them close in',
        touch: 'Push the stick to its edge to run',
      },
    },
    {
      id: 'walk',
      needs: () => true,
      say: {
        mouse: '{W}{A}{S}{D} to walk, the mouse to look',
        pad: 'Left stick to walk, right stick to look',
        touch: 'Left thumb walks, right thumb looks',
      },
    },
    {
      id: 'aim',
      needs: () => !blade() && kills > 0,
      say: {
        mouse: 'Hold the right mouse button to aim',
        pad: 'Hold the left trigger to aim',
        touch: 'Tap the sight to aim',
      },
    },
    {
      id: 'swap',
      needs: () => ctx.weapons.slots.filter(Boolean).length > 1,
      say: {
        mouse: '{Q} changes the weapon',
        pad: '{Y} changes the weapon',
        touch: 'Tap the arrows to change the weapon',
      },
    },
  ]
  const wait = new Map<LessonId, number>()
  let now: Lesson | null = null,
    age = 0,
    rest = 1,
    done = false

  const ready = (l: Lesson) => !learned.has(l.id) && !wait.has(l.id) && l.needs(),
    wanted = (l: Lesson) =>
      !!now && l !== now && !now.urgent && now.id !== 'shoot' && (l.urgent ? !!now.once : !!l.brief) && ready(l),
    read = () => !!now?.once && age >= READ
  const leave = () => {
    const l = now,
      over = read(),
      did = done
    now = null
    done = teacher.done = false
    rest = PAUSE
    teacher.line = ''
    if (l && over) learn(l.id)
    else if (l && !did) wait.set(l.id, l.once ? PAUSE : AGAIN)
  }
  const learn = (id: LessonId) => {
    if (!learned.has(id)) {
      learned.add(id)
      keep()
    }
    if (now?.id === id) done = true
  }
  ctx.bus.on('zombie:die', e => {
    if (e.by !== 'pickup') {
      kills++
      learn('shoot')
    }
  })
  ctx.bus.on('weapon:reload', () => learn('reload'))
  ctx.bus.on('melee', () => learn('melee'))
  ctx.bus.on('buy', () => learn('spend'))
  ctx.bus.on('scrip', e => {
    if (e.reason === 'board') learn('board')
  })
  ctx.bus.on('weapon:swap', e => {
    if (e.from !== null) learn('swap')
  })
  ctx.bus.on('player:hurt', () => {
    hurt = true
  })

  const teacher = {
    line: '',
    done: false,
    clear() {
      now = null
      age = 0
      rest = 1
      done = false
      teacher.line = ''
      teacher.done = false
      begun = walked = turned = kills = 0
      hurt = false
      fresh = true
      wait.clear()
    },
    forget() {
      learned.clear()
      keep()
      teacher.clear()
    },
    update(dt: number) {
      const p = ctx.player
      const first = begun <= 0.5
      begun += dt
      if (ctx.practice && first && begun > 0.5) {
        const swap = { mouse: 'Q', pad: 'Y', touch: 'Tap the arrows' }[ctx.input.device]
        headline('Weapon practice', swap + ' to switch between the cleaver and double barrel', 5)
      }
      if (!ctx.practice && begun > 0.5 && !learned.has('goal')) {
        learn('goal')
        headline('The night shift', 'Hold the cannery. Every tide brings more of them', 5)
      }
      if (!fresh) {
        const step = Math.hypot(p.position.x - last.x, p.position.z - last.z)
        if (step < 1) walked += step
        if (dt > 0 && step / dt > 5.2 && step < 1) learn('run')
        turned += Math.abs(p.yaw - yaw)
      }
      fresh = false
      last.x = p.position.x
      last.z = p.position.z
      yaw = p.yaw
      if (walked > 1.5 && turned > 0.6) learn('walk')
      if (ctx.weapons.aiming > 0.6) learn('aim')
      for (const [id, t] of wait) {
        if (t <= dt) wait.delete(id)
        else wait.set(id, t - dt)
      }

      if (ctx.rules.prompt) {
        if (done || read()) leave()
        teacher.line = ''
        return
      }
      if (now) {
        const most = now.once ? ONCE : MOST
        age += dt
        if (done && !teacher.done) {
          teacher.done = true
          age = most - LINGER
        }
        if (!done && LESSONS.some(wanted)) {
          leave()
          rest = 0
        } else if (age >= most || (!done && age > 2.5 && !now.needs())) leave()
      } else if ((rest -= dt) <= 0) {
        now = LESSONS.find(ready) ?? null
        age = 0
        done = false
      }
      if (now) teacher.line = now.say[ctx.input.device]
    },
    ids: [...LESSONS.map(l => l.id), 'goal'] as readonly LessonId[],
    get current() {
      return now?.id ?? null
    },
  }
  return teacher
}
