// The camera belongs to the player's part. Whoever films from somewhere else borrows it for whoever draws, and gives it back as it was.
import * as THREE from 'three'

export interface Loan {
  /** Where the eyes are and how they look, while the camera is away. */
  readonly eyes: { readonly position: THREE.Vector3; readonly turn: THREE.Quaternion; fov: number }
  /** False when it is away already. */
  take(): boolean
  /** To be called at any time, also when it is not away. */
  back(): void
  /** Turns it from `at` towards `aim`. Call done() when it is where it should be. */
  aim(at: THREE.Vector3, aim: THREE.Vector3, fov: number): void
  done(): void
}
export function createLoan(camera: THREE.PerspectiveCamera): Loan {
  const eyes = { position: new THREE.Vector3(), turn: new THREE.Quaternion(), fov: 0 },
    up = new THREE.Vector3(0, 1, 0),
    turn = new THREE.Matrix4()
  let away = false
  const loan: Loan = {
    eyes,
    take() {
      if (away) return false
      eyes.position.copy(camera.position)
      eyes.turn.copy(camera.quaternion)
      eyes.fov = camera.fov
      return (away = true)
    },
    back() {
      if (!away) return
      away = false
      camera.position.copy(eyes.position)
      camera.quaternion.copy(eyes.turn)
      camera.fov = eyes.fov
      loan.done()
    },
    aim(at, aim, fov) {
      camera.position.copy(at)
      camera.quaternion.setFromRotationMatrix(turn.lookAt(at, aim, up))
      camera.fov = fov
    },
    done() {
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    },
  }
  return loan
}
/** `fov` is for the shorter side of the picture, so that what it shows also fits a phone held upright. */
export const upright = (fov: number, aspect: number) =>
  aspect < 1 ? Math.min(80, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / aspect) * 180) / Math.PI) : fov
