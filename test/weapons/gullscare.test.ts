import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { expect, it } from 'vitest'
import { SEAT, TWIN } from '../../src/weapons/gullscare.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { MOVES, type Frame } from '../../src/weapons/moves.ts'
import { assemble, GUN_FOV } from '../../src/weapons/rig.ts'
import { RELEASE } from '../../src/weapons/twinload.ts'
import { gltf } from './files.ts'

const { axis, half, hinge, breech, shellZ, muzzleZ, swing, lever, turn } = TWIN

async function shotgun() {
  const gun = (await gltf('weapons/pump.glb')).scene.getObjectByName('gun')!.clone()
  const part = (name: string) => gun.getObjectByName(name) as THREE.Mesh
  return {
    gun,
    barrels: part('pump'),
    release: part('lever'),
    shell: part('shell'),
    body: part('body'),
    sight: part('sight').position,
    muzzle: part('muzzle').position,
    eject: part('eject').position,
  }
}

function tree(mesh: THREE.Mesh) {
  const geometry = mesh.geometry.clone(),
    bvh = new MeshBVH(geometry)
  return { bvh, shape: Object.assign(geometry, { boundsTree: bvh }) }
}

it('keeps the bead clear above the rib, between the two hollow muzzles', async () => {
  const { barrels, sight, muzzle, eject } = await shotgun()
  expect(barrels.position.toArray()).toEqual(hinge)
  expect(muzzle.toArray()).toEqual([0, axis, muzzleZ])
  expect(eject.toArray()).toEqual([0, axis, breech])
  const positions = barrels.geometry.getAttribute('position')
  const bead = new THREE.Box3(),
    point = new THREE.Vector3()
  let high = -Infinity
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).add(barrels.position)
    if (point.z < -0.62 && point.y > 0.048) bead.expandByPoint(point)
    else if (point.z < sight.z) high = Math.max(high, point.y)
  }
  expect(bead.isEmpty()).toBe(false)
  expect(Math.abs(bead.getCenter(point).x - sight.x)).toBeLessThan(0.0001)
  expect(bead.max.y - high).toBeGreaterThan(0.003)
  expect(Math.abs(sight.y - bead.max.y)).toBeLessThan(0.001)

  const { bvh } = tree(barrels)
  for (const x of [-half, half]) {
    // Parallel rays test the opening all the way through. A second ring
    // must meet the muzzle itself, even when viewed perfectly end on.
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      const along = (r: number) =>
        bvh.raycastFirst(
          new THREE.Ray(
            new THREE.Vector3(x + r * Math.cos(a), axis + r * Math.sin(a), muzzleZ - 0.01).sub(barrels.position),
            new THREE.Vector3(0, 0, 1),
          ),
          THREE.DoubleSide,
        )
      expect(along(0.0092)).toBeNull()
      expect(along(0.0108)?.distance).toBeCloseTo(0.01, 4)
    }
  }
})

it('turns the thumb pad clear of the grip, with just its spindle inside the action', async () => {
  const { release, body } = await shotgun()
  expect(release.position.toArray()).toEqual(lever)
  const { bvh } = tree(body)
  const pad = release.geometry.clone(),
    pos = pad.getAttribute('position'),
    idx = pad.getIndex()!,
    outside = []
  for (let i = 0; i < idx.count; i += 3) {
    const triangle = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]
    if (triangle.every(n => pos.getY(n) >= 0)) outside.push(...triangle)
  }
  pad.setIndex(outside)
  const handle = tree(new THREE.Mesh(pad)),
    pose = new THREE.Matrix4()
  const press = handle.bvh.raycastFirst(new THREE.Ray(new THREE.Vector3(0, 0.02, 0.053), new THREE.Vector3(0, -1, 0)))
  expect(press?.point.y).toBeCloseTo(0.005, 3)
  for (let i = 0; i <= 24; i++) {
    pose.makeRotationY((turn * i) / 24).setPosition(release.position)
    expect(bvh.intersectsGeometry(handle.shape, pose), 'release step ' + i).toBe(false)
  }
})

it('opens around the pin without crossing the standing breech and seats both rims flush', async () => {
  const { barrels, body, shell } = await shotgun()
  const moving = tree(barrels),
    fixed = tree(body),
    round = tree(shell)
  round.shape.computeBoundingBox()
  expect(shellZ + round.shape.boundingBox!.max.z).toBeCloseTo(breech, 5)
  const action = new THREE.Matrix4(),
    cartridge = new THREE.Matrix4()
  for (let i = 0; i <= 48; i++) {
    const fraction = i / 48
    action.makeRotationX(swing * fraction).setPosition(barrels.position)
    expect(fixed.bvh.intersectsGeometry(moving.shape, action), 'hinge step ' + i).toBe(false)
    for (const x of [-half, half]) {
      // Closed to open with a round already seated, then along the actual
      // insertion path from just outside the barrels to the rebate.
      const fit = (travel: number) => cartridge.makeTranslation(x, axis, shellZ + travel - hinge[2])
      expect(fixed.bvh.intersectsGeometry(round.shape, fit(0).premultiply(action)), 'breech step ' + i).toBe(false)
      expect(moving.bvh.intersectsGeometry(round.shape, fit(fraction * 0.06)), 'chamber step ' + i).toBe(false)
    }
  }
})

it('frames both loose shells and the chamber mouths together on an upright phone', async () => {
  const { gun, shell } = await shotgun()
  gun.name = 'pump'
  const model = assemble(gun, HOLDS.pump),
    aspect = 390 / 844
  const camera = new THREE.PerspectiveCamera(GUN_FOV, aspect, 0.001, 5)
  const frame: Frame = {
    model,
    aspect,
    gun: { ...HOLDS.pump.hip },
    part(name, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const p = model.parts.get(name)
      if (!p) return
      p.node.position.set(p.home.x + x, p.home.y + y, p.home.z + z)
      p.node.rotation.set(p.turn.x + rx, p.turn.y + ry, p.turn.z + rz)
    },
    hide() {},
    swap() {},
    hold() {},
    open() {},
    spin() {},
  }
  const visible = (p: THREE.Vector3) => {
    const { x, y } = p.project(camera)
    expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.98)
  }
  for (const part of [0.23, 0.325, 0.36, RELEASE]) {
    const g = (frame.gun = { ...HOLDS.pump.hip })
    MOVES.pump({ stage: 'each', part, mag: 0, pair: true, empty: true, since: 9, interval: 0.8, cycle: 0.27 }, frame)
    gun.position.set(g.x, g.y, g.z)
    gun.rotation.set(g.rx, g.ry, g.rz)
    gun.updateMatrixWorld(true)
    for (const name of ['shell', 'port']) {
      const node = model.parts.get(name)!.node
      const bounds = new THREE.Box3().setFromBufferAttribute(
        shell.geometry.getAttribute('position') as THREE.BufferAttribute,
      )
      for (const z of [bounds.min.z, bounds.max.z]) visible(node.localToWorld(new THREE.Vector3(0, 0, z)))
    }
    for (const x of [-half, half])
      visible(
        gun.localToWorld(
          new THREE.Vector3(x, axis, breech - hinge[2])
            .applyAxisAngle(new THREE.Vector3(1, 0, 0), swing)
            .add(new THREE.Vector3(...hinge)),
        ),
      )
  }
})

it('keeps the thrown hulls clear of one another, the receiver and both barrels until seated', async () => {
  const { gun, barrels, body, shell } = await shotgun()
  gun.name = 'pump'
  const model = assemble(gun, HOLDS.pump),
    round = tree(shell)
  const steel = [body, barrels].map(node => ({ node, ...tree(node) }))
  const shells = ['shell', 'port', 'starboard'].map(name => model.parts.get(name)!.node)
  const frame: Frame = {
    model,
    gun: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    part(name, ...by) {
      const p = model.parts.get(name)
      if (p)
        by.forEach((v, i) => {
          p.want[i] += v ?? 0
        })
    },
    hide(name, on) {
      const p = model.parts.get(name)
      if (p) p.hidden = on
    },
    swap() {},
    hold() {},
    open() {},
    spin() {},
  }
  const relative = new THREE.Matrix4()
  for (const [pair, mag] of [
    [false, 0],
    [false, 1],
    [true, 0],
  ] as const) {
    // Sample the carry, the free flight, then both sides of the change from loose to seated.
    for (let i = 0; i <= 160; i++) {
      const part = i <= 40 ? (RELEASE * i) / 40 : RELEASE + ((SEAT - RELEASE) * (i - 40)) / 120
      const at = `${pair ? 'pair' : mag ? 'left' : 'right'} at ${part.toFixed(4)}`
      for (const p of model.parts.values()) {
        p.want.fill(0)
        p.hidden = false
      }
      MOVES.pump({ stage: 'each', part, mag, pair, empty: !mag, since: 9, interval: 0.8, cycle: 0.27 }, frame)
      for (const {
        node,
        home,
        turn,
        want: [x, y, z, rx, ry, rz],
        hidden,
      } of model.parts.values()) {
        node.position.set(home.x + x, home.y + y, home.z + z)
        node.rotation.set(turn.x + rx, turn.y + ry, turn.z + rz)
        node.visible = !hidden
      }
      gun.updateMatrixWorld(true)
      const visible = shells.filter(s => s.visible)
      expect(visible.length, at).toBe(pair || mag ? 2 : 1)
      for (const s of visible)
        for (const { node, bvh } of steel) {
          relative.copy(node.matrixWorld).invert().multiply(s.matrixWorld)
          expect(bvh.intersectsGeometry(round.shape, relative), `${at}, ${s.name} against ${node.name}`).toBe(false)
        }
      if (visible.length === 2) {
        relative.copy(visible[0].matrixWorld).invert().multiply(visible[1].matrixWorld)
        expect(round.bvh.intersectsGeometry(round.shape, relative), `${at}, shell against shell`).toBe(false)
      }
    }
  }
}, 30000)
