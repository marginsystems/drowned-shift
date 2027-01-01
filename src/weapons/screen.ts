import * as THREE from 'three'
import { PAD_UNIFORM, SHADOW } from './contact.ts'
import { GRAIN } from './grain.ts'

export const GUN_FOV = 52

const SLICE = 0.06

export const inFront = (reversed: boolean): string =>
  reversed
    ? `gl_Position.z * ${SLICE} + gl_Position.w * ${1 - SLICE}`
    : `gl_Position.z * ${SLICE} - gl_Position.w * ${1 - SLICE}`

export const SHOTS = { gentle: 0.01, full: 0.12 }
export const uniforms = {
  gunView: { value: 1 },
  gunFill: { value: 1 },
  gunGloss: { value: 1 },
  gunShots: { value: SHOTS.full },
}

const FILL = `
#if defined( RE_IndirectDiffuse ) && defined( RE_IndirectSpecular )
{
	float gunLit = dot(irradiance, vec3(0.2126, 0.7152, 0.0722));
	vec3 gunHue = mix(vec3(0.86, 0.95, 1.0), irradiance / max(gunLit, 1e-3), smoothstep(0.0, 0.05, gunLit) * 0.9);
	vec3 gunAdd = gunHue * gunFill * (0.045 + 0.2 * gunLit / (0.5 + gunLit));
	vec3 gunSees = reflect(-geometryViewDir, geometryNormal);
	float gunBox = smoothstep(0.35, 0.95, dot(gunSees, normalize(vec3(-0.45, 0.8, 0.4)))), gunRim = smoothstep(0.5, 1.0, dot(gunSees, normalize(vec3(0.75, 0.35, -0.55))));
	irradiance += gunAdd * PI * (0.2 + 0.8 * max(0.0, dot(geometryNormal, normalize(vec3(-0.45, 0.8, 0.4)))));
	radiance += gunAdd * (0.22 + gunGloss * (4.0 * gunBox + 2.4 * gunRim));
	#ifdef BLADE_FILM
	float glint = smoothstep(0.91, 0.998, dot(gunSees, normalize(vec3(-0.64, 0.6, 0.48))));
	radiance += gunAdd * (18.0 * min(1.0, 5.0 * gunGloss) * wetGlint * glint);
	#endif
	float gunAll = dot(irradiance, vec3(0.2126, 0.7152, 0.0722)), gunOver = max(0.0, gunAll - 0.25);
	float gunDims = gunOver > 0.0 ? (0.25 + gunOver / (1.0 + 3.5 * gunOver)) / gunAll : 1.0;
	irradiance *= gunDims; radiance *= gunDims; reflectedLight.directDiffuse *= gunDims; reflectedLight.directSpecular *= gunDims;
}
#endif
`

const NEAR = (() => {
  const from = 'max( pow( lightDistance, decayExponent ), 0.01 )',
    all = THREE.ShaderChunk.lights_pars_begin
  if (!all.includes(from)) throw new Error('three.js changed how light fades with distance')
  return all.replace(from, '( pow( lightDistance, decayExponent ) + 1.2 )')
})()

export function softShots(shader: string): string {
  const next = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )',
    all = shader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin),
    at = all.indexOf(next)
  if (
    at < 0 ||
    all.indexOf(next, at + 1) >= 0 ||
    all.lastIndexOf('i < NUM_POINT_LIGHTS') > at ||
    all.indexOf('i < NUM_DIR_LIGHTS') < at
  )
    throw new Error('the lights are not added up in the order that was: points, spots, directions')
  return (
    all.slice(0, at) +
    `{
	float gunShot = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722)), gunSoft = gunShot > 1e-4 ? gunShots * log(1.0 + gunShot / gunShots) / gunShot : 1.0;
	reflectedLight.directDiffuse *= gunSoft; reflectedLight.directSpecular *= gunSoft;
}
` +
    all.slice(at)
  )
}

export function onScreen(
  m: THREE.Material,
  reversed: boolean,
  fine: THREE.Texture | null = null,
  contact?: THREE.IUniform,
): void {
  const before = m.onBeforeCompile.bind(m),
    key = m.customProgramCacheKey.bind(m),
    grain = { value: fine }
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    if (fine) {
      shader.uniforms.gunGrain = grain
      shader.fragmentShader =
        'uniform sampler2D gunGrain;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', GRAIN)
    }
    if (contact) {
      shader.uniforms.gripPads = contact
      shader.fragmentShader =
        PAD_UNIFORM + shader.fragmentShader.replace('#include <opaque_fragment>', SHADOW + '#include <opaque_fragment>')
    }
    shader.uniforms.gunView = uniforms.gunView
    shader.uniforms.gunFill = uniforms.gunFill
    shader.uniforms.gunGloss = uniforms.gunGloss
    shader.uniforms.gunShots = uniforms.gunShots
    shader.vertexShader =
      'uniform float gunView;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n  gl_Position.xy *= gunView;\n  gl_Position.z = ${inFront(reversed)};`,
      )
    shader.fragmentShader =
      'uniform float gunFill, gunGloss, gunShots;\n' +
      softShots(shader.fragmentShader)
        .replace('#include <lights_fragment_end>', FILL + '#include <lights_fragment_end>')
        .replace('#include <lights_pars_begin>', NEAR)
  }
  m.customProgramCacheKey = () => key() + (contact ? '|contact' : '') + (fine ? '|gun|grain' : '|gun')
}
