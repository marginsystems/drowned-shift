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
export type SpecialTide = 'fog' | 'rush'
export type Habit = 'planks' | 'sides' | 'low' | 'rest'
type KilledBy = 'gun' | 'melee' | 'blast' | 'pickup'
export type Screen = 'loading' | 'menu' | 'play' | 'pause' | 'over'

interface RunOver {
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

interface TideClear {
  tide: number
  slack: number
  next?: SpecialTide | undefined
  learned?: Habit | undefined
}

interface ScripChange {
  amount: number
  total: number
  reason: 'hit' | 'kill' | 'headshot' | 'melee' | 'combo' | 'board' | 'pickup' | 'spend'
  at?: THREE.Vector3 | undefined
}

interface ShotFired {
  weapon: WeaponId
  origin: THREE.Vector3
  dir: THREE.Vector3
  muzzle: THREE.Vector3
  eject?: THREE.Vector3 | undefined
}

interface ShotImpact {
  point: THREE.Vector3
  normal: THREE.Vector3
  surface: Surface
  weapon: WeaponId
}

interface BodyHit {
  id: number
  part: HitPart
  damage: number
  point: THREE.Vector3
  dir: THREE.Vector3
  weapon: WeaponId
  lethal: boolean
}

interface BodyDeath {
  id: number
  part: HitPart
  point: THREE.Vector3
  dir: THREE.Vector3
  weapon: WeaponId
  by: KilledBy
  gibbed: boolean
}

interface Combo {
  count: number
  at: THREE.Vector3
  over?: boolean
  seconds?: number
}

interface Moment {
  kind: 'combo' | 'multi' | 'close' | 'last'
  at: THREE.Vector3
  id?: number
  dir?: THREE.Vector3
  safe: boolean
}

interface BodyLanding {
  id: number
  part: 'knee' | 'hand' | 'body'
  at: THREE.Vector3
  surface: Surface
  speed: number
}

interface BoardBreak {
  window: WindowId
  left: number
  at: THREE.Vector3
  dir: THREE.Vector3
}

interface DoorMachineStage {
  door: DoorId
  what: 'contactor' | 'motor' | 'chain' | 'free' | 'slat' | 'off' | 'stop'
  at: THREE.Vector3
  seconds?: number | undefined
}

interface Purchase {
  kind: 'weapon' | 'ammo' | 'door' | 'perk' | 'crate'
  id: string
  cost: number
  at: THREE.Vector3
  level?: number
}

interface CrateStage {
  stage: 'lift' | 'roll' | 'offer' | 'taken' | 'sunk' | 'move'
  weapon?: WeaponId | undefined
  at: THREE.Vector3
  seconds?: number
}

interface PickupDrop {
  id: number
  pickup: PickupId
  at: THREE.Vector3
  seconds?: number
}

export interface Events {
  screen: { screen: Screen; from: Screen }
  quality: { quality: Ctx['quality'] }
  'graphics:restored': { wait(until: Promise<unknown>): void }
  'run:start': { seed: number }
  'run:over': RunOver
  'tide:start': { tide: number; total: number; special?: SpecialTide }
  'tide:clear': TideClear
  lightning: Record<string, never>
  scrip: ScripChange
  'weapon:fire': ShotFired
  'weapon:cycle': { weapon: WeaponId; eject?: THREE.Vector3 | undefined }
  'weapon:dry': { weapon: WeaponId }
  'weapon:jam': { weapon: WeaponId; what: 'stops' | 'racks' | 'clears' }
  'weapon:reload': { weapon: WeaponId; seconds: number; stage: 'start' | 'out' | 'in' | 'rack' | 'done' }
  'weapon:handle': { weapon: WeaponId; what: 'drop' | 'knock' | 'spin' | 'throw' }
  'weapon:swap': { from: WeaponId | null; to: WeaponId }
  'weapon:impact': ShotImpact
  blast: { at: THREE.Vector3; radius: number; weapon: WeaponId }
  melee: { hit: boolean }
  'weapon:swing': { weapon: WeaponId; heavy: boolean; side: 1 | -1 }
  'zombie:spawn': { id: number; gait: Gait; at: THREE.Vector3 }
  'foreman:rise': { id: number; at: THREE.Vector3 }
  'foreman:down': { id: number; at: THREE.Vector3 }
  'zombie:hit': BodyHit
  'zombie:die': BodyDeath
  combo: Combo
  moment: Moment
  'zombie:growl': { id: number; at: THREE.Vector3; mood: 'idle' | 'chase' | 'attack' | 'hurt' | 'scream' }
  'zombie:step': { id: number; at: THREE.Vector3; gait: Gait }
  'zombie:swing': { id: number; at: THREE.Vector3; hit: boolean }
  'zombie:land': BodyLanding
  'board:break': BoardBreak
  'board:fix': { window: WindowId; left: number; at: THREE.Vector3 }
  'door:open': { door: DoorId; at: THREE.Vector3 }
  'door:machine': DoorMachineStage
  buy: Purchase
  'buy:refused': { reason: 'scrip' | 'owned' | 'busy'; at: THREE.Vector3 }
  crate: CrateStage
  perk: { perk: PerkId; owned: boolean }
  'pickup:drop': PickupDrop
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

export interface Ctx {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  bus: Bus
  input: Input
  settings: Settings
  quality: 'high' | 'low'
  practice?: boolean
  now: number
  random(): number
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
  init(): Promise<void>
  reset(): void
  step(dt: number): void
  frame(dt: number, alpha: number): void
  dispose?(): void
}

export interface Assets {
  gltf(path: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>
  texture(path: string, opts?: { srgb?: boolean; repeat?: boolean }): Promise<THREE.Texture>
  json<T>(path: string): Promise<T>
  binary(path: string): Promise<ArrayBuffer>
  pixels(path: string): Promise<ImageBitmap>
  optional<T>(load: () => Promise<T>, manifestKey: string): Promise<T | null>
}

export type Action =
  'fire' | 'aim' | 'reload' | 'melee' | 'use' | 'swap' | 'jump' | 'sprint' | 'crouch' | 'pause' | 'slot1' | 'slot2'
export interface Input {
  move: { x: number; y: number }
  takeLook(): { yaw: number; pitch: number }
  held(a: Action): boolean
  pressed(a: Action): boolean
  device: 'mouse' | 'pad' | 'touch'
  touch: {
    move(x: number, y: number): void
    look(yaw: number, pitch: number): void
    press(a: Action, down: boolean): void
  }
}

export interface Settings {
  volume: number
  music: number
  muted: boolean
  sensitivity: number
  fov: number
  shake: number
  gore: boolean
  quality: 'auto' | 'high' | 'low'
  fewerFlashes: boolean
  cinematic: boolean
  save(): void
}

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
  open?: boolean
}
export interface DoorSpot extends Spot {
  cost: number
  joins: [ZoneId, ZoneId]
  label: string
  size: { w: number; h: number }
}
export interface Glow {
  id: string
  zone: ZoneId
  position: THREE.Vector3
  color: THREE.Color
  reach: number
  beam?: { dir: THREE.Vector3; inner: number; outer: number }
  power: number
  baked?: boolean
}
export interface Glows {
  list: readonly Glow[]
  glsl: string
  count: number
  uniforms: Record<string, THREE.IUniform>
}
export interface DoorLeaf {
  readonly free: number
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null
}
interface OpeningShot {
  id: string
  from: THREE.Vector3
  to: THREE.Vector3
  look: THREE.Vector3
  fov: number
  tall?: number | undefined
}

export interface World extends Part {
  start: Spot
  windows: WindowSpot[]
  doors: DoorSpot[]
  wallWeapons: (Spot & { weapon: WeaponId })[]
  perks: (Spot & { perk: PerkId })[]
  crates: Spot[]
  zones: { id: ZoneId; label: string }[]
  zoneAt(p: THREE.Vector3): ZoneId | null
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null
  move(
    p: THREE.Vector3,
    delta: THREE.Vector3,
    radius: number,
    height: number,
  ): { ground: Surface | null; hitWall: boolean; hitHead: boolean }
  path(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[]
  setDoor(id: DoorId, open: boolean): void
  leaf?(id: DoorId, leaf: DoorLeaf): void
  light(root: THREE.Object3D): void
  glows?: Glows | undefined
  shots?: OpeningShot[]
  setTide(level: number): void
}

export interface Player extends Part {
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
  setPerks(perks: ReadonlySet<PerkId>): void
  kick(pitch: number, yaw: number): void
  shake(amount: number, seconds: number): void
}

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
  fuel?: boolean
}
export interface Motor {
  weapon: WeaponId
  on: boolean
  rev: number
  load: number
  starts: number
}
interface Slot {
  id: WeaponId
  mag: number
  reserve: number
  level?: number
}

export interface Weapons extends Part {
  stats: Readonly<Record<string, WeaponStats>>
  slots: (null | Slot)[]
  active: number
  aiming: number
  spread: number
  reloading: number
  give(id: WeaponId): void
  has(id: WeaponId): boolean
  refill(id?: WeaponId): void
  overhaul?(id: WeaponId, damage: number): void
  setPerks(perks: ReadonlySet<PerkId>): void
  setBusy(busy: boolean): void
  boarding?(
    hammer: THREE.Mesh,
    face: THREE.Vector3,
  ): ((work: { point: THREE.Vector3; hold: THREE.Vector3 } | null, swing: number) => number) | null
  readonly motor?: Readonly<Motor> | null
  model(id: WeaponId): THREE.Object3D
}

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
interface BlowToBody {
  weapon: WeaponId
  dir: THREE.Vector3
  push: number
  by: KilledBy
  also?: readonly THREE.Vector3[]
  pellets?: readonly { hit: ZombieHit; damage: number }[] | undefined
  severs?: boolean | undefined
}
export interface Zombies extends Part {
  max: number
  alive: number
  list: readonly ZombieView[]
  spawn(at: WindowSpot, o: { health: number; gait: Gait; damage: number }): number | null
  ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): ZombieHit[]
  surfaceRay?(origin: THREE.Vector3, dir: THREE.Vector3, max: number): ZombieHit | null
  near(p: THREE.Vector3, dir: THREE.Vector3, reach: number, halfAngle: number): ZombieHit[]
  damage(hit: ZombieHit, amount: number, o: BlowToBody): void
  blast(at: THREE.Vector3, radius: number, amount: number, weapon: WeaponId): void
  killAll(by: 'pickup'): void
  pin?(id: number, to: THREE.Vector3, seconds: number): void
  hurry?(): void
}

export interface Prompt {
  id: string
  kind: 'weapon' | 'ammo' | 'door' | 'perk' | 'crate' | 'take' | 'board'
  label: string
  cost: number
  can: boolean
  hold: number
}
export type Best = Readonly<{ tide: number; scrip: number; streak?: number }>
export interface LastBlow {
  by: Gait | 'blast'
  near: number
  behind: boolean
}
export interface Rules extends Part {
  readonly foreman?: { id: number; maxHealth: number } | null
  readonly key?: boolean
  tide: number
  phase: 'slack' | 'rising'
  special?: SpecialTide | null
  left: number
  scrip: number
  kills: number
  headshots: number
  best?: Best
  perks: ReadonlySet<PerkId>
  boards: ReadonlyMap<WindowId, number>
  openDoors: ReadonlySet<DoorId>
  buffs: ReadonlyMap<PickupId, number>
  prompt: Prompt | null
  priceOf?(perk: PerkId): number
  asks?(spot: string): number
  progress: number
  earn(amount: number, reason: Events['scrip']['reason'], at?: THREE.Vector3): void
  spend(amount: number): boolean
  breakBoard(id: WindowId, dir: THREE.Vector3): number
}
export const MAX_BOARDS = 6

export interface DoorMachine {
  seconds: number
  view: { from: THREE.Vector3; look: THREE.Vector3; fov: number }
}
export interface Stations extends Part {
  grip?(id: number): {
    on: [number, number]
    at: readonly [THREE.Vector3, THREE.Vector3]
    turn: readonly [THREE.Quaternion, THREE.Quaternion]
  } | null
  crateAt: Spot
  machine?(id: DoorId): DoorMachine | null
}

export interface Fx extends Part {
  render(dt: number): void
  resize(): void
  hitStop(seconds: number): void
  takeStop(): number
  timeScale: number
  shot: { kind: string; seconds: number; k: number } | null
  soil?(root: THREE.Object3D): void
}

export interface Sound extends Part {
  wake(): void
  setVolume(master: number, music: number, muted: boolean): void
}

interface UiActions {
  play(mode?: 'practice'): void
  resume(): void
  restart(): void
  quit(): void
}
export interface Ui extends Part {
  setProgress(done: number, label: string): void
  show(screen: Screen): void
  on: UiActions
}
