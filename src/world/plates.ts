// The two outside pictures of the opening: the cannery from the sea, and the walk along its windows. tools/world/opening.py paints them, with stones,
// lamps and wet walls that no game could draw. Each is two pictures with holes, what is close by and all the rest, and a net that knows how far away
// their points are: so the camera can move a little in front of them. The sky, the sea and what the sea gives back are live.
// They are on the graphics card only while the opening can come: their room there is as much as that of a third of the building.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { isPhone } from '../core/phone.ts'
import { line, picture, type Sent } from './card.ts'
import { coast, SWELL } from './coast.ts'
import { SHOTS, WATER } from './layout.ts'
import INFO from './plates.json'
import type { Shared } from './shade.ts'

export interface Plate {
  file: string
  across: number[]
  up: number[]
  cells: number[]
  far: number[]
  width: number
  row: number
  stroke: number[]
}
export interface PlateShot {
  id: string
  eye: number[]
  ahead: number[]
  right: number[]
  up: number[]
  moon: number[]
  layers: Plate[]
}
export interface Plates {
  readonly group: THREE.Group
  /** Before a picture is drawn. True when it is one of these, and nothing else of the world but smoke and rain belongs into it. all: this is the picture that builds every shader. */
  show(all: boolean): boolean
  /** Once more to the graphics card, after it was lost. */
  fill(): Promise<void>
}

/** Metres. The camera has to be on the way of a shot, or the picture would not fit what it sees. */
const NEAR = 0.05
/** The picture in the water goes further than the eye sees: a wave that leans to the eye shows the sky high above. Where it begins and ends, as three.js counts a picture, from -1 to 1. */
const WIDE = 1.15,
  DEEP = -2.3,
  HIGH = 0.5
/** How bright each is shown. The eye of fx gets used to the dark and would make a bright night of it. */
const GAIN: Record<string, number> = { sea: 0.75, windows: 0.6 }
/** On a small device the pictures have so much less of a side. */
const SMALL = 0.5

const at = new THREE.Vector3(),
  seat = new THREE.Vector3(),
  WAYS = SHOTS.map(s => ({ id: s.id, way: new THREE.Line3(new THREE.Vector3(...s.from), new THREE.Vector3(...s.to)) }))
/** Which shot of the layout the eye is in, or an empty name. */
export function shotAt(eye: THREE.Vector3): string {
  for (const w of WAYS) if (w.way.closestPointToPoint(eye, true, at).distanceTo(eye) < NEAR) return w.id
  return ''
}

/** Puts `out` where the eye is seen from in water at this height. What it takes stands on its head, as it does in the water. */
export function below(eye: THREE.PerspectiveCamera, out: THREE.PerspectiveCamera, level: number): void {
  out.matrixWorld
    .makeScale(1, -1, 1)
    .setPosition(0, 2 * level, 0)
    .multiply(eye.matrixWorld)
  out.matrixWorldInverse.copy(out.matrixWorld).invert()
  const tall = 2 / (HIGH - DEEP)
  out.projectionMatrix
    .set(1 / WIDE, 0, 0, 0, 0, tall, 0, (-tall * (HIGH + DEEP)) / 2, 0, 0, 1, 0, 0, 0, 0, 1)
    .multiply(eye.projectionMatrix)
  out.projectionMatrixInverse.copy(out.projectionMatrix).invert()
}

const LIGHT = /* glsl */ `
uniform float wFlash, pGain;
/** The files hold light as film does, in stops. */
vec3 light(vec3 c) { return (exp2(c * ${Math.log2(1 + INFO.fine * INFO.most).toFixed(5)}) - 1.0) / ${INFO.fine.toFixed(1)}; }
`
const SKY =
  LIGHT +
  /* glsl */ `
uniform sampler2D pSky; uniform vec3 pMoon; uniform float pDisc;
vec3 skyAt(vec3 d) {
	vec2 m = normalize(pMoon.xz); vec2 on = degrees(vec2(atan(m.x * d.z - m.y * d.x, dot(d.xz, m)), asin(clamp(d.y, -1.0, 1.0))));
	vec3 c = light(texture2D(pSky, on / vec2(360.0, 180.0) + 0.5).rgb);
	float off = degrees(acos(clamp(dot(d, pMoon), -1.0, 1.0))), thin = 0.3 + 0.7 * smoothstep(0.015, 0.3, c.b);
	c += vec3(0.8, 0.92, 1.0) * (0.24 * exp(-off / 1.5) + 0.05 * exp(-off / 6.0)) * thin;
	// The moon with its seas, as much of it as the cloud lets through.
	vec3 side = normalize(cross(pMoon, vec3(0.0, 1.0, 0.0))); vec2 q = vec2(dot(d, side), dot(d, cross(side, pMoon))) / ${Math.sin((0.46 * Math.PI) / 180).toFixed(6)}; float r = length(q);
	float seas = 1.0 - 0.42 * smoothstep(0.62, 0.2, length(q - vec2(-0.28, 0.3))) - 0.3 * smoothstep(0.5, 0.15, length(q - vec2(0.26, 0.38))) - 0.26 * smoothstep(0.55, 0.2, length(q - vec2(-0.42, -0.2)));
	c += vec3(0.9, 0.95, 1.0) * pDisc * (1.0 - smoothstep(0.95, 1.05, r)) * seas * (1.0 - 0.25 * r * r) * 1.7 * thin;
	return max(vec3(0.0), c + vec3(0.75, 0.85, 1.0) * wFlash * (0.03 + 1.5 * c) * smoothstep(-0.05, 0.25, d.y));
}
`
/** As far away as anything can be. */
const NOWHERE = '\n#ifdef USE_REVERSED_DEPTH_BUFFER\n0.0\n#else\n1.0\n#endif\n'
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'

export async function createPlates(ctx: Ctx, shared: Shared): Promise<Plates> {
  const { assets, renderer } = ctx,
    group = new THREE.Group()
  group.name = 'opening'
  group.visible = false
  if (isPhone()) return { group, show: () => false, fill: async () => {} }
  const next = line(),
    high = () => ctx.quality === 'high'
  const plain = (t: THREE.Texture) => {
      t.generateMipmaps = false
      t.minFilter = t.magFilter = THREE.LinearFilter
    },
    exact = (t: THREE.Texture) => {
      t.generateMipmaps = false
      t.minFilter = t.magFilter = THREE.NearestFilter
    }
  const shots = INFO.shots as PlateShot[],
    sent: Sent<THREE.Texture>[] = []
  const get = (file: string, like: (t: THREE.Texture) => void, width = 0) => {
    const path = `world/${file}`
    return assets
      .binary(path)
      .then(() =>
        next(() => picture(assets, renderer, path, like, () => (width && !high() ? Math.round(width * SMALL) : 0))),
      )
      .then(s => {
        sent.push(s)
        return s.texture
      })
  }
  const [sky, ...all] = await Promise.all([
    get('open-sky.webp', t => {
      plain(t)
      t.wrapS = THREE.RepeatWrapping
    }),
    ...shots.map(async s => {
      const [net, stroke, ...pictures] = await Promise.all([
        get(`open-${s.id}-net.webp`, exact),
        get(`open-${s.id}-stroke.webp`, plain),
        ...s.layers.map(l => get(l.file, plain, l.width)),
      ])
      return { net: net!, stroke: stroke!, pictures }
    }),
  ])

  // ---- the sky and the sea, for whichever shot it is
  const u: Shared = {
    wFlash: shared.wFlash!,
    wTime: shared.wTime!,
    wGrain: shared.wGrain!,
    pSky: { value: sky },
    pMoon: { value: new THREE.Vector3(0, 1, 0) },
    pDisc: { value: 1 },
    pLevel: { value: WATER.calm },
    pUpside: { value: 0 },
    pGain: { value: 1 },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.DoubleSide,
      transparent: true,
      depthFunc: THREE.AlwaysDepth,
      fog: false, // whatever of the world was drawn before is gone, and how far away it was as well
      vertexShader:
        'varying vec3 vWay; void main() { vWay = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }',
      fragmentShader:
        SKY +
        'varying vec3 vWay;\nvoid main() { gl_FragColor = vec4(skyAt(normalize(vWay)) * pGain, 1.0); gl_FragDepth = ' +
        NOWHERE +
        ';' +
        END,
    }),
  )
  dome.renderOrder = 0.1
  const mirror = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  const size = new THREE.Vector2(),
    under = new THREE.PerspectiveCamera()
  under.matrixAutoUpdate = under.matrixWorldAutoUpdate = false
  const sea = new THREE.Mesh(
    coast(),
    new THREE.ShaderMaterial({
      uniforms: { ...u, pMirror: { value: mirror.texture }, pSee: { value: new THREE.Vector4() } },
      transparent: true,
      fog: false,
      vertexShader:
        SWELL +
        /* glsl */ `
varying vec3 vAt; varying vec4 vOn, vSea; uniform float pLevel;
void main() {
	vec2 p = position.xz;
	float edge = max(abs(p.x - 12.0) / 47.5, abs(p.y + 38.0) / 31.5);
	vSea = vec4(swell(p) * (1.0 - smoothstep(0.75, 1.0, edge)), position.y);
	vAt = vec3(p.x, pLevel, p.y);
	vOn = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
	vAt.y += vSea.x;
	gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`,
      fragmentShader:
        SKY +
        SWELL +
        /* glsl */ `
varying vec3 vAt; varying vec4 vOn, vSea; uniform sampler2D wGrain, pMirror; uniform vec4 pSee;
float n(vec2 p) { return texture2D(wGrain, p / 64.0).a; }
float wave(vec2 p) { float t = wTime; return n(p * 0.21 + vec2(t * 0.11, t * 0.17)) * 0.9 + n(p * 0.55 + vec2(t * 0.28, t * 0.4)) * 0.55 + n(p * 1.4 + vec2(-t * 0.5, t * 0.6)) * 0.27 + n(p * 3.7 + vec2(t * 0.8, t * 0.9)) * 0.1; }
void main() {
	vec3 toEye = cameraPosition - vAt; float d = length(toEye); toEye /= d; vec2 on = (vOn.xy / vOn.w - vec2(0.0, ${((HIGH + DEEP) / 2).toFixed(4)})) * vec2(${(0.5 / WIDE).toFixed(5)}, ${(1 / (HIGH - DEEP)).toFixed(5)}) + 0.5;
	// How steep the water is here. What is too far away to be seen as a wave only makes the picture longer.
	float e = 0.05 + d * 0.006, w = wave(vAt.xz); vec2 slope = vec2(w - wave(vAt.xz + vec2(e, 0.0)), w - wave(vAt.xz + vec2(0.0, e))) / (e * 5.5), ahead = -normalize(toEye.xz);
	vec2 p = vAt.xz * 3.1, by = vec2(wTime * 0.7, -wTime * 0.5); float s = n(p + by) + 0.6 * n(p * 2.7 - by * 1.6), a = 0.12 + d * 0.012; vec2 fine = vec2(s - n(p + by + vec2(a, 0.0)) - 0.6 * n((p + vec2(a, 0.0)) * 2.7 - by * 1.6), s - n(p + by + vec2(0.0, a)) - 0.6 * n((p + vec2(0.0, a)) * 2.7 - by * 1.6)) / a;
	// A moored buoy sheds rings. Its red lamp breaks up in them, just like the moon.
	vec2 away = vAt.xz - buoy;
	float r = length(away), ring = cos(r * 6.2 - wTime * 7.8 + w * 2.5), wake = exp(-r * 0.55);
	slope += vSea.yz + away / max(r, 0.1) * (0.16 * ring * wake);
	float calm = 1.0 / (1.0 + d * 0.018); vec2 both = slope + fine * 0.1; float lean = dot(both, ahead) * calm, turn = dot(both, vec2(-ahead.y, ahead.x)) * calm, rough = 0.045 + 0.04 * (1.0 - calm);
	float cosine = clamp(toEye.y + 0.1 - lean * 0.8, 0.0, 1.0), f = 0.02 + 0.98 * pow(1.0 - cosine, 5.0);
	// The picture does not know that a lamp stands before this water and cannot be seen in it. All of them are nearer than forty metres.
	vec3 c = vec3(0.0), most = vec3(mix(60.0, 0.5, smoothstep(26.0, 38.0, d))); float sum = 0.0;
	for (int i = 0; i < 9; i++) {
		float k = (float(i) - 4.0) / 4.0, much = exp(-1.6 * k * k); vec2 q = on + vec2(turn * (toEye.y * 2.0 + 0.1) + sin(float(i) * 2.4) * rough * min(0.22, toEye.y * 2.0), -abs(lean * 2.0 + k * rough * 2.4)) * pSee.xy; // a wave shows what stands higher, and never what is under the water
		c += min(textureLod(pMirror, clamp(q, 0.002, 0.998), pSee.z).rgb, most) * much; sum += much;
	}
	c = c / sum * f * 1.05 + vec3(0.0035, 0.0075, 0.009) * (0.7 + 0.6 * w);
	// The moon on the crests.
	vec3 nor = normalize(vec3(slope + fine * 0.22, 1.0).xzy); float g = dot(normalize(toEye + pMoon), nor);
	c += vec3(0.62, 0.82, 1.0) * pow(max(0.0, g), 420.0) * 1.1 * (1.0 - smoothstep(60.0, 400.0, d));
	// The small red lens is narrower than one footprint of the rough mirror.
	vec3 lamp = vec3(-away.x, 2.2 - vSea.x, -away.y);
	float beacon = max(0.0, dot(normalize(toEye + normalize(lamp)), nor));
	c += vec3(1.0, 0.05, 0.02) * pow(beacon, 160.0) * 9.0 / dot(lamp, lamp);
	// Wind tears the foam off breaking crests. On the rocks the last wash recedes as the next one rolls in.
	vec2 drift = vAt.xz - vec2(0.27, 0.44) * wTime;
	// At grazing angles a single pixel can span a metre along the line of sight. Keep smaller eddies visible across it.
	float froth = texture2D(wGrain, drift * (1.45 / 64.0), -1.6).r * 0.45
		+ texture2D(wGrain, (drift * 5.0 + vec2(0.0, wTime)) / 64.0, -1.6).g * 0.35
		+ texture2D(wGrain, drift * (14.0 / 64.0), -1.6).b * 0.2;
	float crest = smoothstep(0.08, 0.25, vSea.x + (w - 0.9) * 0.13);
	float bank = 1.0 - smoothstep(0.1, 1.65, vSea.w + (w - 0.9) * 1.15 - crest * 0.85);
	float surf = max(bank * (0.75 + 0.25 * crest), max(0.42 * crest, wake * (0.87 + ring * 0.42)));
	float foam = smoothstep(0.71, 1.06, froth + surf * 0.44) * surf;
	vec3 scatter = vec3(0.10, 0.124, 0.139) * (1.0 + 0.8 * wFlash) + max(c.r - c.b, 0.0) * vec3(0.5, 0.31, 0.12);
	c = mix(c, scatter, foam) + vec3(0.001, 0.006, 0.007) * crest;
	c = mix(skyAt(normalize(vec3(-toEye.x, 0.012, -toEye.z))), c, exp(-d * 0.0035)); // the wet air over it
	// Nearby waves cover each other and the feet of the rocks. Leave the horizon to the mist in the far plate.
	gl_FragDepth = mix(gl_FragCoord.z, ${NOWHERE}, smoothstep(42.0, 62.0, d));
	gl_FragColor = vec4(c * pGain, 1.0);` +
        END,
    }),
  )
  sea.renderOrder = 0.5
  sea.frustumCulled = dome.frustumCulled = false
  group.add(dome, sea)
  const see = sea.material.uniforms.pSee!.value as THREE.Vector4

  // ---- the pictures, each on its net
  const nets = new Map<string, THREE.BufferGeometry>()
  const net = (w: number, h: number) => {
    const key = `${w} ${h}`
    let g = nets.get(key)
    if (!g) {
      g = new THREE.PlaneGeometry(1, 1, w, h).translate(0.5, 0.5, 0)
      g.deleteAttribute('normal')
      g.deleteAttribute('uv')
      nets.set(key, g)
    }
    return g
  }
  const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]),
    v2 = (a: readonly number[]) => new THREE.Vector2(a[0], a[1])
  const sets = shots.map((s, i) => {
    const set = new THREE.Group()
    set.name = s.id
    group.add(set)
    s.layers.forEach((l, k) => {
      const m = new THREE.Mesh(
        net(l.cells[0]!, l.cells[1]!),
        new THREE.ShaderMaterial({
          uniforms: {
            ...u,
            pPicture: { value: all[i]!.pictures[k] },
            pNet: { value: all[i]!.net },
            pStroke: { value: all[i]!.stroke },
            pPart: { value: new THREE.Vector4().fromArray(l.stroke) },
            pCells: { value: v2(l.cells) },
            pRow: { value: l.row },
            pFar: { value: v2(l.far) },
            pAcross: { value: v2(l.across) },
            pUp: { value: v2(l.up) },
            pBack: { value: k ? 0.7 : 1 },
            pEye: { value: v3(s.eye) },
            pX: { value: v3(s.right) },
            pY: { value: v3(s.up) },
            pZ: { value: v3(s.ahead) },
            pBuoy: { value: l.file === 'open-sea-near.webp' },
          },
          transparent: true,
          premultipliedAlpha: true,
          side: THREE.DoubleSide,
          fog: false,
          vertexShader:
            SWELL +
            /* glsl */ `
uniform bool pBuoy; uniform float pLevel;
uniform highp sampler2D pNet; uniform vec2 pCells, pFar, pAcross, pUp; uniform float pRow; uniform vec3 pEye, pX, pY, pZ; varying vec2 vOn; varying float vHigh;
void main() {
	vOn = position.xy; vec4 t = texelFetch(pNet, ivec2(floor(position.xy * pCells + 0.5)) + ivec2(0, int(pRow + 0.5)), 0);
	vec3 p = pEye + (pZ + pX * mix(pAcross.x, pAcross.y, vOn.x) + pY * mix(pUp.x, pUp.y, vOn.y)) / mix(pFar.x, pFar.y, (t.r * 256.0 + t.g) * 255.0 / 65535.0);
	// In the sea's near net there is clear water between the jetty and buoy. Move the entire buoy as one rigid body.
	if (pBuoy && vOn.x > 0.8) {
		vec3 w = swell(buoy), pivot = vec3(buoy.x, pLevel, buoy.y);
		float angle = dot(w.yz, pX.xz) * 0.75;
		vec2 q = vec2(dot(p - pivot, pX), p.y - pLevel);
		vec2 delta = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q - q;
		p += pX * delta.x; p.y += w.x + delta.y;
	}
	vHigh = p.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
          fragmentShader:
            LIGHT +
            /* glsl */ `
uniform sampler2D pPicture, pStroke, wGrain; uniform vec4 pPart; uniform float wTime, pLevel, pUpside, pBack; varying vec2 vOn; varying float vHigh;
void main() {
	if (pUpside > 0.5 && vHigh < pLevel - 0.05) discard;
	vec4 t = texture2D(pPicture, vOn); vec3 c = light(t.rgb);
	// The lamps hang in the wind and burn oil: what is warm breathes a little, never faster than somebody asleep.
	float warm = smoothstep(0.1, 0.6, (c.r - c.b) / (c.r + 0.02)); c *= 1.0 + warm * 0.07 * sin(wTime * 1.7 + vOn.x * 9.0) * sin(wTime * 0.9 + vOn.x * 23.0);
	c += vec3(0.75, 0.85, 1.0) * light(texture2D(pStroke, pPart.xy + vOn * pPart.zw).rrr) * max(0.0, wFlash) * 0.9;
	if (pUpside > 0.5) c *= 1.0 + 5.0 * smoothstep(1.5, 3.8, max(c.r, c.b)); // a file ends at 4, a lamp does not, and that shows in the water
	gl_FragColor = vec4(c * pGain, t.a);
	// Mist hides nothing that is drawn behind it later on, so it is as far away as the sky. What is close by stands closer still, or the two nets would cut into each other.
	#ifdef USE_REVERSED_DEPTH_BUFFER
	gl_FragDepth = t.a > 0.6 ? gl_FragCoord.z / pBack : 0.0;
	#else
	gl_FragDepth = t.a > 0.6 ? 1.0 - (1.0 - gl_FragCoord.z) / pBack : 1.0;
	#endif` +
            END,
        }),
      )
      m.name = l.file
      m.renderOrder = 1 + 0.4 * k
      m.frustumCulled = false
      m.matrixAutoUpdate = false
      set.add(m)
    })
    return set
  })

  let there = true,
    turn = 0
  function drop() {
    turn++
    there = false
    for (const s of sent) s.texture.dispose()
    mirror.dispose()
    sea.geometry.dispose()
  }
  async function load() {
    const mine = ++turn
    await Promise.all(sent.map(s => next(() => (mine === turn ? s.fill() : Promise.resolve()))))
    if (mine === turn) there = true
  }
  // The run has begun: nobody sees them again before the menu.
  let begun = false
  ctx.bus?.on('run:start', () => {
    begun = true
  })
  ctx.bus?.on('screen', ({ screen }) => {
    if (screen === 'menu') {
      begun = false
      if (!there) void load().catch(() => {})
    }
  })
  const over = () => begun && there && ctx.now > 0.5 && !ctx.fx?.shot

  function reflect() {
    const into = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel(),
      eye = ctx.camera,
      tall = 2 * Math.tan((eye.fov * Math.PI) / 360)
    if (into) size.set(into.width, into.height)
    else renderer.getDrawingBufferSize(size)
    const w = Math.max(2, size.x),
      h = Math.max(2, size.y),
      samples = into?.samples ?? 0
    if (mirror.samples !== samples) {
      mirror.dispose()
      mirror.samples = samples
    }
    if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h)
    see.set(1 / (tall * eye.aspect * WIDE), 2 / (tall * (HIGH - DEEP)), high() ? 1.3 : 0.8, 0)
    below(eye, under, u.pLevel!.value as number)
    sea.visible = false
    u.pDisc!.value = 0.12
    u.pUpside!.value = u.pGain!.value = 1 // the moon itself glitters on the crests
    try {
      renderer.setRenderTarget(mirror)
      renderer.clear()
      renderer.render(group, under)
    } finally {
      sea.visible = true
      u.pDisc!.value = 1
      u.pUpside!.value = 0
      renderer.setRenderTarget(into, face, level)
    }
  }

  return {
    group,
    fill: () => (there || !begun ? load() : Promise.resolve()),
    show(every) {
      if (over()) drop()
      const id =
        there && ctx.fx?.shot?.kind === 'opening' ? shotAt(seat.setFromMatrixPosition(ctx.camera.matrixWorld)) : ''
      let i = -1
      for (let k = 0; id && k < shots.length; k++) if (shots[k]!.id === id) i = k
      const on = i >= 0
      group.visible = on || (every && there)
      if (!group.visible) return false
      for (let k = 0; k < sets.length; k++) sets[k]!.visible = every || k === i
      const moon = u.pMoon!.value as THREE.Vector3
      moon.fromArray(shots[Math.max(0, i)]!.moon)
      group.updateMatrixWorld()
      reflect()
      u.pGain!.value = GAIN[id] ?? 1
      return on
    },
  }
}
