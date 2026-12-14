import * as T from 'three'
import { texture } from '../utils/mesh'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { PhysicsWorld } from '../physics/PhysicsWorld'

// One instanced draw for soft contact shading, including inverted surfaces.
export class ContactShadows extends T.InstancedMesh {
  private ray = new T.Ray()
  private point = new T.Vector3()
  private stampMatrix = new T.Matrix4()
  private faceRotation = new T.Quaternion()
  private normal = new T.Vector3(0, 0, 1)
  private size = new T.Vector3()
  private objects: PhysicsObject[]
  constructor(
    private physics: PhysicsWorld,
    player: PhysicsObject,
  ) {
    const map = texture(96, 96, (c) => {
      const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
      g.addColorStop(0, '#000714f5')
      g.addColorStop(0.45, '#020614bc')
      g.addColorStop(1, '#01071200')
      c.fillStyle = g
      c.fillRect(0, 0, 96, 96)
    })
    super(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      physics.objects.length + 1,
    )
    this.objects = [player, ...physics.objects]
    this.frustumCulled = false
  }
  update() {
    const up = this.physics.gravity.up
    this.faceRotation.setFromUnitVectors(this.normal, up)
    this.ray.direction.copy(up).negate()
    this.count = 0
    for (const obj of this.objects) {
      const p = obj.model.position
      this.ray.origin.copy(p)
      let d = Infinity
      for (const b of this.physics.collisions.solids) {
        if (
          p.x < b.min.x - 2.25 ||
          p.x > b.max.x + 2.25 ||
          p.y < b.min.y - 2.25 ||
          p.y > b.max.y + 2.25 ||
          p.z < b.min.z - 2.25 ||
          p.z > b.max.z + 2.25
        )
          continue
        if (this.ray.intersectBox(b, this.point)) d = Math.min(d, this.point.distanceTo(p))
      }
      if (d > 2.25) continue
      const r = obj === this.objects[0] ? 0.72 : Math.min(1.25, obj.body.boundingRadius)
      this.size.setScalar(r * 2.6 * Math.min(1, 2.25 - d))
      this.point.copy(p).addScaledVector(up, 0.036 - d)
      this.setMatrixAt(this.count++, this.stampMatrix.compose(this.point, this.faceRotation, this.size))
    }
    this.instanceMatrix.needsUpdate = true
  }
}
