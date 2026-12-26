import { toneCube } from '/home/user/ds-contract/src/fx/tone.ts'
let a = performance.now(); toneCube(); console.log('cube ms', performance.now() - a); a = performance.now(); toneCube(); console.log('again', performance.now() - a)
