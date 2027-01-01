import * as THREE from 'three'

const SORRY = [
  'The browser gave the game no graphics.',
  'Drowned Shift draws with WebGL 2. Turn on hardware acceleration in the settings of this browser, or open the game in another one. Then reload the page.',
]

/** The renderer of the game. A browser may refuse one, for instance with hardware acceleration turned off. At that point there is no
 *  interface yet, so the page itself says what is wrong, in plain text, and nothing starts half. */
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  try {
    // The scene is drawn into fx's own targets, so smoothing belongs there and not to the canvas.
    return new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  } catch (e) {
    document.body.dataset.failed = 'graphics'
    const box = document.createElement('main')
    box.style.cssText =
      'position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;color:#e9e4d6;font:18px/1.5 Form,system-ui,sans-serif'
    box.setAttribute('role', 'alert')
    SORRY.forEach((text, i) => {
      const line = document.createElement(i ? 'p' : 'h1')
      line.textContent = text
      line.style.cssText = i ? 'margin:0;max-width:34em' : 'margin:0;font-size:28px;line-height:1.25'
      box.append(line)
    })
    document.body.append(box)
    throw e
  }
}
