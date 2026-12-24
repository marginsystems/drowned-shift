// Writes src/world/layout.ts as JSON for the Blender build: node --experimental-strip-types tools/world/export-layout.mjs out.json
import { writeFileSync } from 'node:fs'
import * as L from '../../src/world/layout.ts'
writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(Object.entries(L).filter(([, v]) => typeof v !== 'function'))))
