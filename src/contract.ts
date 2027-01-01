// The one file every part of the game agrees on. Each part lives in src/<part>/ and exports a create function.
// Change this file only in a pull request of its own that says which parts it touches: other people are building against it.
//
// Units: metres, seconds, radians. World Y up. Yaw 0 looks along -Z, positive yaw turns left (three.js convention).
// The simulation steps at a fixed 60 Hz (STEP). Drawing happens once per frame, after the steps.
import type * as THREE from 'three'

export const STEP = 1 / 60

export type ZoneId = string
export type WindowId = string
export type DoorId = string
export type WeaponId = 'sidearm' | 'pump' | 'carbine' | 'smg' | 'lever' | 'lmg' | 'harpoon' | 'flare' | (string & {})
export type PerkId = 'ironbelly' | 'quickhands' | 'sealegs' | 'secondwind'
export type PickupId = 'fullcrate' | 'deadcalm' | 'doublescrip' | 'boards'
export type HitPart = 'head' | 'torso' | 'arm' | 'leg'
export type Gait = 'walk' | 'run' | 'sprint' | 'crawl'
/** A tide with something about it. fog: you see less far. rush: fewer of them, and fast. Rules decides, and warns in the slack water before it. */
export type SpecialTide = 'fog' | 'rush'
/** Something the drowned learn on a late tide and keep for the rest of the run. planks: they pull them off two at a time. sides: each lot comes
 *  in at two ends at once. low: some crawl in from the start. rest: slack water is short from now on. */
export type Habit = 'planks' | 'sides' | 'low' | 'rest'
export type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'over'

// ---------------------------------------------------------------- events
// Facts, after they happened. Never use an event to ask for something: call the part that owns it.
export interface Events {
  screen: { screen: Screen; from: Screen }
  /** ctx.quality has changed while the game runs. */
  quality: { quality: Ctx['quality'] }
  /** The browser took the graphics card away and gave it back. Textures and meshes come back by themselves. What was drawn
   *  into a target once, like an environment map, has to be made again by its owner. Whoever needs time for that hands in a
   *  promise: nothing is drawn, and nobody can go on, until all of them are done. */
  'graphics:restored': { wait(until: Promise<unknown>): void }
  'run:start': { seed: number }
  /** From rules. main.ts keeps the simulation running for a moment and then shows the screen 'over'.
   *  scrip is all that was earned in the run, not what is left of it. special is the kind of the tide it ended in, left how many of
   *  that tide were still to come or still up, streak the most put down in a row without being hurt, combo the longest combo,
   *  before the best of all earlier runs. */
  'run:over': {
    tide: number
    kills: number
    headshots: number
    scrip: number
    seconds: number
    special?: SpecialTide
    left?: number
    streak?: number
    combo?: number
    before?: Best
    blow?: LastBlow
  }
  // Rounds are called tides. Between two of them is slack water.
  'tide:start': { tide: number; total: number; special?: SpecialTide }
  // learned holds from the next tide on. Each is told once, and never in the slack water before a special tide.
  'tide:clear': { tide: number; slack: number; next?: SpecialTide | undefined; learned?: Habit | undefined }
  /** From world: a stroke of lightning over the sea begins to flash. Once for every stroke that is drawn, and for nothing else. In a run it comes from
   *  step(), and in the opening shot, where ctx.now is below zero, from frame(). With settings.fewerFlashes it comes for the slow swell as well. */
  lightning: Record<string, never>
  // amount is below zero when it was spent.
  scrip: {
    amount: number
    total: number
    reason: 'hit' | 'kill' | 'headshot' | 'melee' | 'combo' | 'board' | 'pickup' | 'spend'
    at?: THREE.Vector3 | undefined
  }
  // eject is where an empty case leaves the gun. Missing when none does, or when it only leaves with weapon:cycle.
  'weapon:fire': {
    weapon: WeaponId
    origin: THREE.Vector3
    dir: THREE.Vector3
    muzzle: THREE.Vector3
    eject?: THREE.Vector3 | undefined
  }
  // The pump or the lever is worked after a shot. Comes in the moment the hand moves.
  'weapon:cycle': { weapon: WeaponId; eject?: THREE.Vector3 | undefined }
  'weapon:dry': { weapon: WeaponId }
  /** From weapons, for a gun whose bolt gets caught. stops: with the shot it got caught on, right after its weapon:fire. The next pull of the trigger is a
   *  weapon:dry, and no round is lost. racks: the next one after that, and a hand goes to the bolt. clears: the bolt has run home, or in a reload or by
   *  a crate it was cleared without a rack. A gun that is put away stays jammed. */
  'weapon:jam': { weapon: WeaponId; what: 'stops' | 'racks' | 'clears' }
  'weapon:reload': { weapon: WeaponId; seconds: number; stage: 'start' | 'out' | 'in' | 'rack' | 'done' }
  /** From weapons, for what the hands do with the gun between the stages of a reload. drop: an emptied magazine leaves the gun by itself and will fall.
   *  knock: a hand hits the gun once more, at the contact. spin: a turn around the finger begins. throw: the gun is thrown shut with one hand, when it snaps
   *  shut. On the pump and the lever it comes before weapon:reload 'rack'. On the flare gun it comes in the last stage, after 'rack' if the gun was empty and
   *  with no 'rack' otherwise. Broken off, nothing more is sent. It is always the gun in the hand. */
  'weapon:handle': { weapon: WeaponId; what: 'drop' | 'knock' | 'spin' | 'throw' }
  'weapon:swap': { from: WeaponId | null; to: WeaponId }
  'weapon:impact': { point: THREE.Vector3; normal: THREE.Vector3; surface: Surface; weapon: WeaponId }
  // Something went up, like the round of the flare launcher. The damage is already done, through zombies.blast.
  blast: { at: THREE.Vector3; radius: number; weapon: WeaponId }
  melee: { hit: boolean }
  /** From weapons, for a blade that has a slot of its own: it sets out. Who is in its way gets a zombie:hit each, a little later, and there is no weapon:fire and
   *  no 'melee', which is the knife. heavy: from above, with both shoulders. side: 1 from right to left, -1 back. */
  'weapon:swing': { weapon: WeaponId; heavy: boolean; side: 1 | -1 }
  'zombie:spawn': { id: number; gait: Gait; at: THREE.Vector3 }
  /** Rules marks one runner per tide. Only a kill by the player earns the key. */
  'foreman:rise': { id: number; at: THREE.Vector3 }
  'foreman:down': { id: number; at: THREE.Vector3 }
  'zombie:hit': {
    id: number
    part: HitPart
    damage: number
    point: THREE.Vector3
    dir: THREE.Vector3
    weapon: WeaponId
    lethal: boolean
  }
  'zombie:die': {
    id: number
    part: HitPart
    point: THREE.Vector3
    dir: THREE.Vector3
    weapon: WeaponId
    by: 'gun' | 'melee' | 'blast' | 'pickup'
    gibbed: boolean
  }
  /** From rules. count of them went down in a row. over comes once, when the row has ended. seconds is how long there
   *  is for the next one, in ctx.now, and is not there with over. */
  combo: { count: number; at: THREE.Vector3; over?: boolean; seconds?: number }
  /** From rules: something worth slowing down for, see "Moments" in docs/DESIGN.md. multi: several down at almost the same time. close: a kill at
   *  arm's length with little health left. last: the last kill of a tide. id is the one that matters, dir the way the shot went. safe: nobody else is
   *  up and nobody comes for some seconds. Sent whatever the settings say, and as often as it happens: fx decides whether anything is shown. */
  moment: {
    kind: 'combo' | 'multi' | 'close' | 'last'
    at: THREE.Vector3
    id?: number
    dir?: THREE.Vector3
    safe: boolean
  }
  'zombie:growl': { id: number; at: THREE.Vector3; mood: 'idle' | 'chase' | 'attack' | 'hurt' | 'scream' }
  'zombie:step': { id: number; at: THREE.Vector3; gait: Gait }
  'zombie:swing': { id: number; at: THREE.Vector3; hit: boolean }
  /** From zombies. A part of a dead one has come down on something: a knee, a hand or the weight of the trunk. Always after its zombie:die, each knee and
   *  each hand at most once and the trunk once. One that is gibbed sends it for what is still on it. What lay on the floor already, or is laid down gently,
   *  sends nothing, so do not wait for one: a crawler may end without any. at is only good during the call. speed: downwards, in metres a second. */
  'zombie:land': { id: number; part: 'knee' | 'hand' | 'body'; at: THREE.Vector3; surface: Surface; speed: number }
  'board:break': { window: WindowId; left: number; at: THREE.Vector3; dir: THREE.Vector3 }
  'board:fix': { window: WindowId; left: number; at: THREE.Vector3 }
  'door:open': { door: DoorId; at: THREE.Vector3 }
  /** From stations: what one hears of the machine of a door that has a motor, see Stations.machine. Only after its door:open, from step(), and in this order.
   *  contactor: the switch in the box pulls in. motor: it starts, and runs for `seconds`. chain: its slack is out and it goes tight. free: the bottom bar lets go
   *  of the wet floor. slat: one hangs in its guide and jumps out, which may happen more than once or not at all. off: the limit switch has opened the
   *  contactor. stop: the brake holds, and everything swings out. at is only good during the call. */
  'door:machine': {
    door: DoorId
    what: 'contactor' | 'motor' | 'chain' | 'free' | 'slat' | 'off' | 'stop'
    at: THREE.Vector3
    seconds?: number | undefined
  }
  /** level only for a gun that was owned already and has been overhauled: the level it has now, from 1. */
  buy: {
    kind: 'weapon' | 'ammo' | 'door' | 'perk' | 'crate'
    id: string
    cost: number
    at: THREE.Vector3
    level?: number
  }
  'buy:refused': { reason: 'scrip' | 'owned' | 'busy'; at: THREE.Vector3 }
  // lift: the crate comes up. roll: it opens, weapon is what it will show, and none means something drowned. offer: weapon can be taken.
  // sunk: it goes down again, with a weapon that nobody took or, without one, with something drowned. move: at is the new place, a spot of world.crates.
  // seconds is how long the stage lasts.
  crate: {
    stage: 'lift' | 'roll' | 'offer' | 'taken' | 'sunk' | 'move'
    weapon?: WeaponId | undefined
    at: THREE.Vector3
    seconds?: number
  }
  perk: { perk: PerkId; owned: boolean }
  // seconds is how long it lies there. After that comes pickup:gone, unless it was taken.
  'pickup:drop': { id: number; pickup: PickupId; at: THREE.Vector3; seconds?: number }
  'pickup:take': { id: number; pickup: PickupId; at: THREE.Vector3 }
  'pickup:gone': { id: number }
  'player:hurt': { damage: number; health: number; from: THREE.Vector3 }
  'player:down': { revives: boolean }
  'player:step': { at: THREE.Vector3; surface: Surface; speed: number }
  'player:land': { speed: number }
}

export interface Bus {
  on<K extends keyof Events>(name: K, fn: (e: Events[K]) => void): () => void
  emit<K extends keyof Events>(name: K, e: Events[K]): void
}

// ---------------------------------------------------------------- the shared context
// main.ts makes one Ctx, creates every part in the order below, then calls init() on each. A part may keep ctx, but may
// only use another part from init() on, never inside its create function.
export interface Ctx {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  bus: Bus
  input: Input
  settings: Settings
  quality: 'high' | 'low'
  /** True only during a weapon practice run, including pauses and its result screen. Set before parts reset. */
  practice?: boolean
  /** Simulation time in seconds. Stops in the pause. Between two steps, for drawing: now - STEP + alpha * STEP. Below zero it is the time before
   *  a run, while the opening shot plays: pictures are drawn and nobody takes a step. The first step is at 0. */
  now: number
  /** Seeded, 0..1. Rules and AI use this, never Math.random, so that a run can be replayed by the tests. */
  random(): number
  /** Loads through one manager, with a retry and progress for the loading screen. Paths are relative to public/. */
  assets: Assets
  world: World
  player: Player
  weapons: Weapons
  zombies: Zombies
  rules: Rules
  stations: Stations
  fx: Fx
  sound: Sound
  ui: Ui
}

export interface Part {
  /** Load files and build meshes. Every part's init runs at once. */
  init(): Promise<void>
  /** Back to the first second of a new run. */
  reset(): void
  /** One simulation step of STEP seconds. Only called while the screen is 'play'. */
  step(dt: number): void
  /** Once per drawn frame, also in menu and pause. alpha is how far between the last two steps, 0..1.
   *  dt is wall-clock seconds since the last frame, at most 0.1. It is not slowed or stopped by hit stop, slow motion or the
   *  pause, so what belongs to the simulation moves in step() or by ctx.now, not by this dt. */
  frame(dt: number, alpha: number): void
}

// One shared result per path and options, but for pixels(): clone a scene (SkeletonUtils.clone for a skinned one) before you change it.
export interface Assets {
  gltf(path: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>
  texture(path: string, opts?: { srgb?: boolean; repeat?: boolean }): Promise<THREE.Texture>
  json<T>(path: string): Promise<T>
  binary(path: string): Promise<ArrayBuffer>
  /** A picture to read or cut up, already decoded, the first row at the top. Every call decodes it anew and gives you your own:
   *  close() it when you are done, since a large one is 64 MB. To put a picture on a surface, take texture(). */
  pixels(path: string): Promise<ImageBitmap>
  /** null when the file is not there (the optional files in public/local/), never an error in the console. */
  optional<T>(load: () => Promise<T>, manifestKey: string): Promise<T | null>
}

export type Action =
  'fire' | 'aim' | 'reload' | 'melee' | 'use' | 'swap' | 'jump' | 'sprint' | 'crouch' | 'pause' | 'slot1' | 'slot2'
export interface Input {
  /** -1..1, x right, y forward. Keyboard, gamepad and touch all end up here. */
  move: { x: number; y: number }
  /** Radians since the last step, already scaled by sensitivity. Reading clears it. */
  takeLook(): { yaw: number; pitch: number }
  held(a: Action): boolean
  /** True for everyone who asks during the one step after a press, then gone. */
  pressed(a: Action): boolean
  device: 'mouse' | 'pad' | 'touch'
  /** The touch controls that ui draws feed this. move as above. look in radians like takeLook, before sensitivity. */
  touch: {
    move(x: number, y: number): void
    look(yaw: number, pitch: number): void
    press(a: Action, down: boolean): void
  }
}

// ui changes a value and calls save(): that keeps it, and hands volume and quality to the parts that need them.
export interface Settings {
  volume: number
  music: number
  muted: boolean
  sensitivity: number
  fov: number
  shake: number
  gore: boolean
  quality: 'auto' | 'high' | 'low'
  /** For people whom flashing light harms. Whoever draws light that flashes reads it when it does, and keeps the light steady or leaves it out. What the player needs to see stays. */
  fewerFlashes: boolean
  /** Off: no slow motion and no shots, and the camera stays in the player's eyes. The short hit stop stays. fx keeps to it, so nobody else has to ask. */
  cinematic: boolean
  save(): void
}

// ---------------------------------------------------------------- world: src/world
export type Surface = 'concrete' | 'metal' | 'wood' | 'water' | 'ice' | 'flesh' | 'glass' | 'brick'
export interface Hit {
  point: THREE.Vector3
  normal: THREE.Vector3
  distance: number
  surface: Surface
}
export interface Spot {
  id: string
  zone: ZoneId
  position: THREE.Vector3
  yaw: number
}
export interface WindowSpot extends Spot {
  outside: THREE.Vector3
  inside: THREE.Vector3
  width: number
  sill: number
  /** A way in that is never boarded, like the slip. It has no entry in rules.boards. */
  open?: boolean
}
export interface DoorSpot extends Spot {
  cost: number
  joins: [ZoneId, ZoneId]
  label: string
  size: { w: number; h: number }
}
/** A coloured lamp that is not in the baked light. It lights whatever stands near it, the building and what moves alike, and the haze takes its colour. */
export interface Glow {
  id: string
  zone: ZoneId
  position: THREE.Vector3
  /** Linear, times how strong it is: at one metre a white wall gets this much. */
  color: THREE.Color
  /** Metres. Beyond it the lamp gives nothing. */
  reach: number
  /** Left out: it shines all round. dir has length 1 and may turn. inner and outer: half angles in radians, full light and none. */
  beam?: { dir: THREE.Vector3; inner: number; outer: number }
  /** 0 off .. 1, may change with every picture. */
  power: number
  /** The light of it on the building is in the bake: it is only for the air and for what moves. */
  baked?: boolean
}
/** All of them, and what a shader of another part needs to know them. */
export interface Glows {
  list: readonly Glow[]
  /** GLSL for `count` lamps: gAt[i] place and reach, gLight[i].rgb colour, vec3 gShine(int i, vec3 p, out vec3 to) the light at p without what stands between,
   *  float gFree(int i, vec3 fromLamp) how much of it gets past the building. */
  glsl: string
  count: number
  uniforms: Record<string, THREE.IUniform>
}
/** What hangs in a door and moves, for as long as the game runs. Whoever moves it keeps it up to date. */
export interface DoorLeaf {
  /** How many metres above the floor of the door are free under it right now. */
  readonly free: number
  /** The nearest place where a ray meets it. dir has length 1. The hit is only good until the next call. */
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null
}
export interface World extends Part {
  /** Yaw of a spot faces into the room: the side a player stands on. position is on the floor, centred. */
  start: Spot
  windows: WindowSpot[]
  doors: DoorSpot[]
  wallWeapons: (Spot & { weapon: WeaponId })[]
  perks: (Spot & { perk: PerkId })[]
  crates: Spot[]
  zones: { id: ZoneId; label: string }[]
  zoneAt(p: THREE.Vector3): ZoneId | null
  /** Static level and closed doors. Boards and zombies are not in it. Once the world has leaf, which it has not yet, a door with a leaf is the leaf alone, open or
   *  not, and never the closed door as well. */
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null
  /** Moves an upright capsule (feet at p) and slides it along what it meets. Writes p, returns what is under the feet. */
  move(
    p: THREE.Vector3,
    delta: THREE.Vector3,
    radius: number,
    height: number,
  ): { ground: Surface | null; hitWall: boolean; hitHead: boolean }
  /** Points on the floor from a to b, through open doors only. Empty when there is no way. Cheap enough for 24 zombies at 4 Hz. */
  path(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[]
  setDoor(id: DoorId, open: boolean): void
  /** Not in the world yet, see issue 589, and optional for that reason: call it as leaf?.(). While it is missing, ray knows a door only as closed, which stops
   *  every shot, or as open after setDoor, which stops none, whatever stations shows there. What it will do:
   *  Handed in once by stations, for a door that moves slowly enough to matter. From then on ray asks the leaf instead of the closed door, open or not, so
   *  that a shot passes below it and stops at what still hangs there. move keeps everybody out as long as the door is closed, as it always does, and once
   *  it is open only out of what is higher than leaf.free. path knows nothing of it. */
  leaf?(id: DoorId, leaf: DoorLeaf): void
  /** Brings the bounce light and the reflections of the room to things that move. Attach once to a material set. */
  light(root: THREE.Object3D): void
  /** The coloured lamps, always the same list. fx colours the haze around them. */
  glows?: Glows | undefined
  /** Ways for the camera that fx may use for the opening shot. Each goes from from to to, looks at look and is free of walls. tall: the most degrees
   *  that may be seen from top to bottom, on a phone held upright, where there is nothing to see above and below that. */
  shots?: {
    id: string
    from: THREE.Vector3
    to: THREE.Vector3
    look: THREE.Vector3
    fov: number
    tall?: number | undefined
  }[]
  /** 0 calm .. 1 the height of a tide: water level at the windows, fog, lamps that flicker. */
  setTide(level: number): void
}

// ---------------------------------------------------------------- player: src/player
export interface Player extends Part {
  /** Feet. */
  position: THREE.Vector3
  velocity: THREE.Vector3
  yaw: number
  pitch: number
  eye(out: THREE.Vector3): THREE.Vector3
  look(out: THREE.Vector3): THREE.Vector3
  health: number
  maxHealth: number
  alive: boolean
  radius: number
  hurt(damage: number, from: THREE.Vector3): void
  heal(amount: number): void
  /** Set by rules when a perk is bought or lost. */
  setPerks(perks: ReadonlySet<PerkId>): void
  /** Camera kick, in radians. Weapons and fx call it. */
  kick(pitch: number, yaw: number): void
  shake(amount: number, seconds: number): void
}

// ---------------------------------------------------------------- weapons: src/weapons
export interface WeaponStats {
  id: WeaponId
  name: string
  kind: 'pistol' | 'shotgun' | 'rifle' | 'smg' | 'heavy' | 'special' | 'melee'
  damage: number
  head: number
  pellets: number
  rpm: number
  auto: boolean
  mag: number
  reserve: number
  reload: number
  range: number
  pierce: number
  spread: number
  aimSpread: number
  recoil: { pitch: number; yaw: number }
  cost: number
  ammoCost: number
  crateOdds: number
  /** It burns something instead of firing rounds: mag is a full tank in hundredths, its slot counts down in fractions of one, and there is no reserve. Of kind
   *  'melee' without this a weapon needs nothing at all: mag, reserve and ammoCost are 0, and its board sells it once. */
  fuel?: boolean
}
/** An engine in the hands, for the sound. rev: how fast it turns, 0 idling to 1. load: how hard what it cuts holds it back, 0 to 1. on is false while it is out of
 *  fuel or on its way up. starts counts the pulls of the cord. */
export interface Motor {
  weapon: WeaponId
  on: boolean
  rev: number
  load: number
  starts: number
}
export interface Weapons extends Part {
  stats: Readonly<Record<string, WeaponStats>>
  /** level: how often this gun has been overhauled, nothing when never. It goes with the slot when another gun takes its place. */
  slots: (null | { id: WeaponId; mag: number; reserve: number; level?: number })[]
  active: number
  /** 0 hip .. 1 aimed, for the camera, the crosshair and the HUD. */
  aiming: number
  /** Current cone in radians, for the crosshair. */
  spread: number
  reloading: number
  /** Fills an empty slot, else replaces the one in hand. */
  give(id: WeaponId): void
  has(id: WeaponId): boolean
  refill(id?: WeaponId): void
  /**
   * One level more for a gun that is carried: from now on it does `damage` times what stats says, for body, head, blast and all.
   * The factor belongs to the slot, like the level. stats stays what the gun came with.
   * Rules sells it at the tool board of the gun and offers nothing while this is missing. The number comes from there.
   */
  overhaul?(id: WeaponId, damage: number): void
  setPerks(perks: ReadonlySet<PerkId>): void
  /** Both hands busy (boarding a window, opening a tin): the gun is lowered. */
  setBusy(busy: boolean): void
  /** Fit the hammer once using its local face centre. Return null if the rig is missing, so the
   *  station can draw its own hands. Otherwise return a callback to call after each board frame.
   *  The callback takes the world-space nail and palm targets (or null to release the plank) and
   *  the swing amount. It converts the targets to eye space and returns hand lift from 0 to 1. */
  boarding?(
    hammer: THREE.Mesh,
    face: THREE.Vector3,
  ): ((work: { point: THREE.Vector3; hold: THREE.Vector3 } | null, swing: number) => number) | null
  /** The engine of the weapon in hand, the same object all the time. null while that one has none or it is put away. */
  readonly motor?: Readonly<Motor> | null
  /** A stand-alone model for the wall and the salvage crate, shared geometry. */
  model(id: WeaponId): THREE.Object3D
}

// ---------------------------------------------------------------- zombies: src/zombies
export interface ZombieHit {
  id: number
  part: HitPart
  point: THREE.Vector3
  normal: THREE.Vector3
  distance: number
}
export interface ZombieView {
  id: number
  position: THREE.Vector3
  yaw: number
  gait: Gait
  state: 'outside' | 'window' | 'chase' | 'attack' | 'stagger' | 'dying' | 'gone'
  health: number
}
export interface Zombies extends Part {
  /** Most that may be up at once. The director keeps to it. */
  max: number
  alive: number
  list: readonly ZombieView[]
  spawn(at: WindowSpot, o: { health: number; gait: Gait; damage: number }): number | null
  /** All bodies a ray meets, nearest first. Weapons compare the distance with world.ray. */
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): ZombieHit[]
  /** First contact with the posed surface for a hand tool, or null on a miss.
   *  Unit direction, max in metres. The caller checks scenery and consumes
   *  the borrowed hit before starting the next query. */
  surfaceRay?(origin: THREE.Vector3, dir: THREE.Vector3, max: number): ZombieHit | null
  /** Everything within reach in front, for the melee. */
  near(p: THREE.Vector3, dir: THREE.Vector3, reach: number, halfAngle: number): ZombieHit[]
  /** Emits zombie:hit and zombie:die. push is metres per second. */
  damage(
    hit: ZombieHit,
    amount: number,
    o: {
      weapon: WeaponId
      dir: THREE.Vector3
      push: number
      by: 'gun' | 'melee' | 'blast' | 'pickup'
      /** Where the other pellets of the same shot went in. Only the eye asks for them: they add no damage and no scrip. */
      also?: readonly THREE.Vector3[]
      /** All pellets that hit this body, including the primary hit. Each damage is already in amount.
       *  Used for local injuries only. These entries are borrowed for the duration of damage(). */
      pellets?: readonly { hit: ZombieHit; damage: number }[] | undefined
      /** A fatal blade strike can remove the head, the struck section of an arm or the lower leg.
       *  A torso strike sometimes takes a forearm on the side of the hit. */
      severs?: boolean | undefined
    },
  ): void
  blast(at: THREE.Vector3, radius: number, amount: number, weapon: WeaponId): void
  killAll(by: 'pickup'): void
  /** The harpoon holds this one at a point of the world, for so long. Alive it cannot walk, dead it hangs there. Call it after damage(). */
  pin?(id: number, to: THREE.Vector3, seconds: number): void
  /** Whoever is up and still walks starts to run. Rules calls it for the last few of a tide, so that nobody has to search for them. */
  hurry?(): void
}

// ---------------------------------------------------------------- rules: src/rules (numbers only, no three.js meshes, runs in node)
/** label is a whole sentence without the key or the price: "Nail up a plank". hold is how many seconds use is held, 0 for a press. */
export interface Prompt {
  id: string
  kind: 'weapon' | 'ammo' | 'door' | 'perk' | 'crate' | 'take' | 'board'
  label: string
  cost: number
  can: boolean
  hold: number
}
/** Each its own maximum, and not all from the same run. streak: the most put down in a row without being hurt. */
export type Best = Readonly<{ tide: number; scrip: number; streak?: number }>
/** What ended the run. by: the gait of the one that struck, or the player's own blast. near: how many of the drowned were within 4 m,
 *  the one that struck included. behind: it came from outside the front half of the view. */
export interface LastBlow {
  by: Gait | 'blast'
  near: number
  behind: boolean
}
export interface Rules extends Part {
  /** Identity and starting health while the Foreman is alive. Current health comes from zombies.list. */
  readonly foreman?: { id: number; maxHealth: number } | null
  /** A key opens one door and services the player's weapons. Unused keys carry between tides. */
  readonly key?: boolean
  tide: number
  phase: 'slack' | 'rising'
  /** What is special about this tide, or about the next one in slack water. */
  special?: SpecialTide | null
  /** Still to come plus still alive. */
  left: number
  scrip: number
  kills: number
  headshots: number
  /** The best of all runs on this computer. */
  best?: Best
  perks: ReadonlySet<PerkId>
  boards: ReadonlyMap<WindowId, number>
  openDoors: ReadonlySet<DoorId>
  buffs: ReadonlyMap<PickupId, number>
  /** What the player looks at and stands near enough to use, or null. Holding or pressing use is handled in here. */
  prompt: Prompt | null
  /** What a tin costs right now. Second Wind gets dearer each time it is bought: ask at run:start and at every perk event. */
  priceOf?(perk: PerkId): number
  /**
   * What use would cost at the spot with this id right now, or -1 when nothing is for sale there: the door is open, the tin is eaten, the gun has all it can get,
   * the crane is at work, empty or somewhere else. A prompt there has `can` when this is 0 or more and not more than the scrip. Allocates nothing: ask in every step.
   */
  asks?(spot: string): number
  /** 0..1 while use is held. */
  progress: number
  earn(amount: number, reason: Events['scrip']['reason'], at?: THREE.Vector3): void
  spend(amount: number): boolean
  /** A zombie pulls a board off. Returns how many are left. */
  breakBoard(id: WindowId, dir: THREE.Vector3): number
}
export const MAX_BOARDS = 6

// ---------------------------------------------------------------- stations: src/stations
// What stands in the world and answers to rules: boards, doors, wall weapons, the salvage crane, the tin lockers, pickups.
/** A door that a motor opens. seconds: from door:open until everything hangs still. view: a good place for a camera during that time, free of walls, with
 *  the machine and the opening in the picture. */
export interface DoorMachine {
  seconds: number
  view: { from: THREE.Vector3; look: THREE.Vector3; fov: number }
}
export interface Stations extends Part {
  /**
   * Where one of the drowned holds the plank that it pulls at, as of the last step, or null when it holds none. Left hand first.
   * on: 0 away, 1 holds. at: the place on the edge of the plank. turn: x along the plank to its left, y over the edge, z into the room. In the world.
   * The same object each time: read it, do not keep it.
   */
  grip?(id: number): {
    on: [number, number]
    at: readonly [THREE.Vector3, THREE.Vector3]
    turn: readonly [THREE.Quaternion, THREE.Quaternion]
  } | null
  /** Rules asks the crane for a weapon to be shown; stations plays it out and rules gives the weapon. */
  crateAt: Spot
  /** The machine of a door, or null when it has none. The same object each time. It sends door:machine. */
  machine?(id: DoorId): DoorMachine | null
}

// ---------------------------------------------------------------- fx: src/fx
export interface Fx extends Part {
  /** Draws the whole frame: scene, bloom, grain, damage and low-health looks. */
  render(dt: number): void
  resize(): void
  /** Freezes the simulation for a few hundredths of a second. main.ts reads and clears it. */
  hitStop(seconds: number): void
  takeStop(): number
  /** Slow motion factor, 0.2..1. It only changes how fast steps are taken, never what happens in one. */
  timeScale: number
  /** Set while the camera is away from the player's eyes, for whoever has to hide or hush something meanwhile. seconds is how long the shot is, k
   *  how far it is, 0..1. Any press ends it at once, only that of 'last' goes on when somebody just walks. The one of kind 'opening' is before the first step of a run. In a step that has it set, and in the next one, nothing that is pressed, held or turned counts,
   *  so that nobody walks blind and the press that ends it costs no round. Nothing else in a step may depend on it. */
  shot: { kind: string; seconds: number; k: number } | null
  /** Lets blood and water show on what the player holds. Call it once for a set of materials that nothing else uses, after world.light(root). */
  soil?(root: THREE.Object3D): void
}

// ---------------------------------------------------------------- sound: src/sound
export interface Sound extends Part {
  /** After the first click: browsers keep sound off until then. */
  wake(): void
  setVolume(master: number, music: number, muted: boolean): void
}

// ---------------------------------------------------------------- ui: src/ui
// Build the DOM in createUi: show('loading') and setProgress are called before init() is done. `on` is filled in after createUi.
export interface Ui extends Part {
  setProgress(done: number, label: string): void
  show(screen: Screen): void
  /** main.ts passes these in; ui calls them from its buttons. */
  on: { play(mode?: 'practice'): void; resume(): void; restart(): void; quit(): void }
}
