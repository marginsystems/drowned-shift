// Blood on the eye: drops with a thickness, that hang at the edge of the picture, let go, run down and leave a thin trail that dries.
// They live in a small picture of how thick the film is at each place. What is there gets thinner by itself, and each drop is drawn into it
// where it is now, so a drop that runs draws its own trail. The last pass bends, darkens and lights the picture by that thickness.
import * as THREE from 'three'

/** How many drops there can be, how tall the small picture is, and for how many seconds the last of a film still shows. */
/** The middle of the picture, where one aims, stays free: so many heights of it to each side. */
export const CLEAR = 0.17
const ROOM = 120,
  TALL = 540,
  DRY = 9
const u = <T>(value: T) => ({ value })
export interface Drop {
  x: number
  y: number
  r: number
  run: number
  hold: number
  age: number
  long: number
  turn: number
  seed: number
}

export interface Spatter {
  /** For the shader that takes it. film.r: how thick, 0 nothing .. 1 the middle of a large drop. */
  uniforms: { film: { value: THREE.Texture }; filmed: { value: number } }
  /** A blow from (x, y), length 1, y up: the side of the picture that gets it. much: 0..1. */
  blow(x: number, y: number, much: number): void
  /** A few specks from a kill close by. */
  specks(n: number): void
  frame(dt: number, aspect: number): void
  /** For the tests. x, y in heights of the picture from its middle, r: how large, 0 is none. */
  readonly drops: readonly Drop[]
  render(): void
  /** Draws the film once where nobody sees it, or its shaders would be built at the first hit one takes. What is on the glass stays. */
  prepare(): void
  /** Marks the film targets lost after a graphics reset so the next prepare() rebuilds both. */
  lost(): void
  reset(): void
  dispose(): void
}
export function createSpatter(
  random: () => number,
  pass: (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => THREE.ShaderMaterial,
  draw: (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => void,
  put: (mesh: THREE.Object3D, to: THREE.WebGLRenderTarget) => void,
): Spatter {
  const kind = {
    type: THREE.HalfFloatType,
    format: THREE.RedFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  } as const
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  none.needsUpdate = true
  let films: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null
  const drops: Drop[] = Array.from({ length: ROOM }, () => ({
    x: 0,
    y: 0,
    r: 0,
    run: 0,
    hold: 0,
    age: 0,
    long: 1,
    turn: 0,
    seed: 0,
  }))
  const uniforms = { film: u<THREE.Texture>(none), filmed: u(0) }
  let left = 0,
    wide = 16 / 9,
    next = 0,
    step = 0
  /** What was there, and what is drawn into next. */
  const sized = () => {
    films ??= [new THREE.WebGLRenderTarget(4, 4, kind), new THREE.WebGLRenderTarget(4, 4, kind)]
    const w = Math.round(TALL * wide)
    if (films[0].width !== w) for (const f of films) f.setSize(w, TALL)
    return films
  }
  // What was there runs together and dries: thick fast, thin slowly.
  const dry = pass(
    { was: u<THREE.Texture | null>(null), dt: u(0) },
    `
  uniform sampler2D was;uniform float dt;
  void main(){vec2 p=gl_FragCoord.xy;float h=texture2D(was,vUv).r,thin=.036+.03*sin(p.x*.41+2.*sin(p.y*.09))*sin(p.y*.05+p.x*.13);h=h>thin?thin+(h-thin)*exp(-dt*13.):h;gl_FragColor=vec4(max(0.,h-dt*.012),0.,0.,1.);}`,
  )
  const data = new Float32Array(ROOM * 8),
    buffer = new THREE.InstancedInterleavedBuffer(data, 8)
  buffer.setUsage(THREE.DynamicDrawUsage)
  const shape = new THREE.InstancedBufferGeometry()
  shape.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  )
  shape.setIndex([0, 1, 2, 0, 2, 3])
  shape.setAttribute('a', new THREE.InterleavedBufferAttribute(buffer, 4, 0))
  shape.setAttribute('b', new THREE.InterleavedBufferAttribute(buffer, 4, 4))
  const mesh = new THREE.Mesh(
    shape,
    new THREE.ShaderMaterial({
      uniforms: { wide: u(1) },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 a,b;uniform float wide;varying vec2 at;varying vec3 what;
    void main(){at=position.xy*1.25;what=vec3(a.z,b.y,b.x);vec2 o=at*a.z;o.y*=a.w;float s=sin(b.z),c=cos(b.z);o=vec2(o.x*c-o.y*s,o.x*s+o.y*c);gl_Position=vec4((a.xy+o)/vec2(wide*.5,.5),0.,1.);}`,
      // Round, a little uneven, no two alike. Large ones are thicker.
      fragmentShader: `varying vec2 at;varying vec3 what;
    void main(){float g=atan(at.y,at.x),l=length(at)*(1.+.13*sin(g*2.+what.y)+.09*sin(g*3.+what.y*2.3)+.06*sin(g*5.-what.y*3.1)+.035*sin(g*9.+what.y*5.)),h=1.-l*l;if(h<=0.)discard;
    // Flat in the middle and steep at the rim, as water on glass is.
    gl_FragColor=vec4(pow(h,.42)*what.z,0.,0.,1.);}`,
    }),
  )
  mesh.frustumCulled = false
  const add = (x: number, y: number, r: number, hold: number, long = 1, turn = 0) => {
    const d = drops[next]!
    next = (next + 1) % ROOM
    d.x = x
    d.y = y
    d.r = r
    d.run = 0
    d.hold = hold
    d.age = 0
    d.long = long
    d.turn = turn
    d.seed = random() * 6.283
    left = DRY
  }
  /** A place near the edge, in the direction (x, y). deep: how far in from it. */
  const edge = (x: number, y: number, deep: number) => {
    const k = (1 / Math.max(Math.abs(x) / (wide * 0.5), Math.abs(y) / 0.5, 1e-3)) * (1 - deep)
    return [x * k, y * k] as const
  }
  return {
    uniforms,
    drops,
    blow(x, y, much) {
      const from = Math.atan2(y, x)
      for (let i = Math.round(3 + 4 * much); i-- > 0;) {
        // A splash: a large drop or two that ran together, and fine ones that flew on, away from where the blow came from, the finest the furthest.
        const way = from + (random() - 0.5) * 1.9,
          [px, py] = edge(Math.cos(way), Math.sin(way), 0.02 + 0.26 * random() ** 1.6),
          r = 0.009 + (0.012 + 0.016 * much) * random(),
          hold = 0.15 + 1.3 * random()
        add(px, py, r, hold, 1 + 0.35 * random())
        if (random() < 0.6) {
          const a = random() * 6.283
          add(px + Math.cos(a) * r * 0.9, py + Math.sin(a) * r * 0.9, r * (0.5 + 0.35 * random()), hold + 0.2)
        }
        for (let k = 7 + Math.floor(random() * 7); k-- > 0;) {
          const fly = random(),
            a = way + Math.PI + (random() - 0.5) * 1.5,
            far = r * (1.3 + 8 * fly * fly),
            small = Math.max(0.0022, r * (0.3 - 0.22 * fly) * (0.5 + random()))
          const qx = px + Math.cos(a) * far,
            qy = py + Math.sin(a) * far
          if (Math.abs(qx) > CLEAR || Math.abs(qy) > CLEAR)
            add(qx, qy, small, 3 + 6 * random(), 1 + 1.4 * fly * random(), a - Math.PI / 2)
        }
      }
    },
    specks(n) {
      while (n-- > 0) {
        const way = random() * 6.283,
          [px, py] = edge(Math.cos(way), Math.sin(way), 0.5 * random())
        add(px, py, 0.003 + 0.008 * random() ** 2, 2 + 5 * random())
      }
    },
    frame(dt, aspect) {
      wide = aspect
      step = dt
      if (left <= 0) return
      left -= dt
      let n = 0
      for (const d of drops) {
        if (d.r <= 0) continue
        d.age += dt
        d.hold -= dt
        // Over the middle of the picture nothing lets go, or it would run through the place where one aims.
        // Only what is heavy enough lets go. It runs in jerks, not quite straight, and what it leaves behind it loses.
        if (d.hold < 0 && d.r > 0.0085 && (Math.abs(d.x) > CLEAR + 0.03 || d.y < 0)) {
          d.run = Math.min(d.run + dt * 0.55 * (d.r * 45), 0.1 + d.r * 7)
          d.y -= d.run * dt
          d.x += Math.sin(d.y * 38 + d.seed) * d.run * dt * 0.16
          d.r -= d.run * dt * 0.022
          if (d.hold < -0.35 - (d.seed % 1)) {
            d.hold = 0.08 + 0.7 * random() ** 2
            d.run *= 0.25
          }
        } else d.run *= Math.exp(-dt * 9)
        d.r -= dt * (0.0005 + d.r * 0.06)
        if (d.r < 0.0018 || d.y < -0.6) {
          d.r = 0
          continue
        }
        left = Math.max(left, DRY * 0.7)
        const o = n++ * 8,
          run = Math.min(1, d.run * 5)
        data[o] = d.x
        data[o + 1] = d.y
        data[o + 2] = d.r * (1 - 0.55 * run)
        data[o + 3] = 1 + (d.long - 1) * Math.exp(-d.age * 2) + run * 0.9
        data[o + 4] = Math.min(1, 0.22 + d.r * 30)
        data[o + 5] = d.seed
        data[o + 6] = run > 0.02 ? 0 : d.turn
        data[o + 7] = 0
      }
      shape.instanceCount = n
      buffer.needsUpdate = true
    },
    prepare() {
      const n = shape.instanceCount
      dry.uniforms.was!.value = none
      shape.instanceCount = 1
      try {
        for (const f of sized())
          if (f.texture !== uniforms.film.value) {
            draw(dry, f)
            put(mesh, f)
          } // all of it is drawn anew before anybody sees it
      } finally {
        shape.instanceCount = n
      }
    },
    lost() {
      uniforms.film.value = none
    },
    render() {
      uniforms.filmed.value = left > 0 ? Math.min(1, left) : 0
      if (left <= 0) {
        uniforms.film.value = none
        return
      }
      const films = sized(),
        [was, now] = films
      if (step > 0) {
        dry.uniforms.was!.value = uniforms.film.value === none ? none : was.texture
        dry.uniforms.dt!.value = step
        draw(dry, now)
        ;(mesh.material as THREE.ShaderMaterial).uniforms.wide!.value = wide
        put(mesh, now)
        films.reverse()
        uniforms.film.value = now.texture
        step = 0
      }
    },
    reset() {
      for (const d of drops) d.r = 0
      left = 0
      uniforms.film.value = none
      uniforms.filmed.value = 0
    },
    dispose() {
      if (films) {
        for (const f of films) f.dispose()
        films = null
      }
      none.dispose()
      dry.dispose()
      shape.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
  }
}
/** Goes into the last pass. vec2 through(vec2 q): where one looks through the film. vec3 stained(vec3 c, float room): the picture with the film before it; room: how bright it is around. */
export const SPATTER = `
  uniform sampler2D film;uniform float filmed;uniform vec3 stain,own;
  vec3 thick=vec3(0.);
  void thickness(vec2 at){
    if(filmed<=0.)return;
    vec2 e=1./vec2(textureSize(film,0));float h=texture2D(film,at).r;
    thick=vec3(texture2D(film,at+vec2(e.x,0.)).r-texture2D(film,at-vec2(e.x,0.)).r,texture2D(film,at+vec2(0.,e.y)).r-texture2D(film,at-vec2(0.,e.y)).r,h);
  }
  vec3 stained(vec3 c,float room){
    float h=thick.z,on=smoothstep(0.,.07,h)*min(1.,filmed);if(on<=0.)return c;
    // Light that goes through gets redder the thicker it is. A little comes back from the drop itself, and it shines on the side of the lamps.
    // What falls in from above comes out again at the lower rim, so that is where a drop glows.
    vec3 n=normalize(vec3(-thick.xy*4.5,1.)),gone=exp(-stain*h);
    float glow=.35+1.9*smoothstep(.15,.85,-n.y),shine=smoothstep(.93,.985,dot(n,normalize(vec3(-.32,.6,.73))))*smoothstep(.16,.4,h);
    return mix(c,c*gone+own*room*glow*(1.-gone.g)+vec3(.85,.93,1.)*room*shine*1.3,on);
  }`
