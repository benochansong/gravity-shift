import * as C from 'cannon-es'
import * as T from 'three'
import { GravitySystem } from './GravitySystem'
import { CollisionSystem } from './CollisionSystem'
import { PhysicsObject } from '../objects/PhysicsObject'
import { config } from '../config/GameConfig'

export class PhysicsWorld {
  readonly world = new C.World({ allowSleep: true })
  readonly gravity = new GravitySystem(this.world)
  readonly collisions = new CollisionSystem()
  readonly objects: PhysicsObject[] = []

  constructor() {
    this.world.broadphase = new C.SAPBroadphase(this.world)
    ;(this.world.solver as C.GSSolver).iterations = 14
    this.world.defaultContactMaterial.friction = 0.43
    this.world.defaultContactMaterial.restitution = 0.18
  }

  fixed(center: T.Vector3, size: T.Vector3) {
    const box = this.collisions.add(center, size)
    const body = new C.Body({
      position: new C.Vec3(center.x, center.y, center.z),
      shape: new C.Box(new C.Vec3(size.x / 2, size.y / 2, size.z / 2)),
      material: new C.Material({ friction: 0.65, restitution: 0.42 }),
    })
    this.world.addBody(body)
    return { body, box }
  }

  dynamic(model: T.Object3D, shape: C.Shape, mass: number) {
    const { x, y, z } = model.position
    const body = new C.Body({
      position: new C.Vec3(x, y, z),
      shape,
      mass,
      linearDamping: 0.055,
      angularDamping: 0.22,
      sleepSpeedLimit: 0.15,
      material: new C.Material({ friction: 0.57, restitution: 0.52 }),
    })
    this.world.addBody(body)
    const object = new PhysicsObject(body, model)
    this.objects.push(object)
    return object
  }

  step() {
    this.world.step(config.step)
    for (const object of this.objects) object.recover()
  }
}
