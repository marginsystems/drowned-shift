import * as THREE from 'three'

const FROM = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )',
  TO = '#elif defined( SHADOWMAP_TYPE_VSM )'
const SOFT = `
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize, uv = shadowCoord.xy, f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			vec2 hi = step( vec2( 0.5 ), f ), s = hi * 3.0 - 1.0, o = 2.0 - hi * 3.0, a = max( f, 1.0 - f ), b = 1.0 - a;
			#define AT( x, y ) texture2DCompare( shadowMap, uv + vec2( x, y ) * texelSize, shadowCoord.z )
			float c00 = AT( 0.0, 0.0 ), c10 = AT( 1.0, 0.0 ), c01 = AT( 0.0, 1.0 ), c11 = AT( 1.0, 1.0 );
			float ex0 = AT( s.x, 0.0 ), ex1 = AT( s.x, 1.0 ), ey0 = AT( 0.0, s.y ), ey1 = AT( 1.0, s.y ), ec = AT( s.x, s.y );
			float few = c00 + c10 + c01 + c11 + ex0 + ex1 + ey0 + ey1 + ec;
			if ( ( 2.0 + a.x ) * ( 2.0 + a.y ) >= 7.02 && ( few < 0.5 || few > 8.5 ) ) {
				shadow = few > 4.5 ? 1.0 : 0.0;
			} else {
				float base = c00 + c10 + c01 + c11 + ( ex0 + ex1 ) * a.x + ( ey0 + ey1 ) * a.y + ec * a.x * a.y;
				float rest = ( AT( o.x, 0.0 ) + AT( o.x, 1.0 ) ) * b.x + ( AT( 0.0, o.y ) + AT( 1.0, o.y ) ) * b.y
					+ AT( o.x, s.y ) * b.x * a.y + AT( s.x, o.y ) * a.x * b.y + AT( o.x, o.y ) * b.x * b.y;
				shadow = ( base + rest ) / 9.0;
			}
			#undef AT

		`

export function quickShadows(): void {
  const s = THREE.ShaderChunk.shadowmap_pars_fragment,
    i = s.indexOf(FROM),
    j = s.indexOf(TO)
  if (s.includes('#define AT(')) return
  if (i < 0 || j < i) throw new Error('three.js changed its soft shadows')
  THREE.ShaderChunk.shadowmap_pars_fragment = s.slice(0, i + FROM.length) + '\n' + SOFT + s.slice(j)
}
