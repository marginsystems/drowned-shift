// The camera: a linear half-float picture with several samples a pixel, a little bloom, a filmic curve, grain, a vignette,
// and what happens to the eye behind it: hits, blood loss, water on the lens. Colour is converted once, at the very end.
import * as THREE from 'three'
import type { Glows } from '../contract.ts'
import { CONTACT, createContact } from './contact.ts'
import { FOCUS } from './focus.ts'
import { createHaze } from './haze.ts'
import { createSpatter, SPATTER } from './spatter.ts'
import { toneCube, TONED } from './tone.ts'

export const DROPS = 14,
  HITS = 3
/** What the drops on the eye do to light that goes through them, and what comes back from them: blood, or the water that is there instead when somebody wants no blood. */
const BLOOD = { stain: new THREE.Vector3(3.4, 17, 19), own: new THREE.Vector3(0.17, 0.004, 0.003) },
  MURK = { stain: new THREE.Vector3(1.5, 0.85, 0.8), own: new THREE.Vector3(0.09, 0.13, 0.12) }
const LEVELS = 5
/** How far the eye opens. at: stops at which it does nothing. share: how much of the difference it makes up for. most: stops. */
const EYE = { at: -4.1, share: 0.55, most: 2.6 }
const full = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const u = <T>(value: T) => ({ value })

export interface Look {
  exposure: number
  /** 0..1: colour drained, edges closed. */
  low: number
  /** Turned away from grey by this much more. The run is over, or the player lies down. */
  grey: number
  /** To black. */
  fade: number
  /** Colours pulled apart for a moment. */
  jolt: number
  /** The camera flies towards the middle of the picture: how far that smears it, as a part of the way from the middle to the edge. */
  rush: number
  /** 0..1: the sides go dark, and what is in the middle counts. */
  focus: number
  /** Focus distance in metres and visibility. Zero leaves the finishing lens off. */
  subject: THREE.Vector2
  /** 0..1: the middle opens up while they do. For a dark room: a bright sky would flicker with everything that passes in front of it. */
  lift: number
  /** What stays sharp in bullet time, see focus.ts. w is 0 at any other time. */
  spot: THREE.Vector4
  /** 0..1: colours go to grey, and what is clearly red hardly does. */
  pale: number
  /** A tint that washes over everything for a moment: rgb and strength. */
  wash: THREE.Vector4
  /** x, y: from which side of the picture. z: how strong. */
  hits: THREE.Vector3[]
  /** x, y in heights from the middle, z radius, w how long it is stretched. */
  drops: THREE.Vector4[]
  /** Whether the spatter on the eye is blood, and whether it is seen at all: not from outside. */
  gore: boolean
  eye: boolean
  dropCount: number
}
export function createLook(): Look {
  return {
    exposure: 1,
    low: 0,
    grey: 0,
    fade: 0,
    jolt: 0,
    rush: 0,
    focus: 0,
    subject: new THREE.Vector2(),
    lift: 0,
    spot: new THREE.Vector4(),
    pale: 0,
    wash: new THREE.Vector4(),
    hits: Array.from({ length: HITS }, () => new THREE.Vector3()),
    drops: Array.from({ length: DROPS }, () => new THREE.Vector4()),
    dropCount: 0,
    gore: true,
    eye: true,
  }
}

/** random: for the drops on the eye. */
export function createFrame(renderer: THREE.WebGLRenderer, random: () => number) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  /** What the card can do for this very format, which can be less than for the canvas. */
  const supported = (format: number) =>
    Array.from((gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array | null) ?? [])
  const depth = supported(gl.DEPTH_COMPONENT24)
  const most = Math.max(0, ...supported(gl.RGBA16F).filter(n => n <= 4 && depth.includes(n)))
  const flat = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  } as const
  const scene = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    samples: most,
    depthBuffer: true,
  })
  const downs = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, flat)),
    ups = Array.from({ length: LEVELS - 1 }, () => new THREE.WebGLRenderTarget(4, 4, flat))
  const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines = {}) =>
    new THREE.ShaderMaterial({
      uniforms,
      defines,
      vertexShader: full,
      fragmentShader: 'varying vec2 vUv;\n' + fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })

  // A pixel that is not a number must not get past the first look at the scene: the bloom would spread it over the whole picture, and the
  // eye would keep it for good. min and max give one or the other of two values for it, each renderer its own, so this looks at the bits.
  // A highlight that is too bright for the picture is infinite and no mistake: it is held to `top` like every other.
  const SANE = `
  bool odd(float x){return (floatBitsToUint(x)&0x7fffffffu)>0x7f800000u;}
  vec3 sane(vec3 c,float top){return odd(c.r)||odd(c.g)||odd(c.b)?vec3(0.):clamp(c,0.,top);}`

  // 13 taps, so that a small bright thing does not blink while it moves. The first step also weighs down single hot pixels
  // and lets only light through that is brighter than a lit wall.
  const down = pass(
    { map: u<THREE.Texture | null>(null), pixel: u(new THREE.Vector2()), first: u(0) },
    SANE +
      `
  uniform sampler2D map;uniform vec2 pixel;uniform float first;
  vec3 s(float x,float y){return sane(texture2D(map,vUv+vec2(x,y)*pixel).rgb,48.);}
  vec3 lit(vec3 c){float l=max(c.r,max(c.g,c.b));return first>.5?c*smoothstep(.55,2.6,l)/(1.+l*.12):c;}
  void main(){
    vec3 c=lit((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.25)*.5;
    c+=lit((s(-2.,-2.)+s(0.,-2.)+s(-2.,0.)+s(0.,0.))*.25)*.125+lit((s(2.,-2.)+s(0.,-2.)+s(2.,0.)+s(0.,0.))*.25)*.125;
    c+=lit((s(-2.,2.)+s(0.,2.)+s(-2.,0.)+s(0.,0.))*.25)*.125+lit((s(2.,2.)+s(0.,2.)+s(2.,0.)+s(0.,0.))*.25)*.125;
    gl_FragColor=vec4(c,1.);
  }`,
  )
  const up = pass(
    { map: u<THREE.Texture | null>(null), base: u<THREE.Texture | null>(null), pixel: u(new THREE.Vector2()) },
    `
  uniform sampler2D map,base;uniform vec2 pixel;
  vec3 s(float x,float y){return texture2D(map,vUv+vec2(x,y)*pixel).rgb;}
  void main(){gl_FragColor=vec4((s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))/16.*.9+texture2D(base,vUv).rgb,1.);}`,
  )

  // The eye gets used to the dark. A small picture of how bright things are, in stops, is averaged by its own mipmaps down to
  // one point, and `seen` follows that point. What the player looks at counts, the gun in the corner hardly does.
  const meter = new THREE.WebGLRenderTarget(64, 64, {
    ...flat,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const seen = [0, 1].map(
    () =>
      new THREE.WebGLRenderTarget(1, 1, { ...flat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
  )
  const measure = pass(
    { map: u(scene.texture) },
    SANE +
      `
  uniform sampler2D map;
  float stops(float x,float y){return log2(clamp(dot(sane(texture2D(map,vUv+vec2(x,y)/256.).rgb,999.),vec3(.27,.6,.13)),.0005,8.));}
  void main(){
    vec2 p=vUv-.5;float w=exp(-dot(p,p)*5.)*mix(1.,.15,smoothstep(.45,.6,vUv.x)*(1.-smoothstep(.3,.45,vUv.y)));
    gl_FragColor=vec4((stops(-1.,-1.)+stops(1.,-1.)+stops(-1.,1.)+stops(1.,1.))*.25*w,w,0.,1.);
  }`,
  )
  const adapt = pass(
    { map: u(meter.texture), last: u<THREE.Texture | null>(null), k: u(1) },
    SANE +
      `
  uniform sampler2D map,last;uniform float k;
  void main(){
    vec2 m=textureLod(map,vec2(.5),6.).rg;float l=m.r/max(m.g,1e-4),was=texture2D(last,vec2(.5)).r;
    if(odd(was))was=l;
    // Into the light it goes twice as fast as into the dark.
    gl_FragColor=vec4(mix(was,l,l>was?min(1.,k*2.):k),0.,0.,1.);
  }`,
  )
  let odd = 0,
    fresh = true
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    post = new THREE.Scene(),
    lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  post.add(quad)
  post.matrixWorldAutoUpdate = false
  const draw = (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    quad.material = material as THREE.MeshBasicMaterial
    renderer.setRenderTarget(to)
    renderer.render(post, lens)
  }
  const contact = createContact(scene, pass, draw, renderer.capabilities.reversedDepthBuffer),
    haze = createHaze(contact.uniforms, contact.places, pass, draw)
  const alone = new THREE.Scene(),
    spatter = createSpatter(random, pass, draw, (mesh, to) => {
      alone.children = [mesh]
      const auto = renderer.autoClear
      renderer.autoClear = false
      renderer.setRenderTarget(to)
      renderer.render(alone, lens)
      renderer.autoClear = auto
    })

  const tones = toneCube()
  const end = pass(
    {
      seen: u<THREE.Texture | null>(null),
      tones: u(tones),
      ...contact.uniforms,
      haze: haze.air,
      ...spatter.uniforms,
      stain: u(BLOOD.stain),
      own: u(BLOOD.own),
      map: u(scene.texture),
      bloom: u(ups[0]!.texture),
      pixel: u(new THREE.Vector2()),
      aspect: u(1),
      time: u(0),
      subject: u(new THREE.Vector2()),
      exposure: u(1),
      keen: u(0),
      low: u(0),
      grey: u(0),
      fade: u(0),
      jolt: u(0),
      rush: u(0),
      focus: u(0),
      lift: u(0),
      spot: u(new THREE.Vector4()),
      pale: u(0),
      wash: u(new THREE.Vector4()),
      hits: u<THREE.Vector3[]>([]),
      drops: u<THREE.Vector4[]>([]),
      dropCount: u(0),
    },
    SANE +
      TONED +
      CONTACT +
      SPATTER +
      `
  uniform sampler2D map,bloom,seen;uniform vec2 pixel;uniform float aspect,time,exposure,keen,low,grey,fade,jolt,rush,focus,lift,pale;uniform vec4 wash,spot;uniform vec3 hits[${HITS}];uniform vec4 drops[${DROPS}];uniform int dropCount;
  uniform vec2 subject;
  // Signed defocus. The sights have their own depth range and stay sharp.
  float defocus(vec2 at){
    vec2 z=sees(ivec2(clamp(at,vec2(0.),1.-pixel)*vec2(textureSize(depth,0))));
    return z.y>.5?0.:clamp(1.-subject.x/max(.01,z.x),-1.,1.);
  }
  float noise(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float soft(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(noise(i),noise(i+vec2(1.,0.)),f.x),mix(noise(i+vec2(0.,1.)),noise(i+1.),f.x),f.y);}
  void main(){
    vec2 q=vUv,p=(vUv-.5)*vec2(aspect,1.);float r=dot(p,p)/(aspect*aspect*.25+.25),dim=1.,blur=0.,sharp=1.;
    float side=spot.w>0.?spot.w*smoothstep(0.,${FOCUS.soft.toFixed(2)},min(length(p-spot.xy)-spot.z,length(p)-${FOCUS.centre.toFixed(2)})):0.;
    thickness(vUv);q+=thick.xy*vec2(1./aspect,1.)*.035;
    for(int i=0;i<${DROPS};i++){
      if(i>=dropCount)break;
      vec4 d=drops[i];vec2 o=(p-d.xy)/vec2(d.z,d.z*d.w);
      // Round and a little uneven while it holds, no two alike. One that runs draws a thin tail above it.
      o.x*=1.+max(o.y,0.)*(d.w-1.15)*.7;
      float l=dot(o,o);
      if(l<1.18){ // the widest that the uneven outline can be, so that nothing is worked out for the rest of the picture
        l*=.85+.4*soft(normalize(o+1e-4)*.8+d.xy*37.);
        // Water right in front of the eye has no outline: the room in it is blurred and a little larger. It must not bend so far
        // that the picture folds over, or the folds stand there as rings and the drop looks like a plate that floats in the room.
        float edge=1.-smoothstep(0.,1.,l);
        q-=o*vec2(1./aspect,1.)*d.z*.42*edge;blur=max(blur,edge*d.z*.55);
        // Light from above ends up at its lower side.
        dim*=1.-.3*edge*o.y;
      }
    }
    vec3 c;bool clearView=false;
    float finish=subject.x>0.?max(focus,spot.w*.7)*subject.y:0.;
    // A blow smears the picture outwards, a little more for red than for blue. Many small steps, because two or three would stand
    // beside each other as copies and turn windows and tiles into a rainbow.
    if(jolt>.002){
      vec2 off=(q-.5)*jolt*.014;vec3 all=vec3(0.);c=vec3(0.);
      for(int i=0;i<8;i++){float f=(float(i)+.5)/8.;vec3 w=vec3(f,1.-abs(f*2.-1.),1.-f)+.35;c+=sane(texture2D(map,q+off*(f*2.-1.)).rgb,999.)*w;all+=w;}
      c/=all;sharp=1.-clamp(jolt*1.2*r,0.,1.);
    }
    // An oval iris during the last fall. The sharp region follows the
    // subject in depth even as the camera goes round to the side.
    else if(finish>.002){
      float coc=defocus(q),iris=smoothstep(.14,.78,abs(coc))*finish;
      if(spot.w>0.)iris*=smoothstep(${FOCUS.centre.toFixed(2)},.24,length(p));
      float wide=max(blur,iris*.019*min(aspect,1.)+(1.-subject.y)*side*.007);
      float fly=rush*smoothstep(.005,.34,r);
      if(wide<pixel.y*.4 && fly<.001){
        c=sane(texture2D(map,q).rgb,999.);clearView=true;
      }else{
        float n=noise(gl_FragCoord.xy);
        c=sane(texture2D(map,q).rgb,24.);
        float all=1./(1.+1.4*max(c.r,max(c.g,c.b)));
        c*=all;
        sharp=1.-clamp(wide*160.+fly*12.,0.,1.);
        for(int i=0;i<20;i++){
          float f=(float(i)+n)/20.,a=float(i)*2.4+n*6.283;
          vec2 tap=q-(q-.5)*fly*f+vec2(.73*cos(a)/aspect,sin(a))*wide*sqrt(f);
          // Keep the silhouette out of the background blur. Allow more
          // of a highlight through at the rim of the iris.
          float same=smoothstep(.025,.16,sign(coc)*defocus(tap));
          vec3 s=sane(texture2D(map,tap).rgb,24.);
          float hot=max(s.r,max(s.g,s.b));
          float w=mix(1.,same,smoothstep(.02,.26,iris))*(1.+.55*f*iris)/(1.+1.4*hot);
          c+=s*w;all+=w;
        }
        c/=all;
      }
    }
    // What a shutter that stays open does to the picture of a camera in flight, and what a lens does to all that is not in the middle.
    // The glitter of the sea must run together there: a camera that moves would make each spark of it a flash.
    // Each point starts somewhere else, so that the few steps never show, and a bright one counts for less, or it would be left as grains.
    else if(rush+focus+spot.w>.002){
      float n=noise(gl_FragCoord.xy),wide=max(focus*.014*smoothstep(.09,.5,r)+side*.007,blur),all=0.;c=vec3(0.);sharp=1.-clamp(wide*150.+rush*10.*r,0.,1.);
      for(int i=0;i<16;i++){
        float f=(float(i)+n)/16.,a=float(i)*2.4+n*6.283;
        vec3 s=sane(texture2D(map,q-(q-.5)*rush*f+vec2(cos(a)/aspect,sin(a))*wide*sqrt(f)).rgb,24.);float w=1./(1.+4.*max(s.r,max(s.g,s.b)));
        c+=s*w;all+=w;
      }
      c/=all;
    }
    else if(blur>.0005){
      c=vec3(0.);for(int i=0;i<20;i++){float f=float(i)+.5,a=f*2.4;c+=sane(texture2D(map,q+vec2(cos(a)/aspect,sin(a))*blur*sqrt(f/20.)).rgb,6.);}
      c/=20.;sharp=1.-clamp(blur*150.,0.,1.);
    }
    else {c=sane(texture2D(map,q).rgb,999.);clearView=true;}
    // Four MSAA samples still leave visible steps along a backlit diagonal.
    // Average along its tangent, never across the full change in brightness.
    // The upscaler reuses these samples but must not sharpen that step again.
    if(clearView || keen*sharp>0.){
      vec3 m=sqrt(clearView?c:sane(texture2D(map,q).rgb,999.));
      vec3 n=sqrt(sane(texture2D(map,q+vec2(0.,pixel.y)).rgb,999.)),s=sqrt(sane(texture2D(map,q-vec2(0.,pixel.y)).rgb,999.));
      vec3 e=sqrt(sane(texture2D(map,q+vec2(pixel.x,0.)).rgb,999.)),w=sqrt(sane(texture2D(map,q-vec2(pixel.x,0.)).rgb,999.));
      vec3 weights=vec3(.27,.6,.13);
      vec2 change=abs(vec2(dot(e-w,weights),dot(n-s,weights)));
      float slope=max(change.x,change.y);
      float edge=smoothstep(.08,.22,slope);
      vec3 k=clamp(m+(m*4.-n-s-e-w)*(.25*keen*(1.-edge)),min(m,min(min(n,s),min(e,w))),max(m,max(max(n,s),max(e,w))));
      if(clearView && edge>0.){
        vec3 along=mix(n+s,e+w,smoothstep(-.12,.12,change.y-change.x));
        // Preserve fine lines and corners. A straight edge crosses the
        // perpendicular pair and changes much less along the other pair.
        float straight=1.-smoothstep(.36,1.,min(change.x,change.y)/slope);
        k+=clamp((along-2.*m)*.25,vec3(-.1),vec3(.1))*edge*straight;
      }
      c=max(vec3(0.),c+(k*k-m*m)*sharp);
    }
    vec3 air;float shut=1.-touch(q,air);
    c=c*dim+texture2D(bloom,q).rgb*.05;
    // Part of the way only: a dark room stays a dark room.
    float open=exp2(clamp((${EYE.at.toFixed(2)}-texture2D(seen,vec2(.5)).r)*${EYE.share.toFixed(2)},0.,${EYE.most.toFixed(2)}));
    float gain=exposure*open*(1.-.5*smoothstep(.22,1.05,r))*(1.+.36*lift)*(1.-focus*smoothstep(.02+.04*lift,.55+.25*lift,r))*(1.-${FOCUS.dark.toFixed(2)}*side);
    // Where things meet it is darker. Light that comes straight from a lamp or a flash minds that less, and the haze before it not at all.
    c*=gain;float lit=dot(c,vec3(.27,.6,.13));
    c=c*(1.-shut*sharp*mix(1.,.4,smoothstep(.05,.5,lit)))+air*gain;

    // Losing blood: colour goes first, then the sides.
    float drained=clamp(low*.75+grey,0.,1.),g=dot(c,vec3(.27,.6,.13));
    c=mix(c,vec3(g)*vec3(.94,1.,1.04),drained);
    // Bullet time takes colour too, but blood stays red.
    if(pale>0.)c=mix(c,vec3(g),pale*(1.-.82*finish)*(1.-.67*smoothstep(.35,.75,(c.r-max(c.g,c.b))/max(c.r,1e-4))));
    if(finish>.002){
      // Cold blacks under amber practicals. Bleed the brightest light
      // sideways through the glass, using the existing bloom pyramid.
      vec3 streak=vec3(0.);
      for(int i=1;i<=5;i++){
        float k=float(i)/5.;
        vec2 dx=vec2(k*k*.088/aspect,0.);
        streak+=(texture2D(bloom,q+dx).rgb+texture2D(bloom,q-dx).rgb)*(1.-k*.8);
      }
      vec3 split=mix(vec3(.78,1.04,1.18),vec3(1.18,1.02,.86),smoothstep(.035,.52,g));
      c=mix(c,c*split+min(vec3(.16),streak*.019*gain),finish);
    }
    float beat=.5+.5*sin(time*5.2);
    c*=1.-low*(.55+.2*beat)*smoothstep(.12,.95,r);
    c+=vec3(.05,.002,.001)*low*(.35+.65*beat)*smoothstep(.45,1.1,r);
    // Being hit: the side it came from goes dark. The blood itself is in the drops.
    vec2 way=normalize(p+1e-5);
    for(int i=0;i<${HITS};i++){
      float m=hits[i].z*smoothstep(.1,.85,dot(way,hits[i].xy))*smoothstep(.16,1.15,r+.3*soft(p*7.+hits[i].xy*9.)-.1*soft(p*23.));
      c*=1.-clamp(m*.75,0.,.7);
    }
    c=stained(c,exposure*open*exp2(texture2D(seen,vec2(.5)).r));
    c=mix(c,wash.rgb*(g+.25),wash.a);
    c=toned(c);
    float n=noise(gl_FragCoord.xy+fract(time)*vec2(917.,431.))-.5,light=dot(c,vec3(.3,.59,.11));
    c+=n*(.012+.03*(1.-light)*smoothstep(0.,.12,light))+n*.004;
    gl_FragColor=vec4(c*(1.-fade),1.);
  }`,
  )

  const size = new THREE.Vector2()
  let used = LEVELS

  return {
    spatter,
    target: scene,
    /** The next picture is a new place: the eye is used to it at once. */
    blink() {
      fresh = true
    },
    seen: () => seen[odd]!,
    get samples() {
      return scene.samples
    },
    /** How much is done against the softness of a picture that is stretched, 0 to 1. */
    set keen(k: number) {
      end.uniforms.keen!.value = k
    },
    /** Match the canvas and keep the same supported sample count across resizes and quality changes. */
    resize(quality: 'high' | 'low') {
      renderer.getDrawingBufferSize(size)
      const w = Math.max(2, size.x),
        h = Math.max(2, size.y)
      scene.setSize(w, h)
      used = quality === 'high' ? LEVELS : 4
      contact.resize(w, h)
      contact.quality(quality)
      haze.resize(w, h)
      haze.quality(quality)
      downs.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
      ups.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
      ;(end.uniforms.pixel!.value as THREE.Vector2).set(1 / w, 1 / h)
      end.uniforms.aspect!.value = w / h
    },
    /** watched: seconds the eye had to get used to what it sees. 0 in the pause, where the picture must not change. */
    render(world: THREE.Scene, camera: THREE.Camera, look: Look, time: number, watched: number, glows?: Glows) {
      renderer.setRenderTarget(scene)
      renderer.render(world, camera)
      const auto = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false // the passes below have no shadows of their own
      const density = world.fog instanceof THREE.FogExp2 ? world.fog.density : 0
      contact.render(camera as THREE.PerspectiveCamera, density)
      haze.render(camera, glows, density)
      let from = scene
      for (let i = 0; i < used; i++) {
        down.uniforms.map!.value = from.texture
        ;(down.uniforms.pixel!.value as THREE.Vector2).set(1 / from.width, 1 / from.height)
        down.uniforms.first!.value = i ? 0 : 1
        draw(down, downs[i]!)
        from = downs[i]!
      }
      for (let i = used - 2; i >= 0; i--) {
        up.uniforms.map!.value = from.texture
        up.uniforms.base!.value = downs[i]!.texture
        ;(up.uniforms.pixel!.value as THREE.Vector2).set(1 / from.width, 1 / from.height)
        draw(up, ups[i]!)
        from = ups[i]!
      }
      // A fresh eye looks once, in the pause too. After a graphics reset the pause is on, what it was used to is lost, and
      // without this look the picture would be a dark one until the game goes on.
      if (fresh || watched > 0) {
        draw(measure, meter)
        adapt.uniforms.last!.value = seen[odd]!.texture
        adapt.uniforms.k!.value = fresh ? 1 : 1 - Math.exp(-watched * 0.9)
        odd = 1 - odd
        fresh = false
        draw(adapt, seen[odd]!)
      }
      const e = end.uniforms
      e.subject!.value = look.subject
      e.seen!.value = seen[odd]!.texture
      e.time!.value = time
      e.exposure!.value = look.exposure
      e.low!.value = look.low
      e.grey!.value = look.grey
      e.fade!.value = look.fade
      e.jolt!.value = look.jolt
      e.rush!.value = look.rush
      e.focus!.value = look.focus
      e.spot!.value = look.spot
      e.pale!.value = look.pale
      e.lift!.value = look.lift
      e.wash!.value = look.wash
      e.hits!.value = look.hits
      e.drops!.value = look.drops
      e.dropCount!.value = look.dropCount
      spatter.render()
      if (!look.eye) spatter.uniforms.filmed.value = 0
      const kind = look.gore ? BLOOD : MURK
      e.stain!.value = kind.stain
      e.own!.value = kind.own
      draw(end, null)
      renderer.shadowMap.autoUpdate = auto
    },
    dispose() {
      scene.dispose()
      for (const t of downs) t.dispose()
      for (const t of ups) t.dispose()
      meter.dispose()
      for (const t of seen) t.dispose()
      contact.dispose()
      haze.dispose()
      spatter.dispose()
      tones.dispose()
      quad.geometry.dispose()
      down.dispose()
      up.dispose()
      measure.dispose()
      adapt.dispose()
      end.dispose()
    },
  }
}
