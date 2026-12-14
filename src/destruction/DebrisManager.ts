import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { DestructibleObject as Node } from './DestructibleObject'
import { FractureManager, type Piece } from './FractureManager'
import { DebrisPool, DebrisPhysics, release } from './DebrisPhysics'
import { cfg } from './DestructionConfig'

export type Fragment = Piece & {
  o: PhysicsObject
  kind: 'LIGHT' | 'MEDIUM' | 'HEAVY' | 'SPECIAL'
  zero: boolean
  captured: boolean
  upward: boolean
  created: number
}
export class DebrisManager {
  readonly fragments = new Map<Body, Fragment>()
  readonly pool = new DebrisPool()
  readonly fracture = new FractureManager()
  private physics = new DebrisPhysics()
  private quality = document.getElementById('quality') as HTMLSelectElement
  discarded = 0
  constructor(private g: Game) {}
  get limit() {
    return cfg.limits[this.quality.selectedIndex]
  }
  metal(b: Body) {
    return this.fragments.get(b)?.node.spec.metal ?? true
  }
  // Never reclaim a deck, a nearby foothold or any controlled fragment.
  private reclaim(force = false) {
    const g = this.g
    for (const [b, f] of this.fragments) {
      if (
        f.whole ||
        (!force && b.sleepState !== 2) ||
        b.position.distanceTo(g.player.body.position) < 4 ||
        g.advanced!.owns(b) ||
        g.combat!.abilities.held === f.o ||
        g.physics.gravity.resolver.field(b)
      )
        continue
      g.physics.world.removeBody(b)
      g.physics.objects.splice(g.physics.objects.indexOf(f.o), 1)
      this.fragments.delete(b)
      this.pool.recycle(f.o)
      return true
    }
    return false
  }
  detach(n: Node) {
    if (this.fragments.size >= this.limit) this.reclaim(true)
    this.spawn({ node: n, center: n.center, size: n.size, mass: n.mass, hit: n.prior!, whole: true })
  }
  drain(reserved: number) {
    const limit = this.limit
    for (let i = 0; i < cfg.spawn && this.fragments.size > limit; i++) if (!this.reclaim(true)) break
    for (let i = 0; i < cfg.spawn && this.fracture.waiting; i++) {
      const p = this.fracture.next()!
      if (this.fragments.size >= limit - reserved || this.physics.overlapsPlayer(p, this.g.player.body)) {
        this.discarded++
        continue
      }
      this.spawn(p)
    }
  }
  private spawn(p: Piece) {
    const g = this.g
    if (this.fragments.size >= this.limit) {
      this.discarded++
      return
    }
    const o = this.pool.acquire(p),
      b = o.body
    o.bounds = g.city!.bounds
    release(p, o)
    g.physics.world.addBody(b)
    g.physics.objects.push(o)
    const a = g.combat!.abilities
    a.target.objects.set(b, o)
    g.fields!.register(b, p.node.spec.resistance)
    const source = p.hit.source
    if (source && a.impact.valid(source)) a.impact.sources.set(b, source)
    const kind =
      p.node.material === 'alloy' ? 'SPECIAL' : p.mass < 20 ? 'LIGHT' : p.mass < 80 ? 'MEDIUM' : 'HEAVY'
    const zero = g.fields!.fields.some(
      (f) => f.kind === 'zero' && f.center.distanceToSquared(p.center) <= f.radius ** 2,
    )
    this.fragments.set(b, {
      ...p,
      o,
      kind,
      zero,
      captured: false,
      upward: g.physics.gravity.index === 1,
      created: g.fields!.combos!.time,
    })
  }
  reset() {
    const { physics } = this.g
    for (const [b, { o }] of this.fragments) {
      physics.world.removeBody(b)
      const i = physics.objects.indexOf(o)
      if (i >= 0) physics.objects.splice(i, 1)
      this.pool.recycle(o)
    }
    this.fragments.clear()
    this.fracture.reset()
    this.discarded = 0
  }
}
