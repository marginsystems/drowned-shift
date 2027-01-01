import { writeFileSync } from 'node:fs'
import { values } from './values.ts'

writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(values())))
