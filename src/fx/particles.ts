// Everything small that flies: sparks, dust, smoke, splinters, drops, flashes, tracers. A particle is written once, when it
// is born. After that the graphics card works out where it is from the time, so a thousand of them cost nothing here.
import * as THREE from 'three'
import type { Glows } from '../contract.ts'
import { TILE, TILES } from './atlas.ts'

const FLOATS = 24
export interface Grain {
  life: number
  /** Metres at the start and at the end, from the middle to the edge: what is drawn is twice as wide. */
  size: number
  grow: number
  r: number
  g: number
  b: number
  a: number
  /** 1 adds light, 0 covers what is behind it. */
  glow: number
  /** m/s², down. Smoke that rises has it below zero. */
  fall: number
  /** Per second: 0 flies on for ever, 10 stops at once. */
  drag: number
  tile: number
  /** rad/s. */
  spin: number
  /** Seconds of its way that the picture is pulled out over. 0 keeps it square. */
  stretch: number
  /** 1 lies flat, like a ring on water. */
  flat: number
  /** Part of its life in which it appears. */
  soft: number
}
/** How much of the light of a coloured lamp dust and smoke throw to the eye. They are lit from all round, so it does not matter where they face. */
const LAMP = 0.1
/** The `size` a streak of light has at most, as a part of its distance. `size` is half of what is drawn, so a spark of 0.006 is 12 mm wide, from 1.5 m on. */
const LINE = '.004'
/** Clouds that live shorter than this make way for a shot. The smoke of a fire and the fog of the place stay. */
const BRIEF = '2.'
export const GRAIN: Readonly<Grain> = {
  life: 1,
  size: 0.1,
  grow: 0.1,
  r: 1,
  g: 1,
  b: 1,
  a: 1,
  glow: 0,
  fall: 9.8,
  drag: 0.2,
  tile: 0,
  spin: 0,
  stretch: 0,
  flat: 0,
  soft: 0.02,
}

export interface Particles {
  mesh: THREE.Mesh
  /** It does not fall below floor. */
  add(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    g: Readonly<Grain>,
    angle: number,
    floor?: number,
  ): void
  /** For the shader: simulation time, and the light that falls on dust. */
  time: { value: number }
  light: { value: THREE.Color }
  /** What flares up, a muzzle and an explosion: where it is and, in w, the colour's strength. Dust and blood in front of it are lit as the wall is. */
  flares: { value: THREE.Vector4[] }
  flareColors: { value: THREE.Color[] }
  /** From here on the coloured lamps of the world light everything that does not glow itself, and what stands between counts. Once, before the first picture. */
  lamps(glows: Glows): void
  /** Dust and gun smoke that are in the way of a shot. x: how much of them is gone, y: only of those born up to this time, so what the body stirs up when it lands stays. */
  veil: { value: THREE.Vector2 }
  readonly next: number
  readonly room: number
  clear(): void
}

export function createParticles(atlas: THREE.Texture, room: number, now: () => number): Particles {
  const data = new Float32Array(room * FLOATS),
    buffer = new THREE.InstancedInterleavedBuffer(data, FLOATS)
  buffer.setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  for (let i = 0; i < FLOATS / 4; i++)
    geometry.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4))
  geometry.instanceCount = room
  const time = { value: 0 },
    light = { value: new THREE.Color(0.2, 0.24, 0.28) }
  const veil = { value: new THREE.Vector2(0, -1e3) }
  const flares = { value: [new THREE.Vector4(), new THREE.Vector4()] },
    flareColors = { value: [new THREE.Color(), new THREE.Color()] }
  const uniforms: Record<string, THREE.IUniform> = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    map: { value: atlas },
    time,
    light,
    veil,
    flares,
    flareColors,
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    // Colour comes in already multiplied by its cover. So light that adds and dust that covers fit in one draw.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
    vertexShader: `
    attribute vec4 i0,i1,i2,i3,i4,i5; // place+birth, speed+life, colour, size grow fall drag, tile spin stretch floor, glow flat soft angle
    uniform float time;uniform vec2 veil;uniform vec4 flares[2];uniform vec3 flareColors[2];varying vec2 vUv,vTile;varying vec4 vColor;varying float vGlow,vFogDepth,vOld;varying vec3 vLamp;varying vec2 vUp; // how high above its floor in half metres, and how much that counts
    void main(){
      float age=time-i0.w,life=i1.w;
      if(life<=0.||age<0.||age>life){gl_Position=vec4(2.,2.,2.,1.);return;}
      float t=age/life,k=max(i3.w,.02),e=exp(-k*age),fall=i3.z;vec3 drop=vec3(0.,-fall/k,0.);
      vec3 p=i0.xyz+(i1.xyz-drop)*(1.-e)/k+drop*age,v=(i1.xyz-drop)*e+drop;
      float floorY=i4.w;if(p.y<floorY){p.y=floorY;v*=.05;}
      // No two alike, or a cloud of them fills up to a disc.
      float size=mix(i3.x,i3.y,sqrt(t))*(i5.y>.5||i4.z>0.?1.:.62+.76*fract(sin(i5.w*91.7)*4375.5)),angle=i5.w+i4.y*age;vec2 c=position.xy;
      vec4 at;vUp=vec2(1.,0.);
      if(i5.y>.5){at=viewMatrix*vec4(p+vec3(c.x,.004,c.y)*size,1.);}
      else{
        at=viewMatrix*vec4(p,1.);
        // A streak lies in space, half before the point and half behind it, but never behind the place where it began. Seen from
        // the front it is a dot, so its length is measured the way the eye sees it.
        vec3 w=(viewMatrix*vec4(v,0.)).xyz,tail=at.xyz-w*min(i4.z*.5,age),head=at.xyz+w*i4.z*.5;
        if(tail.z>-.05)tail+=(head-tail)*clamp((-.05-tail.z)/min(head.z-tail.z,-1e-4),0.,1.);
        if(head.z>-.05)head+=(tail-head)*clamp((-.05-head.z)/min(tail.z-head.z,-1e-4),0.,1.);
        vec2 way=tail.xy/min(tail.z,-.05)-head.xy/min(head.z,-.05);
        if(i4.z>0.&&length(way)*-at.z>size*.25){vec2 d=normalize(way);at.xyz=mix(tail,head,c.y*.5+.5);
          // A spark that flies past the eye stays a line: close by it would be a bar of light across the view, and every shot at metal throws nine.
          float wide=i5.x>0.?min(size,-at.z*${LINE}):size;at.xy+=d*c.y*wide+vec2(-d.y,d.x)*c.x*wide;}
        else{
          float s=sin(angle),o=cos(angle);vec2 way=vec2(c.x*o-c.y*s,c.x*s+c.y*o)*size;at.xy+=way;
          // The floor would cut a big puff in a straight line, so it thins out in the last half metre. The size brings that in
          // little by little, or smoke that grows would jump.
          if(i5.x==0.)vUp=vec2((p.y+dot(viewMatrix[1].xy,way)-floorY)*2.,smoothstep(.3,.55,size));
        }
      }
      gl_Position=projectionMatrix*at;vFogDepth=-at.z;vLamp=vec3(0.);
      // A cloud is as thick as it is wide. A flat picture of it would stand half in the wall and end there in a straight line, so it counts as nearer by its size.
      if(i5.x==0.&&i5.y==0.&&i4.z==0.){vec4 near=projectionMatrix*vec4(at.xyz*(1.-min(size*1.1,-at.z*.4)/-at.z),1.);gl_Position.z=near.z/near.w*gl_Position.w;}
      #ifdef LAMPS
      if(i5.x==0.)for(int i=0;i<LAMPS;i++){vec3 to,l=gShine(i,p,to);if(max(l.r,max(l.g,l.b))>.01)vLamp+=l*gFree(i,p-gAt[i].xyz);}
      vLamp*=${LAMP};vLamp*=min(1.,.32/max(max(vLamp.r,max(vLamp.g,vLamp.b))*max(1.,i2.r*.6),1e-4)); // as a whole, or a strong lamp would turn dust white, and dust is paler than smoke
      #endif
      for(int i=0;i<2;i++){vec3 d=p-flares[i].xyz;vLamp+=flareColors[i]*min(flares[i].w*${LAMP}/(1.+dot(d,d)),1.2);}
      vUv=c*.5+.5;vTile=vec2(mod(i4.x,${TILES}.),floor(i4.x/${TILES}.));vGlow=i5.x;vColor=i2;
      vOld=smoothstep(.2,1.,t)*.7;
      // In fast, or at once: a flash belongs to the frame of the click, when its age is 0. Out slowly. Close to the eye big ones would fill the picture, so they go.
      vColor.a*=(i5.z>0.?smoothstep(0.,i5.z,t):1.)*(1.-smoothstep(.45,1.,t))*smoothstep(size*.35+.02,size*1.6+.09,-at.z);
      // What a wall gives back is as bright as it is because it is gone in a moment. In slow motion it would hang there white, in front of the one who falls.
      if(i5.x==0.&&life<${BRIEF}&&i0.w<=veil.y&&(i4.x==${TILE.puff}.||i4.x==${TILE.puffB}.))vColor.a*=1.-veil.x;
    }`,
    fragmentShader: `
    uniform sampler2D map;uniform vec3 light;varying vec3 vLamp;varying vec2 vUv,vTile;varying vec4 vColor;varying float vGlow,vOld;varying vec2 vUp;
    uniform vec3 fogColor;varying float vFogDepth;
    #ifdef FOG_EXP2
    uniform float fogDensity;
    #else
    uniform float fogNear,fogFar;
    #endif
    void main(){
      vec4 s=texture2D(map,(vTile+clamp(vUv,.012,.988))/${TILES}.);// The thin places go first, so a cloud tears open instead of only getting fainter.
      float a=max(0.,s.a-vOld)/(1.-vOld);a*=a*vColor.a*mix(1.,smoothstep(0.,1.,vUp.x),vUp.y);if(a<.0004)discard;
      // Where a picture has more green than red, it is wet: that much of the light comes back white, whatever colour is under it.
      vec3 c=(s.r*vColor.rgb+max(0.,s.g-s.r)*3.*(1.-vGlow))*mix(light+vLamp,mix(vec3(1.),vec3(1.,.4,.16),vOld*1.4*(1.-s.a*.5)),vGlow); // what glows cools down
      #ifdef USE_FOG
      #ifdef FOG_EXP2
      float f=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
      #else
      float f=smoothstep(fogNear,fogFar,vFogDepth);
      #endif
      c=mix(c,fogColor*(1.-vGlow),f);
      #endif
      gl_FragColor=vec4(c*a,a*(1.-vGlow));
    }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  mesh.name = 'fx:particles'
  mesh.matrixAutoUpdate = false
  let next = 0
  return {
    mesh,
    time,
    light,
    veil,
    flares,
    flareColors,
    room,
    lamps(glows) {
      Object.assign(uniforms, glows.uniforms)
      material.defines = { LAMPS: glows.count }
      material.vertexShader = glows.glsl + material.vertexShader
      material.needsUpdate = true
    },
    get next() {
      return next
    },
    add(x, y, z, vx, vy, vz, g, angle, floor = -1e3) {
      const o = next * FLOATS
      data[o] = x
      data[o + 1] = y
      data[o + 2] = z
      data[o + 3] = now()
      data[o + 4] = vx
      data[o + 5] = vy
      data[o + 6] = vz
      data[o + 7] = g.life
      data[o + 8] = g.r
      data[o + 9] = g.g
      data[o + 10] = g.b
      data[o + 11] = g.a
      data[o + 12] = g.size
      data[o + 13] = g.grow
      data[o + 14] = g.fall
      data[o + 15] = g.drag
      data[o + 16] = g.tile
      data[o + 17] = g.spin
      data[o + 18] = g.stretch
      data[o + 19] = floor
      data[o + 20] = g.glow
      data[o + 21] = g.flat
      data[o + 22] = g.soft
      data[o + 23] = angle
      next = (next + 1) % room // the oldest makes room
      buffer.needsUpdate = true
    },
    clear() {
      data.fill(0)
      next = 0
      veil.value.set(0, -1e3)
      buffer.needsUpdate = true
    },
  }
}
