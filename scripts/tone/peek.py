# puts the switch for "without contact" into a scratch copy
p='/home/user/ds-fx/src/fx/frame.ts'; t=open(p).read()
def sub(a,b):
    global t; assert t.count(a)==1,(t.count(a),a); t=t.replace(a,b)
sub("    seen: u<THREE.Texture | null>(null), tones","    peek: u(0), seen: u<THREE.Texture | null>(null), tones")
sub("uniform sampler2D map,bloom,seen;uniform vec2 pixel;","uniform float peek;uniform sampler2D map,bloom,seen;uniform vec2 pixel;")
sub("shut=1.-touch(q);","shut=1.-touch(q);if(peek>1.5){gl_FragColor=vec4(vec3(1.-shut),1.);return;}if(peek>.5)shut=0.;")
sub("      draw(end, null)\n","      e.peek!.value = (globalThis as any).__peek ?? 0; draw(end, null)\n      ;(globalThis as any).__again = () => { e.peek!.value = (globalThis as any).__peek ?? 0; draw(end, null); renderer.setRenderTarget(null) }\n")
open(p,'w').write(t)
