import { Vector3 as V } from 'three'
import type { Game } from '../core/Game'
import type { EnemyBase } from './EnemyBase'
export type Waypoint = {
  point: V
  normal: V
  structure: number
  cost: number
  risk: number
  open: boolean
  links: number[]
  kind: 'floor' | 'ceiling' | 'wall' | 'platform' | 'jump' | 'switch' | 'air' | 'detour'
}
type Node = Waypoint & { index: number; x: number; z: number }
const spacing = 2.5
// One face grid per gravity and body clearance. Navigation only samples live collider surfaces.
export class GravityNavigationGraph {
  revision = 0
  searches = 0
  private cache = new Map<string, Map<number, Node[]>>()
  constructor(private g: Game) {}
  invalidate() {
    this.revision++
    this.cache.clear()
  }
  route(e: EnemyBase, risks: V[]) {
    this.searches++
    const normal = e.up.clone()
    const axis = [0, 1, 2].find((i) => Math.abs(normal.getComponent(i)) > 0.999)
    if (axis === undefined) return []
    const a = (axis + 1) % 3,
      b = (axis + 2) % 3,
      sign = normal.getComponent(axis)
    const r = e.radius > 1.2 ? 1.5 : 1.07
    const key = axis + ':' + sign + ':' + r
    if (!this.cache.has(key)) this.cache.set(key, new Map())
    const grid = this.cache.get(key)!,
      solids = this.g.physics.collisions.solids
    const sample = (x: number, z: number) => {
      const i = (x + 50) * 101 + z
      if (grid.has(i)) return grid.get(i)!
      const nodes: Node[] = []
      grid.set(i, nodes)
      for (const box of solids) {
        const p = new V().setComponent(a, x * spacing).setComponent(b, z * spacing)
        const plane = (sign > 0 ? box.max : box.min).getComponent(axis)
        p.setComponent(axis, plane)
        if (!box.containsPoint(p)) continue
        p.addScaledVector(normal, r + 0.02)
        if (
          Math.abs(p.x) > 29 ||
          Math.abs(p.z) > 29 ||
          p.y < 0 ||
          p.y > 27 ||
          solids.some((s) => s !== box && s.distanceToPoint(p) < r)
        )
          continue
        const structure = this.g.city!.nodes.find((n) => n.fixed.box === box)?.id ?? 0
        nodes.push({
          x,
          z,
          index: i * 100 + nodes.length,
          point: p,
          normal,
          structure,
          open: true,
          links: [],
          cost: spacing,
          risk: 0,
          kind: structure ? 'platform' : axis === 1 ? (sign > 0 ? 'floor' : 'ceiling') : 'wall',
        })
      }
      return nodes
    }
    const near = (p: V) => [Math.round(p.getComponent(a) / spacing), Math.round(p.getComponent(b) / spacing)]
    const [x, z] = near(e.pos)
    const starts: Node[] = []
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) starts.push(...sample(x + i, z + j))
    let best = starts.sort((u, v) => u.point.distanceToSquared(e.pos) - v.point.distanceToSquared(e.pos))[0]
    if (!best || best.point.distanceTo(e.pos) > 4) return []
    const costs = new Map([[best, 0]]),
      parents = new Map<Node, Node>()
    const queue = [{ node: best, f: 0 }]
    for (let iter = 0; queue.length && iter < 340; iter++) {
      queue.sort((u, v) => v.f - u.f)
      const cur = queue.pop()!.node
      if (cur.point.distanceToSquared(e.goal) < best.point.distanceToSquared(e.goal)) best = cur
      if (best.point.distanceTo(e.goal) < 2) break
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        for (const next of sample(cur.x + dx, cur.z + dz)) {
          const rise = (next.point.getComponent(axis) - cur.point.getComponent(axis)) * sign
          if (rise > 2.2 || rise < -6) continue
          if (!cur.links.includes(next.index)) cur.links.push(next.index)
          next.risk = risks.some((p) => p.distanceToSquared(next.point) < 12) ? 8 : 0
          const cost = costs.get(cur)! + next.cost + Math.abs(rise) + next.risk
          if (cost >= (costs.get(next) ?? Infinity)) continue
          costs.set(next, cost)
          parents.set(next, cur)
          queue.push({ node: next, f: cost + next.point.distanceTo(e.goal) })
        }
      }
    }
    const path: Waypoint[] = []
    while (parents.has(best)) {
      const prev = parents.get(best)!
      const jump = best.point.clone().sub(prev.point).dot(normal) > 0.4
      path.unshift({ ...best, kind: jump ? 'jump' : best.risk ? 'detour' : best.kind })
      best = prev
    }
    return path
  }
  air(e: EnemyBase, kind: 'air' | 'switch'): Waypoint[] {
    return [
      {
        point: e.goal.clone(),
        normal: e.up.clone(),
        structure: 0,
        open: true,
        cost: e.pos.distanceTo(e.goal),
        risk: 0,
        kind,
        links: [],
      },
    ]
  }
}
