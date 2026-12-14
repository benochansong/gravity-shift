import * as C from 'cannon-es'
import * as T from 'three'
import { GravitySystem } from './GravitySystem'
import { CollisionSystem } from './CollisionSystem'
import { PhysicsObject } from '../objects/PhysicsObject'
import { config } from '../config/GameConfig'

export class PhysicsWorld {
  readonly world = new C.World({allowSleep:true})
  readonly gravity = new GravitySystem(this.world)
  readonly collisions = new CollisionSystem()
  readonly objects: PhysicsObject[] = []

  constructor() {
    this.world.broadphase = new C.SAPBroadphase(this.world)
    ;(this.world.solver as C.GSSolver).iterations = 14
    this.world.defaultContactMaterial.friction = .43
    this.world.defaultContactMaterial.restitution = .18
  }

  fixed(center: T.Vector3, size: T.Vector3) {
    this.collisions.add(center,size)
    this.world.addBody(new C.Body({
      position: new C.Vec3(center.x, center.y, center.z),
      shape: new C.Box(new C.Vec3(size.x/2,size.y/2,size.z/2)),
      material: new C.Material({friction:.65, restitution:.42}),
    }))
  }

  dynamic(model: T.Object3D, shape: C.Shape, mass: number) {
    const {x,y,z} = model.position
    const body = new C.Body({
      position: new C.Vec3(x,y,z), shape,mass,linearDamping:.055,angularDamping:.22,
      sleepSpeedLimit:.15, material:new C.Material({friction:.57,restitution:.52}),
    })
    this.world.addBody(body)
    this.objects.push(new PhysicsObject(body, model))
  }

  step() {
    this.world.step(config.step)
    for (const object of this.objects) object.recover()
  }
}
