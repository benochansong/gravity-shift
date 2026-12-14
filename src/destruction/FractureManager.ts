import { Vector3 } from 'three'
import type { DestructibleObject as Node, Hit } from './DestructibleObject'
export type Piece = { node: Node; center: Vector3; size: Vector3; mass: number; whole: boolean; hit: Hit }
export class FractureManager {
  private pending: Piece[] = []
  get waiting() {
    return this.pending.length
  }
  reset() {
    this.pending.length = 0
  }
  next() {
    return this.pending.pop()
  }
  fracture(n: Node) {
    const hit = n.prior!
    // Split the longest remaining cell dimension. All fragments stay inside the old AABB.
    const cells = [{ center: n.center.clone(), size: n.size.clone(), mass: n.mass }]
    while (cells.length < n.pieces) {
      cells.sort((a, b) => a.mass - b.mass)
      const cell = cells.pop()!,
        s = cell.size
      const axis = s.x >= s.y && s.x >= s.z ? 0 : s.y >= s.z ? 1 : 2
      const length = s.getComponent(axis)
      const t = cells.length % 2 ? 0.47 : 0.53
      for (const sign of [-1, 1]) {
        const fraction = sign < 0 ? t : 1 - t
        const center = cell.center.clone(),
          size = s.clone()
        size.setComponent(axis, length * fraction)
        center.setComponent(axis, center.getComponent(axis) + sign * length * (1 - fraction) * 0.5)
        cells.push({ size, center, mass: cell.mass * fraction })
      }
    }
    for (const piece of cells) this.pending.push({ ...piece, node: n, hit, whole: false })
  }
}
