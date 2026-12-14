import { Body, Vec3 } from 'cannon-es'
import { Vector3 } from 'three'
import { fieldConfig as cfg } from './GravityFieldConfig'
import type { GravityField } from './GravityField'

import type { GravityVolume } from '../advanced/GravityVolume'
import type { GravityAbilityCoordinator } from '../advanced/GravityAbilityCoordinator'
type Volume = GravityField | GravityVolume
export function priority(a: Volume, b: Volume) {
  return b.priority - a.priority || b.id - a.id
}

export class GravityResolver {
  private sorted: Body[] = []
  private candidates: Body[] = []
  private previous = new Map<Body, Volume>()
  private next = new Map<Body, Volume>()
  private gravity = new Map<Body, Vec3>()
  private defaults = new Map<Body, { damping: number; allowSleep: boolean }>()
  private value = new Vector3()
  private correction = new Vec3()
  onChange?: (b: Body, f?: Volume, old?: Volume) => void
  field(body: Body) {
    return this.previous.get(body)
  }
  effective(body: Body, world: Vec3) {
    return this.gravity.get(body) ?? world
  }
  private restore(body: Body) {
    const settings = this.defaults.get(body)
    if (settings) {
      body.linearDamping = settings.damping
      body.allowSleep = settings.allowSleep
    }
    this.defaults.delete(body)
    this.gravity.delete(body)
    body.wakeUp()
  }
  unregister(b: Body) {
    if (this.previous.has(b)) {
      this.previous.get(b)?.targets.delete(b)
      this.previous.delete(b)
      this.restore(b)
    }
    this.next.delete(b)
  }
  modifier?: (b: Body, f: Volume, factor: number) => number
  clear() {
    for (const b of this.previous.keys()) this.restore(b)
    this.previous.clear()
    this.next.clear()
    this.sorted.length = this.candidates.length = 0
  }

  // A shared X sweep prunes distant bodies. Each body receives at most one correction.
  solve(
    bodies: Body[],
    fields: GravityField[],
    world: Vec3,
    resistance: (b: Body) => number,
    held?: Body,
    advanced?: GravityAbilityCoordinator,
  ) {
    const special = advanced?.volume
    if (!fields.length && !this.previous.size && !special) return
    const sorted = this.sorted
    sorted.length = 0
    for (const body of bodies) if (body.type === Body.DYNAMIC) sorted.push(body)
    sorted.sort((a, b) => a.position.x - b.position.x)
    const volumes: Volume[] = special ? [...fields, special] : fields
    volumes.sort(priority)
    this.next.clear()
    for (const f of volumes) {
      f.targets.clear()
      if (!f.active) continue
      const high = 'accepts' in f ? f : undefined
      const r = f.radius + cfg.edgeTolerance
      if (high)
        for (const b of high.inherited) {
          if (f.targets.size >= f.spec.targets) break
          if (b.world && resistance(b) < 1 && high.accepts(b)) {
            this.next.set(b, f)
            f.targets.add(b)
          }
        }
      let lo = 0,
        hi = sorted.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (sorted[mid].position.x < f.center.x - r) lo = mid + 1
        else hi = mid
      }
      const candidates = this.candidates
      candidates.length = 0
      for (let i = lo; i < sorted.length; i++) {
        const b = sorted[i]
        if (b.position.x > f.center.x + r) break
        if (this.next.has(b) || resistance(b) >= 1) continue
        const radius = this.previous.get(b) === f ? r : f.radius
        if (f.center.distanceToSquared(b.position) > radius * radius) continue
        if (high ? !high.accepts(b) : b === held || advanced?.shield.has(b)) continue
        candidates.push(b)
      }
      if (candidates.length > f.spec.targets - f.targets.size)
        candidates.sort(
          (a, b) =>
            Number(b.id === f.owner) - Number(a.id === f.owner) ||
            Number(this.previous.get(b) === f) - Number(this.previous.get(a) === f) ||
            f.center.distanceToSquared(a.position) - f.center.distanceToSquared(b.position) ||
            a.id - b.id,
        )
      const slots = f.spec.targets - f.targets.size
      for (let j = 0; j < Math.min(candidates.length, slots); j++) {
        const b = candidates[j]
        this.next.set(b, f)
        f.targets.add(b)
      }
    }
    for (const [b, old] of this.previous)
      if (!this.next.has(b)) {
        this.restore(b)
        this.onChange?.(b, undefined, old)
      }
    for (const [b, f] of this.next) {
      const old = this.previous.get(b)
      let factor = Math.max(0, Math.min(1, resistance(b)))
      if (this.modifier) factor = this.modifier(b, f, factor)
      const target = f
        .acceleration(b, this.value)
        .lerp(world, factor)
        .clampLength(0, 'accepts' in f ? f.spec.acceleration : cfg.maxAcceleration)
      if (!Number.isFinite(target.lengthSq())) target.copy(world)
      let v = this.gravity.get(b)
      if (!v) {
        v = new Vec3()
        this.gravity.set(b, v)
        this.defaults.set(b, { damping: b.linearDamping, allowSleep: b.allowSleep })
      }
      if (old !== f || Math.abs(v.x - target.x) + Math.abs(v.y - target.y) + Math.abs(v.z - target.z) > 0.001)
        b.wakeUp()
      const settings = this.defaults.get(b)!
      b.linearDamping = f.kind === 'zero' ? 0 : settings.damping
      b.allowSleep = f.kind === 'zero' ? false : settings.allowSleep
      v.set(target.x, target.y, target.z)
      v.vsub(world, this.correction)
      this.correction.scale(b.mass, this.correction)
      b.force.vadd(this.correction, b.force)
      if (old !== f) this.onChange?.(b, f, old)
    }
    const swap = this.previous
    this.previous = this.next
    this.next = swap
    this.next.clear()
    sorted.length = this.candidates.length = 0
  }
}
