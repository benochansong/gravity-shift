import { collisionBox } from './CollisionBox'
import * as C from 'cannon-es'
import * as T from 'three'
import { GravitySystem } from './GravitySystem'
import { CollisionSystem } from './CollisionSystem'
import { PhysicsObject } from '../objects/PhysicsObject'
import { config } from '../config/GameConfig'

// Cannon double-buffers contact flags. A pile of n fragments contacts only a
// fraction of the n*(n-1)/2 potential pairs. Clear just the slots that were set.
class ContactFlags extends C.ArrayCollisionMatrix {
  private touched: number[] = []
  override set(a: C.Body, b: C.Body, value: boolean) {
    const hi = Math.max(a.index, b.index),
      lo = Math.min(a.index, b.index)
    // Same triangular layout as cannon-es ArrayCollisionMatrix.get.
    const slot = ((hi * (hi + 1)) >> 1) + lo - 1
    if (value && !this.matrix[slot]) this.touched.push(slot)
    this.matrix[slot] = value ? 1 : 0
  }
  override reset() {
    for (const i of this.touched) {
      // Removing a body may have shrunk the array since the last contact.
      if (i < this.matrix.length) this.matrix[i] = 0
    }
    this.touched.length = 0
  }
}

// Cannon sorts by AABB lower bounds. For box arenas the upper bound of
// the current body is enough to terminate the scan, even for long thin slabs.
// Keep Cannon's filtering, pair order and narrow phase.
class ArenaSweep extends C.SAPBroadphase {
  override collisionPairs(world: C.World, first: C.Body[], second: C.Body[]) {
    if (!this.useBoundingBoxes || this.axisIndex !== 0) return super.collisionPairs(world, first, second)
    if (this.dirty) {
      this.sortList()
      this.dirty = false
    }
    const bodies = this.axisList
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i],
        upper = a.aabb.upperBound.x
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]
        if (b.aabb.lowerBound.x > upper) break
        if (!a.aabb.overlaps(b.aabb) || !this.needBroadphaseCollision(a, b)) continue
        first.push(a)
        second.push(b)
      }
    }
  }
}

class SimulationWorld extends C.World {
  override collisionMatrix = new ContactFlags()
  override collisionMatrixPrevious = new ContactFlags()

  override getContactMaterial(a: C.Material, b: C.Material) {
    // Avoid formatting a dictionary key for every contact when no material
    // pairs are registered. Per-body friction/restitution still apply.
    return this.contactmaterials.length ? super.getContactMaterial(a, b) : this.defaultContactMaterial
  }
}

export class PhysicsWorld {
  readonly world = new SimulationWorld({ allowSleep: true })
  readonly gravity = new GravitySystem(this.world)
  readonly collisions = new CollisionSystem()
  readonly objects: PhysicsObject[] = []

  constructor() {
    this.world.broadphase = new ArenaSweep(this.world)
    ;(this.world.solver as C.GSSolver).iterations = 14
    this.world.defaultContactMaterial.friction = 0.43
    this.world.defaultContactMaterial.restitution = 0.18
  }

  fixed(center: T.Vector3, size: T.Vector3) {
    const box = this.collisions.add(center, size)
    const body = new C.Body({
      position: new C.Vec3(center.x, center.y, center.z),
      shape: collisionBox(new C.Vec3(size.x / 2, size.y / 2, size.z / 2)),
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
    // For dense rubble, solve one averaged friction pair per contact patch.
    // Cannon still generates the normal contacts used for damage and grounding.
    this.world.narrowphase.enableFrictionReduction = this.objects.length >= 120
    this.world.step(config.step)
    for (const object of this.objects) object.recover()
  }
}
