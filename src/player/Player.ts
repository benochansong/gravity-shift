import * as C from 'cannon-es'
import * as T from 'three'
import { config } from '../config/GameConfig'
import { PhysicsObject } from '../objects/PhysicsObject'
import { offsets, playerRadius } from '../physics/CollisionSystem'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { Suit } from './Suit'

export class Player extends PhysicsObject {
  readonly suit: Suit
  readonly up = new T.Vector3(0, 1, 0)
  grounded = false
  speed = 0
  constructor(
    private physics: PhysicsWorld,
    variant = 0,
  ) {
    const body = new C.Body({
      mass: 80,
      position: new C.Vec3(...config.spawn),
      fixedRotation: true,
      linearDamping: 0,
      allowSleep: false,
      material: new C.Material({ friction: 0, restitution: 0 }),
    })
    for (const h of offsets) body.addShape(new C.Sphere(playerRadius), new C.Vec3(0, h, 0))
    physics.world.addBody(body)
    super(body, new T.Group())
    this.suit = new Suit(variant)
    this.model.add(this.suit)
  }

  align(up = this.physics.gravity.up) {
    this.up.copy(up)
    this.grounded = false
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up)
    this.body.quaternion.set(q.x, q.y, q.z, q.w)
    this.body.previousQuaternion.copy(this.body.quaternion)
    this.physics.collisions.resolveTurn(this.body, up)
  }

  override reset() {
    super.reset()
    this.align()
    this.speed = 0
  }

  pose(heading: T.Quaternion, dt: number) {
    this.suit.quaternion.copy(this.model.quaternion).invert().multiply(heading)
    this.suit.animate(dt, this.speed, this.grounded)
  }
}
