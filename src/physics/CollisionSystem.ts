import * as T from 'three'
import type { Body } from 'cannon-es'
import { directions } from '../config/GameConfig'

const radius = 0.43
export const offsets = [-0.5, 0, 0.5]
export const playerRadius = radius

export class CollisionSystem {
  bossLimit?: (origin: T.Vector3, direction: T.Vector3, distance: number) => number
  cameraDistance(origin: T.Vector3, direction: T.Vector3, distance: number) {
    const limit = this.cameraLimit(origin, direction, distance)
    return this.bossLimit?.(origin, direction, limit) ?? limit
  }
  readonly solids: T.Box3[] = []
  private cameraBoxes: T.Box3[] = []
  private ray = new T.Ray()
  private point = new T.Vector3()

  private ramp?: T.Mesh
  private rampBox?: T.Box3
  addRamp(mesh: T.Mesh) {
    mesh.updateMatrixWorld()
    this.ramp = mesh
    this.rampBox = new T.Box3().setFromObject(mesh).expandByScalar(0.18)
  }

  add(center: T.Vector3, size: T.Vector3) {
    const box = new T.Box3().setFromCenterAndSize(center, size)
    this.solids.push(box)
    this.cameraBoxes.push(box.clone().expandByScalar(0.19))
    return box
  }
  updateBox(box: T.Box3, center: T.Vector3, size: T.Vector3) {
    const index = this.solids.indexOf(box)
    if (index < 0) return
    box.setFromCenterAndSize(center, size)
    this.cameraBoxes[index].copy(box).expandByScalar(0.19)
  }

  remove(box: T.Box3) {
    const i = this.solids.indexOf(box)
    if (i < 0) return
    this.solids.splice(i, 1)
    this.cameraBoxes.splice(i, 1)
  }

  // Reorient the compound collider without embedding a cap in a nearby wall.
  resolveTurn(body: Body, up: T.Vector3) {
    const center = new T.Vector3().copy(body.position)
    const cap = new T.Vector3(),
      delta = new T.Vector3()
    for (let pass = 0; pass < 4; pass++) {
      for (const box of this.solids) {
        if (box.distanceToPoint(center) > 1) continue
        for (const offset of offsets) {
          cap.copy(center).addScaledVector(up, offset)
          box.clampPoint(cap, delta).sub(cap).negate()
          const length = delta.length()
          if (length >= radius) continue
          if (length < 1e-6) {
            box.clampPoint(center, delta).sub(center).negate().normalize()
            center.addScaledVector(delta, radius + Math.abs(offset) - box.distanceToPoint(center) + 0.001)
          } else center.addScaledVector(delta, (radius - length + 0.001) / length)
        }
      }
    }
    body.position.set(center.x, center.y, center.z)
    body.previousPosition.copy(body.position)
    body.aabbNeedsUpdate = true
  }

  cameraLimit(origin: T.Vector3, direction: T.Vector3, distance: number) {
    this.ray.set(origin, direction)
    for (const box of this.cameraBoxes) {
      if (this.ray.intersectBox(box, this.point)) distance = Math.min(distance, origin.distanceTo(this.point))
    }
    const ramp = this.rampBox
    if (ramp && !ramp.containsPoint(origin) && this.ray.intersectBox(ramp, this.point)) {
      distance = Math.min(distance, origin.distanceTo(this.point))
    }
    return distance
  }

  // Safety net for fast bodies whose centers cross a thin solid between two solver samples.
  sweep(body: Body) {
    if (body.velocity.lengthSquared() < 400) return
    const { origin, direction } = this.ray
    origin.copy(body.previousPosition)
    const distance = direction.copy(body.position).sub(origin).length()
    if (distance < 0.01) return
    direction.normalize()
    let nearest = distance
    const p = body.position
    const x0 = Math.min(origin.x, p.x),
      x1 = Math.max(origin.x, p.x),
      y0 = Math.min(origin.y, p.y),
      y1 = Math.max(origin.y, p.y),
      z0 = Math.min(origin.z, p.z),
      z1 = Math.max(origin.z, p.z)
    for (const box of this.solids) {
      if (
        box.min.x > x1 ||
        box.max.x < x0 ||
        box.min.y > y1 ||
        box.max.y < y0 ||
        box.min.z > z1 ||
        box.max.z < z0
      )
        continue
      if (box.containsPoint(origin) || !this.ray.intersectBox(box, this.point)) continue
      nearest = Math.min(nearest, this.point.distanceTo(origin))
    }
    if (nearest >= distance) return
    const safe = this.ray.at(Math.max(0, nearest - 0.01), this.point)
    body.position.set(safe.x, safe.y, safe.z)
    body.aabbNeedsUpdate = true
    body.velocity.scale(-0.15, body.velocity)
  }

  // Only axis-aligned surfaces are selectable. A slope may occlude them.
  aim(camera: T.PerspectiveCamera) {
    camera.getWorldDirection(this.ray.direction)
    this.ray.origin.copy(camera.position)
    let nearest = Infinity,
      target = -1
    for (const box of this.solids) {
      const hit = this.ray.intersectBox(box, this.point)
      if (!hit) continue
      const d = camera.position.distanceToSquared(hit)
      if (d >= nearest) continue
      nearest = d
      target = directions.findIndex(({ vector }) =>
        vector.some(
          (v, i) =>
            v !== 0 && Math.abs(hit.getComponent(i) - (v > 0 ? box.min : box.max).getComponent(i)) < 0.0001,
        ),
      )
    }
    if (this.ramp && this.ray.intersectBox(this.rampBox!, this.point)) {
      const hits = new T.Raycaster(this.ray.origin, this.ray.direction).intersectObject(this.ramp)
      if (hits[0] && hits[0].distance ** 2 < nearest) return -1
    }
    return target
  }
}
