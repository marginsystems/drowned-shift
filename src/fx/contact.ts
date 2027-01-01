// Where things meet, less light gets in: feet on the floor, a crate against the wall, fingers round a grip. This looks at how far away
// everything in the picture is and works out for each point how much of the sky above it is covered by what stands close by (the horizon
// method of Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion", 2016). Half as many points as the
// picture along each side, then a blur that stops at edges. The picture takes it in frame.ts, where bright light keeps its strength.
import * as THREE from 'three'

/** How the gun on screen is drawn: src/weapons/rig.ts squeezes its depth into this first part, so that it never cuts into a wall. A test holds the two together. */
export const GUN_DEPTH = 0.06
/** Metres. The baked light knows the walls and the machines already, so this is for what is close, and shorter still for the gun in front of the eye. */
const REACH = 0.6,
  GUN_REACH = 0.045,
  FAR = 16
/** How many ways to look, and how many steps each way. */
const WAYS = { high: [2, 5], low: [1, 4] } as const
const u = <T>(value: T) => ({ value })

/** What a shader needs to read the depth of the picture. sees(p).x: metres from the eye, .y: 1 for the gun. turned: 1 when the renderer counts depth from far to near;
 *  counted back, the gun lies in the first part again. */
export const DEPTH = `
  uniform highp sampler2D depth;uniform float turned;uniform vec4 glass;
  vec2 sees(ivec2 p){float d=abs(turned-texelFetch(depth,p,0).r),gun=step(d,${GUN_DEPTH.toFixed(3)});return vec2(1./(glass.z+glass.w*(gun>.5?d/${GUN_DEPTH.toFixed(3)}:d)),gun);}`

/** GLSL: which of sixteen neighbours this is, the same in each picture, for `cell`. The blurs take exactly these sixteen together. */
export const SIXTEEN = 'turn=(float((((cell.x+cell.y)&3)<<2)+(cell.x&3))+.5)*.0625'

export function createContact(
  scene: THREE.WebGLRenderTarget,
  pass: (
    uniforms: Record<string, THREE.IUniform>,
    fragmentShader: string,
    defines?: Record<string, unknown>,
  ) => THREE.ShaderMaterial,
  draw: (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => void,
  reversed = false,
) {
  const small = {
    type: THREE.HalfFloatType,
    format: THREE.RGFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
  } as const
  const raw = new THREE.WebGLRenderTarget(4, 4, small),
    calm = new THREE.WebGLRenderTarget(4, 4, small)
  scene.depthTexture = new THREE.DepthTexture(4, 4)
  const shared = {
    depth: u(scene.depthTexture),
    turned: u(Number(reversed)),
    glass: u(new THREE.Vector4()),
    size: u(new THREE.Vector2()),
    tall: u(1),
    fog: u(0),
  }
  const look = pass(
    { ...shared },
    DEPTH +
      `
  uniform vec2 size;uniform float tall,fog;
  vec3 at(ivec2 p,float z){return vec3(((vec2(p)+.5)/size*2.-1.)*glass.xy*z,z);}
  void main(){
    ivec2 cell=ivec2(gl_FragCoord.xy),p=cell*2,end=ivec2(size)-1;vec2 me=sees(p);float z=me.x,sign_=me.y>.5?-1.:1.;
    float reach=me.y>.5?${GUN_REACH.toFixed(3)}:${REACH.toFixed(3)},wide=min(reach*tall/z,130.);
    if(z>${FAR.toFixed(1)}||wide<3.){gl_FragColor=vec4(1.,z*sign_,0.,1.);return;}
    vec3 P=at(p,z),V=-normalize(P);
    // Which way the surface looks: by the neighbour that is on it too, not by the one across an edge.
    float l=sees(max(p-ivec2(1,0),0)).x,r=sees(min(p+ivec2(1,0),end)).x,b=sees(max(p-ivec2(0,1),0)).x,t=sees(min(p+ivec2(0,1),end)).x;
    vec3 dx=abs(l-z)<abs(r-z)?P-at(p-ivec2(1,0),l):at(p+ivec2(1,0),r)-P,dy=abs(b-z)<abs(t-z)?P-at(p-ivec2(0,1),b):at(p+ivec2(0,1),t)-P;
    vec3 N=normalize(cross(dx,dy));if(dot(N,V)<0.)N=-N;
    // Each point looks along WAYS lines, STEPS steps to both sides. Which way the first of them goes differs for the sixteen points of a square of
    // four by four, always in the same order, and the blur below puts such sixteen points together: nothing crawls.
    float turn=float((((cell.x+cell.y)&3)<<2)+(cell.x&3))*.0625,shift=float((cell.y-cell.x)&3)*.25+.125,open=0.;
    for(int i=0;i<WAYS;i++){
      float a=(float(i)+turn)*3.14159265/float(WAYS);vec2 way=vec2(cos(a),sin(a));
      vec3 D=vec3(way,0.),O=D-dot(D,V)*V,A=normalize(cross(O,V)),Q=N-A*dot(N,A);
      float len=length(Q),c=clamp(dot(Q,V)/max(len,1e-4),0.,1.),n=(dot(O,Q)<0.?-1.:1.)*acos(c);
      vec2 floor_=vec2(cos(n+1.5707963),cos(n-1.5707963)),top=floor_;
      for(int s=0;s<STEPS;s++){
        float f=(float(s)+shift)/float(STEPS);vec2 o=way*max(f*f*wide,2.+float(s)*2.);
        for(int side=0;side<2;side++){
          ivec2 q=p+ivec2(round(side==0?o:-o));if(any(lessThan(q,ivec2(0)))||any(greaterThan(q,end)))continue;
          vec2 it=sees(q);if(it.y!=me.y)continue; // the gun is no part of the room
          vec3 d=at(q,it.x)-P;float dist=length(d),w=clamp((reach-dist)/(reach*.6),0.,1.),h=mix(floor_[side],dot(d,V)/max(dist,1e-5),w);
          top[side]=max(top[side],h);
        }
      }
      float h0=-acos(clamp(top.y,-1.,1.)),h1=acos(clamp(top.x,-1.,1.));
      open+=len*.25*((c+2.*h0*sin(n)-cos(2.*h0-n))+(c+2.*h1*sin(n)-cos(2.*h1-n)));
    }
    // One way alone can say more than all or less than all of a flat floor. Only the sixteen together are right, so nothing is cut off or bent before the blur.
    open/=float(WAYS);
    float haze=fog*z,near=exp(-haze*haze)*(1.-smoothstep(${(FAR * 0.3).toFixed(1)},${FAR.toFixed(1)},z))*smoothstep(3.,14.,wide);
    gl_FragColor=vec4(mix(1.,open,near),z*sign_,0.,1.);
  }`,
    { WAYS: 2, STEPS: 5 },
  )
  const blur = pass(
    { map: u(raw.texture), last: u(new THREE.Vector2()) },
    `
  uniform sampler2D map;uniform vec2 last;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy),end=ivec2(last);vec2 me=texelFetch(map,p,0).rg;float sum=0.,all=0.,k=1./(abs(me.g)*.04+.006);
    // A floor runs away from the eye: how much it does from one point to the next is no edge. Without this the sixteen would not count alike there, and their pattern would show.
    float l=me.g-texelFetch(map,max(p-ivec2(1,0),0),0).g,r=texelFetch(map,min(p+ivec2(1,0),end),0).g-me.g,b=me.g-texelFetch(map,max(p-ivec2(0,1),0),0).g,t_=texelFetch(map,min(p+ivec2(0,1),end),0).g-me.g;
    vec2 tilt=vec2(abs(l)<abs(r)?l:r,abs(b)<abs(t_)?b:t_);
    for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 t=texelFetch(map,clamp(p+ivec2(x,y),ivec2(0),end),0).rg;float w=1.-smoothstep(.5,1.,abs(t.g-me.g-dot(tilt,vec2(x,y)))*k)+1e-4;sum+=t.r*w;all+=w;}
    gl_FragColor=vec4(pow(clamp(sum/all,0.,1.),1.8),me.g,0.,1.);
  }`,
  )
  return {
    /** How open each point of the small picture is, and how far away: less than 0 for the gun. */
    places: raw.texture,
    /** For the shader that takes it. */
    uniforms: { depth: shared.depth, turned: shared.turned, glass: shared.glass, contact: u(calm.texture) },
    resize(w: number, h: number) {
      const a = Math.max(1, w >> 1),
        b = Math.max(1, h >> 1)
      raw.setSize(a, b)
      calm.setSize(a, b)
      shared.size.value.set(w, h)
      ;(blur.uniforms.last!.value as THREE.Vector2).set(a - 1, b - 1)
    },
    quality(q: 'high' | 'low') {
      const [ways, steps] = WAYS[q]
      if (look.defines.WAYS !== ways) {
        look.defines.WAYS = ways
        look.defines.STEPS = steps
        look.needsUpdate = true
      }
    },
    /** After the scene is drawn, before the picture is put together. */
    render(camera: THREE.PerspectiveCamera, fog: number) {
      const p = camera.projectionMatrix.elements,
        { near, far } = camera
      shared.glass.value.set(1 / p[0]!, 1 / p[5]!, 1 / near, 1 / far - 1 / near)
      shared.tall.value = shared.size.value.y * 0.5 * p[5]!
      shared.fog.value = fog
      draw(look, raw)
      draw(blur, calm)
    },
    dispose() {
      raw.dispose()
      calm.dispose()
      scene.depthTexture?.dispose()
      look.dispose()
      blur.dispose()
    },
  }
}
/** float touch(vec2 uv, out vec3 air): how open the place is, 0..1, and the haze before it. Takes the four nearest points of the small picture, those on the same surface first. */
export const CONTACT =
  DEPTH +
  `
  uniform sampler2D contact,haze; // haze: as large as contact, or one black point while no lamp is near
  // The small point c was taken at pixel 2c, and the blur takes the points c-2 to c+1 together, so what it leaves in c belongs to pixel 2c-1.
  // Pixel p is therefore at (p+1)/2 in the small picture, and not at p/2.
  float touch(vec2 at,out vec3 air){
    ivec2 p=ivec2(clamp(at,0.,.99999)*vec2(textureSize(depth,0))),end=textureSize(contact,0)-1;vec2 me=sees(p),h=vec2(p)*.5+.5,b=floor(h),f=h-b;float z=me.x*(me.y>.5?-1.:1.),sum=0.,all=0.;vec3 any=vec3(0.);air=vec3(0.);
    for(int i=0;i<4;i++){
      ivec2 o=ivec2(i&1,i>>1),n=clamp(ivec2(b)+o,ivec2(0),end);vec3 damp=texelFetch(haze,min(n,textureSize(haze,0)-1),0).rgb;vec2 t=texelFetch(contact,n,0).rg,s=mix(1.-f,f,vec2(o));
      float w=(s.x*s.y+.01)*(1.-smoothstep(.03,.08,abs(t.g-z)/abs(z)));sum+=t.r*w;all+=w;air+=damp*w;any+=damp;
    }
    air=(air+any*.001)/(all+.004);
    return (sum+.004)/(all+.004); // a thin thing of which the small picture has no point stays as it is
  }`
