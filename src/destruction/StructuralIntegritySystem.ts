import type { DestructibleObject as Node } from './DestructibleObject'

// Undirected rigid joints. Recompute only components adjacent to the cut, once per cut.
export class StructuralSupportGraph {
  checks = 0
  disconnected(cut: Node) {
    this.checks++
    const visited = new Set<Node>(),
      out: Node[] = []
    for (const start of cut.links) {
      if (start.removed || start.queued || visited.has(start)) continue
      const component = [start]
      visited.add(start)
      let stable = false
      for (const n of component) {
        if (n.anchored) stable = true
        for (const next of n.links) {
          if (next.removed || next.queued || visited.has(next)) continue
          visited.add(next)
          component.push(next)
        }
      }
      if (!stable) out.push(...component)
    }
    return out
  }
}

export class StructuralIntegritySystem {
  readonly graph = new StructuralSupportGraph()
  private pending: { node: Node; at: number }[] = []
  private step = 0
  get waiting() {
    return this.pending.length
  }
  cut(n: Node) {
    const free = this.graph.disconnected(n).filter((p) => p.hp > 0)
    for (const [i, part] of free.entries()) {
      part.queued = true
      part.prior = n.prior
      this.pending.push({ node: part, at: this.step + (free.length >= 6 ? 30 + Math.floor(i / 3) * 6 : 0) })
    }
    return free.length
  }
  drain(limit: number, detach: (n: Node) => void) {
    this.step++
    for (let i = 0; i < this.pending.length && limit > 0; ) {
      const { node, at } = this.pending[i]
      if (node.removed) {
        this.pending.splice(i, 1)
        continue
      }
      if (at > this.step) {
        i++
        continue
      }
      this.pending.splice(i, 1)
      detach(node)
      limit--
    }
  }
  reset() {
    this.step = this.graph.checks = 0
    this.pending.length = 0
  }
}
