import * as THREE from 'three'

export const COVERED = 'texture2D( aoMap, vAoMapUv ).r'

export const OPEN = THREE.ShaderChunk.aomap_fragment.replace(COVERED, `max( ${COVERED}, vBare )`),
  WIDER = OPEN.replace('vBare )', 'max( vBare, 0.85 * eye ) )')

const LAMBERT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );'

export const CREEP = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  LAMBERT,
  'reflectedLight.directDiffuse += saturate((dot(geometryNormal, directLight.direction) + creep) / (1.0 + creep)) * directLight.color * BRDF_Lambert(material.diffuseColor); reflectedLight.directDiffuse += thin * pow(saturate(dot(-geometryNormal, directLight.direction)), 1.5) * directLight.color * vec3(0.05, 0.014, 0.010) * BRDF_Lambert(vec3(1.0));',
)

export const PLAIN = 'normalize( vNormal )'

export const SURE = THREE.ShaderChunk.normal_fragment_begin.replace(
  PLAIN,
  '( dot( vNormal, vNormal ) > 1e-8 ? normalize( vNormal ) : normalize( vViewPosition ) )',
)

export const PALE = { much: 0.6, tint: [1.04, 1.07, 0.88], tame: 0.15, window: 0.6 }

export const WAN = `{
  float before = clamp(-vOne.y, 0.0, 1.0); vec3 found = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(material.diffuseColor, vec3(1e-3)), lamp = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * (1.0 - ${PALE.window} * before * (1.0 - eye))) / max(material.diffuseColor, vec3(1e-3));
  float warm = smoothstep(0.0, 0.5, (lamp.r - lamp.b) / max(lamp.r, 1e-4));
  float much = dot(lamp, vec3(0.3, 0.6, 0.1)), skin = max(-vWorn.a, 0.0), wan = ${PALE.much.toFixed(2)} * warm * skin * smoothstep(0.04, 0.12, dot(material.diffuseColor, vec3(0.3, 0.6, 0.1))) * (1.0 - open.x) * (1.0 - eye);
  float calm = mix(1.0, 1.0 / (1.0 + ${PALE.tame} * much), skin);
  outgoingLight += material.diffuseColor * (mix(lamp, much * vec3(${PALE.tint.join(', ')}), wan) * calm - found);
  if (close * eye > 0.0) { vec3 back = reflect(-normalize(vViewPosition), normal); outgoingLight += close * eye * dot(lamp, vec3(0.3, 0.6, 0.1)) * (2.4 * smoothstep(0.988, 0.9985, dot(back, vec3(-0.41, 0.50, 0.763))) + 0.22 * pow(max(dot(back, vec3(0.42, 0.34, 0.841)), 0.0), 14.0)); }
  else if (close > 0.0) { vec3 half_ = normalize(normalize(vViewPosition) + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 1.3 + vec3(-0.25, 0.0, 0.35)); float on = max(dot(normal, half_), 0.0), sheen = 1.0 - smoothstep(0.2, 0.75, roughnessFactor); outgoingLight += close * sheen * mix(lamp, vec3(dot(lamp, vec3(0.3, 0.6, 0.1))), 0.5) * (0.03 * pow(on, 12.0) + 0.34 * pow(on, 80.0)) * ambientOcclusion;
    if (film.w > 0.0) { vec2 line = (vec2(lean) - vec2(-0.26, 0.32)) / vec2(0.15, 0.10); line = exp(-line * line); outgoingLight += film.w * ambientOcclusion * (line.x * 0.55 * mix(lamp, vec3(dot(lamp, vec3(0.3, 0.6, 0.1))), 0.4) + line.y * storm * min(1.0, 8.0 * dot(found, vec3(0.3, 0.6, 0.1))) * vec3(0.11, 0.165, 0.21)); } } }
#include <opaque_fragment>`
