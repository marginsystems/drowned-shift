import * as THREE from 'three'

export interface Loan {
  readonly eyes: { readonly position: THREE.Vector3; readonly turn: THREE.Quaternion; fov: number }
  take(): boolean
  back(): void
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

export const upright = (fov: number, aspect: number): number =>
  aspect < 1 ? Math.min(80, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / aspect) * 180) / Math.PI) : fov
