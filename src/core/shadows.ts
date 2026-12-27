// Soft shadows for less. three.js looks at 16 texels of a shadow map for every pixel and every lamp, and most of a room is either all in the
// light or all in the shade. Six of the 16 tell which: there is one in every row, every column, every diagonal and every square of 2 × 2, so neither
// a thread of a single texel nor a small spot gets through between them. Only where they differ, at the edge of a shadow, are the other ten read,
// and there the result is the same as before.
import * as THREE from 'three'

const FROM = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', TO = '#elif defined( SHADOWMAP_TYPE_VSM )'
const SOFT = /* glsl */`
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize, uv = shadowCoord.xy, f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			#define AT( x, y ) texture2DCompare( shadowMap, uv + vec2( x, y ) * texelSize, shadowCoord.z )
			float a = AT( -1.0, 0.0 ), b = AT( 0.0, 2.0 ), c = AT( 1.0, -1.0 ), d = AT( 2.0, 1.0 ), e = AT( 0.0, 1.0 ), g = AT( -1.0, -1.0 ), few = a + b + c + d + e + g;
			if ( few < 0.5 ) shadow = 0.0;
			else if ( few < 5.5 ) shadow = ( AT( 0.0, 0.0 ) + AT( 1.0, 0.0 ) + e + AT( 1.0, 1.0 )
				+ mix( a, AT( 2.0, 0.0 ), f.x ) + mix( AT( -1.0, 1.0 ), d, f.x )
				+ mix( AT( 0.0, -1.0 ), b, f.y ) + mix( c, AT( 1.0, 2.0 ), f.y )
				+ mix( mix( g, AT( 2.0, -1.0 ), f.x ), mix( AT( -1.0, 2.0 ), AT( 2.0, 2.0 ), f.x ), f.y ) ) / 9.0;
			#undef AT

		`

/** Before the first shader is built. */
export function quickShadows(): void {
  const s = THREE.ShaderChunk.shadowmap_pars_fragment, i = s.indexOf(FROM), j = s.indexOf(TO)
  if (s.includes('#define AT(')) return
  if (i < 0 || j < i) throw new Error('three.js changed its soft shadows')
  THREE.ShaderChunk.shadowmap_pars_fragment = s.slice(0, i + FROM.length) + '\n' + SOFT + s.slice(j)
}
