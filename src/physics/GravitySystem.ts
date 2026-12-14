import { Body, World } from 'cannon-es'
import { Vector3 } from 'three'
import { config, directions } from '../config/GameConfig'

export class GravitySystem {
  readonly up = new Vector3(0, 1, 0)
  index = 0

  constructor(
    private world: World,
    readonly strength = config.gravity,
  ) {
    world.gravity.set(0, -strength, 0)
  }

  // Local fields can later apply only the difference from world.gravity.
  accelerationAt(_body: Body) {
    return this.world.gravity.clone()
  }

  set(index: number) {
    if (!directions[index] || index === this.index) return false
    const [x, y, z] = directions[index].vector
    this.index = index
    this.up.set(-x, -y, -z)
    this.world.gravity.set(x * this.strength, y * this.strength, z * this.strength)
    for (const body of this.world.bodies) {
      if (body.type === Body.DYNAMIC) body.wakeUp()
    }
    return true
  }
}
