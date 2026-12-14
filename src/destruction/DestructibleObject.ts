import { Vector3 } from 'three'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { Source } from '../combat/ImpactSystem'
import { materials, type Material, type Role } from './DestructionConfig'
export type Hit = {
  id: string
  source?: Source
  direction: Vector3
  point: Vector3
  amount: number
  depth: number
  from?: number
}
export class DestructibleObject {
  readonly links = new Set<DestructibleObject>()
  readonly supports = new Set<DestructibleObject>()
  readonly events = new Set<string>()
  readonly spec
  readonly max
  readonly mass
  readonly anchored
  readonly support
  readonly protected
  hp: number
  prior?: Hit
  removed = false
  detached = false
  queued = false
  fixed!: ReturnType<PhysicsWorld['fixed']>
  constructor(
    readonly id: number,
    readonly name: string,
    readonly material: Material,
    readonly role: Role,
    readonly center: Vector3,
    readonly size: Vector3,
    readonly pieces: number,
    readonly building: string,
    parents: DestructibleObject[],
    scale = 1,
  ) {
    this.spec = materials[material]
    this.hp = this.max = Math.round(this.spec.hp * scale)
    this.mass = Math.max(3, Math.round(size.x * size.y * size.z * this.spec.density))
    this.protected = role === 'foundation' || role === 'anchor'
    this.support = ['column', 'beam', 'connector', 'generator'].includes(role)
    this.anchored = parents.length === 0
    for (const p of parents) {
      this.supports.add(p)
      this.links.add(p)
      p.links.add(this)
    }
  }
  get stage() {
    return this.removed ? 4 : Math.min(4, 4 - Math.ceil((this.hp * 4) / this.max))
  }
  attach(physics: PhysicsWorld) {
    this.fixed = physics.fixed(this.center, this.size)
    this.hp = this.max
    this.removed = this.detached = this.queued = false
    this.events.clear()
    this.prior = undefined
  }
  remove(physics: PhysicsWorld, detach: boolean) {
    this.removed = true
    this.detached = detach
    this.queued = false
    physics.collisions.remove(this.fixed.box)
    physics.world.removeBody(this.fixed.body)
  }
}
export function damage(n: DestructibleObject, hit: Hit) {
  if (
    n.protected ||
    n.removed ||
    n.hp <= 0 ||
    n.events.has(hit.id) ||
    !Number.isFinite(hit.amount) ||
    hit.amount <= 0
  )
    return false
  n.events.add(hit.id)
  const weakened = [...n.supports].some((p) => p.removed || p.stage >= 2)
  n.hp = Math.max(0, n.hp - Math.max(1, Math.round(hit.amount * (weakened ? 1.15 : 1))))
  n.prior = hit
  return true
}
