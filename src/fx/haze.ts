// The haze around the coloured lamps of the world: the damp air takes their colour, and what stands in their light throws a dark way through it.
// For each second point of the picture it goes along the look, up to what stands there, and adds up what the air gets from each lamp. The steps
// lie close together near the lamp, where the light is (equi-angular sampling, Kulla and Fajardo 2012), so a few of them are enough.
import * as THREE from 'three'
import type { Glows } from '../contract.ts'
import { DEPTH, SIXTEEN } from './contact.ts'

/** How much of the light that gets to it a metre of air throws to the eye, for each part of the fog's density. */
const THROWN = 0.028
const STEPS = { high: 6, low: 3 } as const
const u = <T>(value: T) => ({ value })

export function createHaze(
  depth: Record<string, THREE.IUniform>,
  places: THREE.Texture,
  pass: (
    uniforms: Record<string, THREE.IUniform>,
    fragmentShader: string,
    defines?: Record<string, unknown>,
  ) => THREE.ShaderMaterial,
  draw: (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => void,
) {
  const small = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
  } as const
  const raw = new THREE.WebGLRenderTarget(4, 4, small),
    calm = new THREE.WebGLRenderTarget(4, 4, small)
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  none.needsUpdate = true
  const air = u<THREE.Texture>(none),
    eye = u(new THREE.Matrix4()),
    thick = u(0),
    last = u(new THREE.Vector2())
  let look: THREE.ShaderMaterial | null = null,
    steps: number = STEPS.high
  const make = (glows: Glows) =>
    pass(
      { ...depth, ...glows.uniforms, eye, thick },
      DEPTH +
        glows.glsl +
        `
  uniform mat4 eye;uniform float thick;
  void main(){
    ivec2 cell=ivec2(gl_FragCoord.xy),p=cell*2;vec2 me=sees(p),size=vec2(textureSize(depth,0));
    vec3 way=(eye*vec4(((vec2(p)+.5)/size*2.-1.)*glass.xy,-1.,0.)).xyz,from=eye[3].xyz,sum=vec3(0.);float k=length(way),end=me.x*k,${SIXTEEN};way/=k;
    for(int i=0;i<${glows.count};i++){
      vec3 v=gAt[i].xyz-from;float middle=dot(v,way),off=dot(v,v)-middle*middle,wide=gAt[i].w*gAt[i].w-off;
      if(wide<=0.||max(gLight[i].r,max(gLight[i].g,gLight[i].b))<.02)continue;
      wide=sqrt(wide);float a=max(middle-wide,0.),b=min(middle+wide,end);if(a>=b)continue;
      off=max(off,.03);float h=sqrt(off),low=atan((a-middle)/h),high=atan((b-middle)/h);vec3 got=vec3(0.);
      for(int s=0;s<STEPS;s++){
        float t=h*tan(mix(low,high,(float(s)+turn)/float(STEPS)));vec3 at=from+way*(middle+t),to,light=gShine(i,at,to);
        if(light.r+light.g+light.b>.001)got+=light*gFree(i,at-gAt[i].xyz)*(off+t*t);
      }
      sum+=got*(high-low)/(h*float(STEPS));
    }
    gl_FragColor=vec4(min(sum*thick,vec3(12.)),1.);
  }`,
      { STEPS: steps },
    )
  const blur = pass(
    { map: u(raw.texture), places: u(places), last },
    `
  uniform sampler2D map,places;uniform vec2 last;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy),end=ivec2(last);float me=abs(texelFetch(places,p,0).g),all=0.;vec3 sum=vec3(0.);
    for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),end);float w=1.-smoothstep(.1,.3,abs(abs(texelFetch(places,q,0).g)-me)/me)+1e-3;sum+=texelFetch(map,q,0).rgb*w;all+=w;}
    gl_FragColor=vec4(sum/all,1.);
  }`,
  )
  return {
    /** For the shader that takes it: the size of the contact shadows, and black as long as there is nothing to show. */
    air,
    resize(w: number, h: number) {
      const a = Math.max(1, w >> 1),
        b = Math.max(1, h >> 1)
      raw.setSize(a, b)
      calm.setSize(a, b)
      last.value.set(a - 1, b - 1)
    },
    quality(q: 'high' | 'low') {
      steps = STEPS[q]
      if (look && look.defines.STEPS !== steps) {
        look.defines.STEPS = steps
        look.needsUpdate = true
      }
    },
    /** After the contact shadows, which leave the distance of each point. density: of the fog. */
    render(camera: THREE.Camera, glows: Glows | undefined, density: number) {
      const some = !!glows?.list.some(g => g.power * Math.max(g.color.r, g.color.g, g.color.b) > 0.02)
      air.value = some ? calm.texture : none
      if (!some) return
      look ??= make(glows!)
      eye.value.copy(camera.matrixWorld)
      thick.value = density * THROWN
      draw(look, raw)
      draw(blur, calm)
    },
    dispose() {
      raw.dispose()
      calm.dispose()
      none.dispose()
      look?.dispose()
      blur.dispose()
    },
  }
}
