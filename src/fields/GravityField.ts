import type { Body } from 'cannon-es'
import { Vector3 } from 'three'
import { fieldConfig as cfg, radiusFor, type FieldKind } from './GravityFieldConfig'

export class GravityField {
  readonly shape = 'sphere'
  readonly center: Vector3
  readonly direction: Vector3
  readonly targets = new Set<Body>()
  readonly radius: number
  readonly strength: number
  readonly priority: number
  readonly spec
  remaining: number
  active = true
  constructor(
    readonly id: number,
    readonly kind: FieldKind,
    center: Vector3,
    direction: Vector3,
    readonly owner: number,
    readonly power = 1,
    readonly hostile = false,
    radius?: number,
    lifetime?: number,
    environment?: { priority: number; strength: number },
  ) {
    this.spec = cfg[kind]
    this.center = center.clone()
    this.direction = direction.clone().normalize()
    this.priority = environment?.priority ?? (hostile ? 90 : this.spec.priority)
    this.radius = radius ?? radiusFor(kind, power)
    this.strength = environment?.strength ?? this.spec.strength * (kind === 'crush' ? 0.32 + 0.68 * power : 1)
    this.remaining = lifetime ?? this.spec.lifetime
  }
  get radial() {
    return this.kind === 'crush' && !this.direction.lengthSq()
  }
  acceleration(body: Body, out: Vector3) {
    if (!this.radial) return out.copy(this.direction).multiplyScalar(this.strength)
    out.copy(this.center).sub(body.position)
    const distance = out.length()
    // Soften the core and damp inward motion only. Contacts keep solids separated.
    if (distance < 1e-6) return out.setScalar(0)
    out.divideScalar(distance)
    const inward = Math.max(0, out.dot(body.velocity))
    const falloff = 1 - 0.25 * Math.min(1, distance / this.radius)
    const force = this.strength * falloff * Math.min(1, distance / 1.5)
    return out.multiplyScalar(Math.max(0, force - inward * 1.5))
  }
  end() {
    this.active = false
    this.targets.clear()
  }
}
