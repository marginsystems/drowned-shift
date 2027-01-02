import * as THREE from 'three'
import { TILES } from './atlas.ts'
import { createQuads } from './quads.ts'

const FLOATS = 16

export interface Marks {
  mesh: THREE.Mesh
  time: { value: number }
  add(
    at: THREE.Vector3,
    normal: THREE.Vector3,
    size: number,
    angle: number,
    tile: number,
    r: number,
    g: number,
    b: number,
    life: number,
    spread: number,
    wait?: number,
  ): void
  covered(at: THREE.Vector3, size: number, tile: number): boolean
  readonly next: number
  readonly room: number
  clear(): void
}

export function createMarks(sheet: THREE.Texture, room: number, now: () => number): Marks {
  const { data, geometry, changed } = createQuads(room, FLOATS)
  const time = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: sheet }, time },
    fog: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendEquation: THREE.AddEquation,
    vertexShader: `
    attribute vec4 i0,i1,i2,i3;
    uniform float time;varying vec2 vUv,vTile;varying vec4 vTint;varying float vFogDepth;
    void main(){
      float age=time-i2.y,life=i2.z;
      if(i0.w<=0.||age<0.||(life>0.&&age>life)){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 n=i1.xyz,t=abs(n.y)>.7?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)),b=normalize(cross(n,t));t=cross(b,n);
      float s=sin(i1.w),o=cos(i1.w),size=i0.w*(i2.w>0.?.25+.75*sqrt(clamp(age/i2.w,0.,1.)):1.);
      vec2 c=vec2(position.x*o-position.y*s,position.x*s+position.y*o)*size;
      vec4 at=viewMatrix*vec4(i0.xyz+n*.004+t*c.x+b*c.y,1.);
      gl_Position=projectionMatrix*at;vFogDepth=-at.z;vUv=position.xy*.5+.5;
      vTile=vec2(mod(i2.x,${TILES}.),floor(i2.x/${TILES}.));vTint=vec4(i3.rgb,life>0.?1.-smoothstep(.75,1.,age/life):1.);
    }`,
    fragmentShader: `
    uniform sampler2D map;varying vec2 vUv,vTile;varying vec4 vTint;varying float vFogDepth;uniform vec3 fogColor;
    #ifdef FOG_EXP2
    uniform float fogDensity;
    #else
    uniform float fogNear,fogFar;
    #endif
    void main(){
      vec4 s=texture2D(map,(vTile+clamp(vUv,.012,.988))/${TILES}.);float a=s.a*vTint.a;
      #ifdef USE_FOG
      #ifdef FOG_EXP2
      a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
      #else
      a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      #endif
      if(a<.004)discard;
      gl_FragColor=vec4(mix(vec3(1.),s.rgb*2.*vTint.rgb,a),1.);
    }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.name = 'fx:marks'
  mesh.matrixAutoUpdate = false
  mesh.visible = false
  let next = 0,
    used = 0
  return {
    mesh,
    time,
    room,
    get next() {
      return next
    },
    add(at, n, size, angle, tile, r, g, b, life, spread, wait = 0) {
      const slot = next,
        o = slot * FLOATS
      data[o] = at.x
      data[o + 1] = at.y
      data[o + 2] = at.z
      data[o + 3] = size
      data[o + 4] = n.x
      data[o + 5] = n.y
      data[o + 6] = n.z
      data[o + 7] = angle
      data[o + 8] = tile
      data[o + 9] = now() + wait
      data[o + 10] = life
      data[o + 11] = spread
      data[o + 12] = r
      data[o + 13] = g
      data[o + 14] = b
      data[o + 15] = 1
      next = (slot + 1) % room
      if (used < room) used++
      geometry.instanceCount = used
      mesh.visible = true
      changed(slot)
    },
    covered(at, size, tile) {
      for (let o = 0, end = used * FLOATS; o < end; o += FLOATS) {
        const s = data[o + 3]
        if (
          s > 0 &&
          data[o + 8] === tile &&
          !data[o + 10] &&
          s >= size * 0.7 &&
          Math.hypot(data[o] - at.x, data[o + 1] - at.y, data[o + 2] - at.z) < s
        )
          return true
      }
      return false
    },
    clear() {
      data.fill(0)
      next = 0
      used = 0
      geometry.instanceCount = 0
      mesh.visible = false
      changed()
    },
  }
}
