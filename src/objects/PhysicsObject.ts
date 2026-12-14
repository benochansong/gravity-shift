import * as T from 'three'
import { Body } from 'cannon-es'
import { config } from '../config/GameConfig'

export class PhysicsObject {
  readonly spawn
  maxSpeed = config.maxSpeed
  bounds = { x: 24, y: 28, z: 24 }
  constructor(
    readonly body: Body,
    readonly model: T.Object3D,
  ) {
    this.spawn = body.position.clone()
    this.sync(1)
  }

  reset() {
    const b = this.body
    b.position.copy(this.spawn)
    b.previousPosition.copy(this.spawn)
    b.quaternion.set(0, 0, 0, 1)
    b.previousQuaternion.copy(b.quaternion)
    for (const v of [b.velocity, b.angularVelocity, b.force, b.torque]) v.setZero()
    b.aabbNeedsUpdate = true
    b.wakeUp()
    this.sync(1)
  }

  recover() {
    const b = this.body
    const { x, y, z } = b.position
    if (
      !(Math.abs(x) < this.bounds.x && Math.abs(z) < this.bounds.z && y > -4 && y < this.bounds.y) ||
      !Number.isFinite(
        b.velocity.lengthSquared() +
          b.angularVelocity.lengthSquared() +
          b.quaternion.x +
          b.quaternion.y +
          b.quaternion.z +
          b.quaternion.w,
      )
    ) {
      this.reset()
      return true
    }
    for (const [v, max] of [
      [b.velocity, this.maxSpeed],
      [b.angularVelocity, 18],
    ] as const) {
      const speed = v.length()
      if (speed > max) v.scale(max / speed, v)
    }
    return false
  }

  sync(alpha: number) {
    const b = this.body
    this.model.position.lerpVectors(b.previousPosition, b.position, alpha)
    this.model.quaternion.copy(b.previousQuaternion).slerp(tmp.copy(b.quaternion), alpha)
  }
}
const tmp = new T.Quaternion()
