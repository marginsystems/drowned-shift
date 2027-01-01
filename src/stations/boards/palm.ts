import * as THREE from 'three'

export interface Palm {
  bear(timber: number, at: THREE.Vector3, weight: number): void
  lift(): void
}

export function createPalm(material: THREE.Material): Palm {
  const palm = new THREE.Vector4(0, 0, 0, 0),
    heldTimber = { value: -1 },
    before = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.uniforms.boardPalm = { value: palm }
    shader.uniforms.heldTimber = heldTimber
    shader.vertexShader =
      'attribute float timber; attribute vec4 holes; attribute vec2 across; uniform float heldTimber; varying float vHeldTimber; varying vec4 vHoles; varying vec2 vAcross;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvHoles = holes; vAcross = across; vHeldTimber = abs(timber - heldTimber) < .5 ? 1. : 0.;',
      )
    shader.fragmentShader =
      '#define CRATE_PLANK\nuniform vec4 boardPalm; varying float vHeldTimber; varying vec4 vHoles; varying vec2 vAcross;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if (boardPalm.w > 0. && vHeldTimber > .5) {
        vec3 at = (viewMatrix * vec4(boardPalm.xyz, 1.)).xyz;
        vec3 d = (-vViewPosition - at) / max(.55, -at.z);
        d.y += .033;
        d *= vec3(6., 8., 13.);
        outgoingLight *= 1. - .54 * boardPalm.w * (1. - smoothstep(.05, 1., dot(d,d)));
      }
      #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => 'stations|boards'
  return {
    bear(timber, at, weight) {
      heldTimber.value = timber
      palm.set(at.x, at.y, at.z, weight)
    },
    lift() {
      heldTimber.value = -1
      palm.w = 0
    },
  }
}
