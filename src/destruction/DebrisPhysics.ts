import { collisionBox } from '../physics/CollisionBox'
import * as C from 'cannon-es'
import * as T from 'three'
import { PhysicsObject } from '../objects/PhysicsObject'
import { cfg } from './DestructionConfig'
import type { Piece } from './FractureManager'
export class DebrisPool {
  private free: PhysicsObject[] = []
  created = 0
  acquire(p: Piece) {
    let o = this.free.pop()
    if (!o) {
      const b = new C.Body({
        mass: 1,
        linearDamping: 0.08,
        angularDamping: 0.44,
        sleepSpeedLimit: 0.32,
        sleepTimeLimit: 0.7,
        material: new C.Material({ friction: 0.62, restitution: 0.17 }),
      })
      o = new PhysicsObject(b, new T.Object3D())
      this.created++
    }
    const b = o.body
    if (b.shapes.length) b.removeShape(b.shapes[0])
    const scale = p.whole ? 0.992 : 0.91
    const s = o.model.scale.copy(p.size).multiplyScalar(scale)
    b.mass = p.mass
    b.addShape(collisionBox(new C.Vec3(s.x * 0.5, s.y * 0.5, s.z * 0.5)))
    b.updateMassProperties()
    o.spawn.set(p.center.x, p.center.y, p.center.z)
    o.maxSpeed = cfg.maxSpeed
    o.reset()
    return o
  }
  recycle(o: PhysicsObject) {
    this.free.push(o)
  }
}

export function release(piece: Piece, o: PhysicsObject) {
  const b = o.body,
    hit = piece.hit
  const seed = piece.node.id + piece.center.x * 13 + piece.center.z * 5 + piece.center.y
  if (piece.whole) {
    b.angularVelocity.set(0.05 * Math.sin(seed), 0.025, 0.06 * Math.cos(seed))
    return
  }
  const speed = Math.min(7, Math.sqrt(hit.amount / Math.max(1, b.mass)) * 0.74)
  const radial = piece.center.clone().sub(piece.node.center).normalize().multiplyScalar(1.4)
  radial.addScaledVector(hit.direction, speed)
  b.velocity.set(radial.x, radial.y, radial.z)
  b.angularVelocity.set(Math.sin(seed) * 3, Math.cos(seed * 7) * 3, Math.sin(seed * 3) * 2)
}

export class DebrisPhysics {
  private origin = new T.Vector3()
  private extent = new T.Vector3()
  overlapsPlayer(piece: Piece, player: C.Body) {
    const d = this.origin.copy(player.position).sub(piece.center)
    const s = this.extent.copy(piece.size).multiplyScalar(0.5)
    return Math.abs(d.x) < s.x + 0.38 && Math.abs(d.y) < s.y + 0.38 && Math.abs(d.z) < s.z + 0.38
  }
}
