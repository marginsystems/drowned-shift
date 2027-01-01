import * as THREE from 'three'

interface SpeckUniforms extends Record<string, THREE.IUniform> {
  time: THREE.IUniform<number>
  eye: THREE.IUniform<THREE.Vector3>
  light: THREE.IUniform<THREE.Color>
  amount: THREE.IUniform<number>
  wind: THREE.IUniform<THREE.Vector3>
  tall: THREE.IUniform<number>
}

interface Specks {
  points: THREE.Points
  uniforms: SpeckUniforms
}

export function createAir(count: number): Specks {
  const seed = new Float32Array(count * 4),
    BOX = 9
  let s = 1234567
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < seed.length; i++) seed[i] = next()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
  const uniforms = {
    time: { value: 0 },
    eye: { value: new THREE.Vector3() },
    light: { value: new THREE.Color() },
    amount: { value: 1 },
    wind: { value: new THREE.Vector3() },
    tall: { value: 1080 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
    attribute vec4 seed;uniform float time,amount,tall;uniform vec3 eye,wind;varying float vA;
    void main(){
      vec3 sway=vec3(sin(time*.21+seed.w*40.),sin(time*.17+seed.x*50.)*.6,cos(time*.19+seed.y*60.))*.35;
      vec3 p=seed.xyz*${BOX.toFixed(1)}+sway+wind*time;
      p=mod(p-eye+${(BOX / 2).toFixed(2)},${BOX.toFixed(1)})-${(BOX / 2).toFixed(2)};
      float far=length(p);vec4 at=viewMatrix*vec4(p+eye,1.);
      gl_Position=projectionMatrix*at;
      float size=(.0016+.0034*seed.w*seed.w)*tall/max(-at.z,.05)*projectionMatrix[1][1]*.5;
      gl_PointSize=clamp(size,1.,14.);
      // Smaller than a pixel: less light instead of a dot that blinks.
      vA=amount*min(1.,size)*(1.-smoothstep(${(BOX / 2 - 1.6).toFixed(2)},${(BOX / 2).toFixed(2)},far))*smoothstep(.25,.9,far)*(.35+.65*sin(time*.6+seed.z*80.)*sin(time*.37+seed.x*30.));
    }`,
    fragmentShader: `uniform vec3 light;varying float vA;void main(){vec2 p=gl_PointCoord*2.-1.;float a=max(0.,1.-dot(p,p))*vA;if(a<.003)discard;gl_FragColor=vec4(light*a,1.);}`,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 21
  points.name = 'fx:air'
  points.matrixAutoUpdate = false
  return { points, uniforms }
}
