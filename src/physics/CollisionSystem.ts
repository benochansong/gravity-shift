import * as T from 'three'
import type { Body, ContactEquation } from 'cannon-es'
import { directions } from '../config/GameConfig'

const radius = .43
export const offsets = [-.5, 0, .5]
export const playerRadius = radius

export class CollisionSystem {
  readonly solids: T.Box3[] = []
  private cameraBoxes: T.Box3[] = []
  private ray = new T.Ray()
  private point = new T.Vector3()

  private ramp?: T.Mesh
  private rampBox?: T.Box3
  addRamp(mesh:T.Mesh) {
    mesh.updateMatrixWorld()
    this.ramp=mesh
    this.rampBox=new T.Box3().setFromObject(mesh).expandByScalar(.18)
  }

  add(center: T.Vector3, size: T.Vector3) {
    const box = new T.Box3().setFromCenterAndSize(center, size)
    this.solids.push(box)
    this.cameraBoxes.push(box.clone().expandByScalar(.19))
  }

  grounded(player: Body, up: T.Vector3, contacts: ContactEquation[]) {
    return contacts.some(({bi,bj,ni,enabled}) => {
      const sign = bi === player ? -1 : bj === player ? 1 : 0
      return enabled && sign * (ni.x*up.x + ni.y*up.y + ni.z*up.z) > .62
    })
  }

  // Reorient the compound collider without embedding a cap in a nearby wall.
  resolveTurn(body: Body, up: T.Vector3) {
    const center = new T.Vector3().copy(body.position)
    const cap = new T.Vector3(), delta = new T.Vector3()
    for (let pass=0; pass<4; pass++) {
      for (const box of this.solids) {
        if (box.distanceToPoint(center) > 1) continue
        for (const offset of offsets) {
          cap.copy(center).addScaledVector(up, offset)
          box.clampPoint(cap, delta).sub(cap).negate()
          const length = delta.length()
          if (length >= radius) continue
          if (length < 1e-6) {
            box.clampPoint(center,delta).sub(center).negate().normalize()
            center.addScaledVector(delta, radius + Math.abs(offset) - box.distanceToPoint(center) + .001)
          } else center.addScaledVector(delta, (radius - length + .001) / length)
        }
      }
    }
    body.position.set(center.x,center.y,center.z)
    body.previousPosition.copy(body.position)
    body.aabbNeedsUpdate = true
  }

  cameraLimit(origin: T.Vector3, direction: T.Vector3, distance: number) {
    this.ray.set(origin, direction)
    for (const box of this.cameraBoxes) {
      if (this.ray.intersectBox(box, this.point)) distance = Math.min(distance, origin.distanceTo(this.point))
    }
    const ramp=this.rampBox
    if(ramp && !ramp.containsPoint(origin) && this.ray.intersectBox(ramp,this.point)){
      distance=Math.min(distance,origin.distanceTo(this.point))
    }
    return distance
  }

  // All fixed colliders are axis-aligned. Select the closest entry face.
  aim(camera: T.PerspectiveCamera) {
    camera.getWorldDirection(this.ray.direction)
    this.ray.origin.copy(camera.position)
    let nearest = Infinity, target = -1
    for (const box of this.solids) {
      const hit = this.ray.intersectBox(box, this.point)
      if (!hit) continue
      const d = camera.position.distanceToSquared(hit)
      if (d >= nearest) continue
      nearest = d
      target = directions.findIndex(({vector}) => vector.some((v,i) =>
        v !== 0 && Math.abs(hit.getComponent(i) - (v > 0 ? box.min : box.max).getComponent(i)) < .0001))
    }
    if(this.ramp && this.ray.intersectBox(this.rampBox!,this.point)){
      const hits=new T.Raycaster(this.ray.origin,this.ray.direction).intersectObject(this.ramp)
      if(hits[0] && hits[0].distance**2<nearest)return -1
    }
    return target
  }
}
