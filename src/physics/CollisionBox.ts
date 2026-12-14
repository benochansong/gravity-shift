import { Box, ConvexPolyhedron, Transform, Vec3, type Quaternion } from 'cannon-es'

// Keep cannon's face selection, clipping, contact generation and solver. Only the
// separating-axis test for two known boxes has a cheaper, analytic support function.
class Projection {
  readonly origin = new Vec3()
  private local = new Vec3()
  private pos!: Vec3
  private rot!: Quaternion
  private corner!: Vec3
  min = 0
  max = 0

  prepare(hull: ConvexPolyhedron, pos: Vec3, q: Quaternion) {
    this.pos = pos
    this.rot = q
    this.corner = hull.vertices[0]
    this.origin.setZero()
    Transform.pointToLocalFrame(pos, q, this.origin, this.origin)
  }

  project(axis: Vec3) {
    const d = Transform.vectorToLocalFrame(this.pos, this.rot, axis, this.local)
    const h = this.corner
    // A box has all eight sign combinations of the same three half lengths.
    const r = Math.abs(h.x * d.x) + Math.abs(h.y * d.y) + Math.abs(h.z * d.z)
    const offset = this.origin.dot(d)
    this.min = -r - offset
    this.max = r - offset
  }
}

// Scratch data is used only inside a synchronous axis search, with no callbacks.
const a = new Projection(),
  b = new Projection()
const axis = new Vec3(),
  edge = new Vec3(),
  cross = new Vec3(),
  delta = new Vec3()
const edges = [new Vec3(), new Vec3(), new Vec3()]

function overlap(n: Vec3) {
  a.project(n)
  b.project(n)
  return Math.min(a.max - b.min, b.max - a.min)
}

const separate: ConvexPolyhedron['findSeparatingAxis'] = function (
  this: ConvexPolyhedron,
  other,
  pa,
  qa,
  pb,
  qb,
  target,
  facesA,
  facesB,
) {
  if (other.findSeparatingAxis !== separate || facesA || facesB)
    return ConvexPolyhedron.prototype.findSeparatingAxis.call(
      this,
      other,
      pa,
      qa,
      pb,
      qb,
      target,
      facesA,
      facesB,
    )
  a.prepare(this, pa, qa)
  b.prepare(other, pb, qb)
  let best = Infinity
  for (let i = 0; i < 6; i++) {
    if (i < 3) qa.vmult(this.uniqueAxes![i], axis)
    else qb.vmult(other.uniqueAxes![i - 3], axis)
    const d = overlap(axis)
    if (d < 0) return false
    if (d < best) {
      best = d
      target.copy(axis)
    }
  }
  for (let i = 0; i < 3; i++) qb.vmult(other.uniqueEdges[i], edges[i])
  for (let i = 0; i < 3; i++) {
    qa.vmult(this.uniqueEdges[i], edge)
    for (const v of edges) {
      edge.cross(v, cross)
      if (cross.almostZero()) continue
      cross.normalize()
      const d = overlap(cross)
      if (d < 0) return false
      if (d < best) {
        best = d
        target.copy(cross)
      }
    }
  }
  pb.vsub(pa, delta)
  if (delta.dot(target) > 0) target.negate(target)
  return true
}

export function collisionBox(halfExtents: Vec3) {
  const box = new Box(halfExtents)
  const hull = box.convexPolyhedronRepresentation
  // Opposite edges define the same separating axis. Keep first occurrence for tie breaking.
  const directions = hull.uniqueEdges.filter(
    (v, i, all) => all.findIndex((w) => Math.abs(w.dot(v)) > 0.999999) === i,
  )
  if (directions.length === 3 && hull.uniqueAxes?.length === 3) {
    hull.uniqueEdges = directions
    hull.findSeparatingAxis = separate
  }
  return box
}
