import { settings } from '../input/Bindings'
import * as T from 'three'
import type { CollisionSystem } from '../physics/CollisionSystem'
import { config } from '../config/GameConfig'

const Y = new T.Vector3(0, 1, 0),
  X = new T.Vector3(1, 0, 0)
export class PlayerCamera {
  readonly camera = new T.PerspectiveCamera(60, 1, 0.045, 100)
  readonly heading = new T.Quaternion()
  private frame = new T.Quaternion()
  private rotation = new T.Quaternion()
  private pivot = new T.Vector3()
  private offset = new T.Vector3()
  private pitch = -0.045
  private distance = config.camera.distance
  private pulse = 0
  smooth = true
  shake = true
  mode = 0
  sensitivity = config.camera.sensitivity
  rotationSpeed = config.camera.rotationSpeed
  baseDistance = config.camera.distance
  alignment = 1
  intensity = 1
  fov = 60
  dashFov = true
  boost = 0
  hit(power = 1) {
    this.pulse = Math.min(0.48, 0.32 * power)
  }
  cycle() {
    this.mode = (this.mode + 1) % 3
  }

  reset() {
    this.frame.identity()
    this.heading.identity()
    this.pitch = -0.045
    this.distance = config.camera.distance
    this.pulse = 0
  }

  turn(oldUp: T.Vector3, up: T.Vector3) {
    // For antipodes, roll about the heading to keep the forward vector.
    if (oldUp.dot(up) < -0.999) {
      this.rotation.setFromAxisAngle(new T.Vector3(0, 0, -1).applyQuaternion(this.heading), Math.PI)
    } else this.rotation.setFromUnitVectors(oldUp, up)
    this.heading.premultiply(this.rotation).normalize()
    this.pulse = 0.32
  }

  look(dx: number, dy: number, user = false) {
    if (user) {
      dx *= settings.horizontal / 100
      dy *= (settings.vertical / 100) * (settings.invert ? -1 : 1)
    }
    this.heading.multiply(this.rotation.setFromAxisAngle(Y, -dx * this.sensitivity)).normalize()
    this.pitch = T.MathUtils.clamp(this.pitch - dy * this.sensitivity, -1.48, 1.48)
  }

  update(player: T.Object3D, collisions: CollisionSystem, dt: number) {
    const { camera, frame } = this
    const blend =
      this.smooth || settings.comfort
        ? 1 -
          Math.exp(
            (-this.rotationSpeed * dt * this.alignment * (settings.comfort ? 65 : 100)) / settings.transition,
          )
        : 1
    const fov = this.fov + [0, -3, 9][this.mode] + (this.dashFov && !settings.comfort ? this.boost : 0)
    camera.fov = T.MathUtils.damp(camera.fov, fov, 10, dt)
    camera.updateProjectionMatrix()
    frame.slerp(this.heading, blend).normalize()
    camera.quaternion.copy(frame).multiply(this.rotation.setFromAxisAngle(X, this.pitch))
    camera.up.copy(Y).applyQuaternion(frame)
    this.pulse = Math.max(0, this.pulse - dt)
    const kick =
      this.shake && !settings.comfort
        ? (this.intensity * config.camera.shake * Math.sin(this.pulse * 70) * this.pulse) / 0.32
        : 0
    this.pivot.copy(player.position)
    this.offset.set(0.83 + kick, 0.68, 0).applyQuaternion(frame)
    const shoulder = this.offset.length()
    this.offset.normalize()
    this.pivot.addScaledVector(this.offset, collisions.cameraDistance(this.pivot, this.offset, shoulder))
    this.offset.set(0, 0, 1).applyQuaternion(camera.quaternion)
    const limit = collisions.cameraDistance(
      this.pivot,
      this.offset,
      this.baseDistance * [1, 0.69, 1.42][this.mode],
    )
    this.distance = Math.min(limit, T.MathUtils.damp(this.distance, limit, 10, dt))
    camera.position.copy(this.pivot).addScaledVector(this.offset, this.distance)
    player.visible = camera.position.distanceToSquared(player.position) > 0.93
    camera.updateMatrixWorld()
    return collisions.aim(camera)
  }
}
