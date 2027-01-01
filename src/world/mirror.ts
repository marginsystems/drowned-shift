// The wet floors mirror the room at the same resolution as the camera.
import * as THREE from 'three'
import type { Shared } from './shade.ts'

/** What is not the building and has more triangles than this in one piece costs more than its picture in a puddle is worth. */
const HEAVY = 5000
const X = /*@__PURE__*/ new THREE.Matrix4().makeScale(-1, 1, 1),
  DOWN = /*@__PURE__*/ new THREE.Matrix4().makeScale(1, -1, 1)
const HALF = /*@__PURE__*/ new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

/**
 * Puts `out` where `eye` is seen from in a floor at height 0, and cuts away all that lies under that floor.
 * The picture it takes is turned left to right, or every triangle would show its back; `at` leads from a point of the world to its place there.
 */
export function mirrored(eye: THREE.PerspectiveCamera, out: THREE.PerspectiveCamera, at: THREE.Matrix4): void {
  out.matrixWorld.multiplyMatrices(DOWN, eye.matrixWorld).multiply(X)
  out.matrixWorldInverse.copy(out.matrixWorld).invert()
  const p = out.projectionMatrix.copy(eye.projectionMatrix).elements
  // The near plane becomes the floor (Eric Lengyel, Oblique View Frustum Depth Projection and Clipping).
  floor.set(up, 0).applyMatrix4(out.matrixWorldInverse)
  const n = floor.normal,
    q = corner.set((Math.sign(n.x) + p[8]!) / p[0]!, (Math.sign(n.y) + p[9]!) / p[5]!, -1, (1 + p[10]!) / p[14]!)
  const k = 2 / (n.x * q.x + n.y * q.y + n.z * q.z + floor.constant * q.w)
  p[2] = n.x * k
  p[6] = n.y * k
  p[10] = n.z * k + 1
  p[14] = floor.constant * k
  out.projectionMatrixInverse.copy(out.projectionMatrix).invert()
  at.copy(HALF).multiply(out.projectionMatrix).multiply(out.matrixWorldInverse)
}
const up = /*@__PURE__*/ new THREE.Vector3(0, 1, 0),
  floor = /*@__PURE__*/ new THREE.Plane(),
  corner = /*@__PURE__*/ new THREE.Vector4()

/** Whether any of the floor can be in the picture: the lowest line of sight has to go down. */
export function looksDown(eye: THREE.PerspectiveCamera): boolean {
  const m = eye.matrixWorld.elements,
    p = eye.projectionMatrixInverse.elements
  if (m[13]! <= 0) return false
  // The four corners: x and y of the picture through the projection, then the height of that direction in the world.
  for (let i = 0; i < 4; i++) {
    const x = (i & 1 ? 1 : -1) * p[0]!,
      y = (i & 2 ? 1 : -1) * p[5]!
    if (m[1]! * x + m[5]! * y - m[9]! < 0) return true
  }
  return false
}

/**
 * Makes `target` of the same kind as the one the picture itself is drawn into: samples, type and depth. On Metal they are part of what is built for
 * every material, and with others the first look at a wet floor builds all of them once more, in the middle of a run.
 */
export function alike(target: THREE.WebGLRenderTarget, into: THREE.WebGLRenderTarget): void {
  const a = target.texture,
    b = into.texture,
    d = target.depthTexture,
    e = into.depthTexture
  if (
    target.samples === into.samples &&
    a.type === b.type &&
    a.format === b.format &&
    target.stencilBuffer === into.stencilBuffer &&
    d?.type === e?.type &&
    d?.format === e?.format
  )
    return
  target.dispose()
  d?.dispose()
  target.samples = into.samples
  a.type = b.type
  a.format = b.format
  target.stencilBuffer = into.stencilBuffer
  target.depthTexture = e
    ? new THREE.DepthTexture(
        target.width,
        target.height,
        e.type,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        e.format,
      )
    : null
}

export interface Mirror {
  target: THREE.WebGLRenderTarget
  draws: number
}

/** `shows`: the names of what stands in the scene beside the building and is worth a second drawing. What holds a lamp stays too: one lamp less would build every shader again.
 *  `before` is told each camera just before its picture, first that of the puddles and then the eye. It says whether the shadows are of another place,
 *  after a cut: then the puddles need them drawn before the eye does.
 *  `all`: this is the picture that sends all there is to the graphics card, before anybody plays. The mirror is in it wherever the eye looks. */
export function createMirror(
  scene: THREE.Scene,
  eye: THREE.PerspectiveCamera,
  uniforms: Shared,
  high: () => boolean,
  building: THREE.Object3D,
  shows: ReadonlySet<string>,
  before: (camera: THREE.Camera) => boolean = () => false,
  all: () => boolean = () => false,
): Mirror {
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: true,
    resolveDepthBuffer: false,
  }) // nobody asks how deep a puddle is
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  none.needsUpdate = true
  const from = new THREE.PerspectiveCamera()
  from.matrixAutoUpdate = from.matrixWorldAutoUpdate = false
  const place = new THREE.Matrix4(),
    hidden: THREE.Object3D[] = [],
    keeps = new WeakMap<THREE.Object3D, boolean>(),
    heavy = new WeakMap<THREE.Object3D, THREE.Object3D[]>()
  uniforms.wMirror = { value: none }
  uniforms.wMirrorAt = { value: place }
  uniforms.wMirrorOn = { value: 0 }
  const picture = uniforms.wMirror,
    on = uniforms.wMirrorOn
  const keep = (o: THREE.Object3D) => {
    let k = keeps.get(o)
    if (k === undefined) {
      k = o === building || shows.has(o.name)
      if (!k)
        o.traverse(q => {
          if ((q as THREE.Light).isLight || (q as THREE.Camera).isCamera) k = true
        })
      keeps.set(o, k)
    }
    return k
  }
  const hide = (o: THREE.Object3D) => {
    if (o.visible) {
      o.visible = false
      hidden.push(o)
    }
  }
  const weight = (o: THREE.Object3D) => {
    let list = heavy.get(o)
    if (!list) {
      list = []
      o.traverse(q => {
        const g = (q as THREE.Mesh).geometry
        if ((q as THREE.Mesh).isMesh && (g.index ?? g.getAttribute('position')).count / 3 > HEAVY) list!.push(q)
      })
      heavy.set(o, list)
    }
    return list
  }
  const self: Mirror = { target, draws: 0 }
  let busy = false
  // three.js hands a scene the target it is drawn into; the types only know what a mesh gets.
  type Hook = (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    into: THREE.WebGLRenderTarget | null,
  ) => void
  const was = scene.onBeforeRender as unknown as Hook
  const hook: Hook = (renderer, s, camera, into) => {
    was.call(scene, renderer, s, camera, into)
    if (busy || camera !== eye) return
    try {
      reflect(renderer, into)
    } finally {
      before(eye)
    }
  }
  function reflect(renderer: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget | null) {
    on.value = 0
    picture.value = none // while it is drawn into, nobody may look at it
    if (!high() || !(all() || looksDown(eye))) return
    if (into) alike(target, into)
    const full = into ? into.width : renderer.domElement.width,
      tall = into ? into.height : renderer.domElement.height
    const w = Math.max(2, full),
      h = Math.max(2, tall)
    if (target.width !== w || target.height !== h) target.setSize(w, h)
    mirrored(eye, from, place)
    const face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel(),
      auto = scene.matrixWorldAutoUpdate,
      shadows = renderer.shadowMap.autoUpdate
    busy = true
    try {
      for (const o of scene.children)
        if (!keep(o)) hide(o)
        else if (o !== building) for (const q of weight(o)) hide(q)
      renderer.shadowMap.needsUpdate = before(from)
      scene.matrixWorldAutoUpdate = false
      renderer.shadowMap.autoUpdate = false // both are for the picture itself to do
      renderer.setRenderTarget(target)
      if (!renderer.autoClear) renderer.clear()
      renderer.render(scene, from)
      self.draws++
      on.value = 1
      picture.value = target.texture
    } finally {
      for (const o of hidden) o.visible = true
      hidden.length = 0
      scene.matrixWorldAutoUpdate = auto
      renderer.shadowMap.autoUpdate = shadows
      renderer.shadowMap.needsUpdate = false
      busy = false
      renderer.setRenderTarget(into, face, level)
    }
  }
  scene.onBeforeRender = hook as unknown as typeof scene.onBeforeRender
  return self
}
