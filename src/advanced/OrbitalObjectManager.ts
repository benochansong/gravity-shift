import { Quaternion, Vector3 } from 'three'
import { Body, Vec3 } from 'cannon-es'
import type { Game } from '../core/Game'
import { advancedConfig } from './AdvancedCombatConfig'
const cfg = advancedConfig.shield
const up = new Vector3(0, 1, 0)

export class OrbitalObjectManager {
  readonly slots = new Map<Body, number>()
  readonly axis = new Quaternion()
  private target = new Quaternion()
  private center = new Vector3()
  private radial = new Vector3()
  private delta = new Vector3()
  private normal = new Vector3()
  private force = new Vec3()
  private angle = 0
  constructor(protected g: Game) {}
  has(b: Body) {
    return this.slots.has(b)
  }
  collect() {
    const { player, combat, apocalypseLab: lab, physics } = this.g
    const { target, held } = combat!.abilities
    const p = player.body.position
    const candidates = physics.objects
      .filter(
        (o) =>
          o.body.world &&
          o !== held &&
          !lab!.units.has(o) &&
          !this.g.enemies?.units.has(o.body) &&
          !lab!.orbs.includes(o) &&
          (this.g.destruction?.debris.metal(o.body) ?? true) &&
          o.body.mass > 0 &&
          o.body.mass <= cfg.maxMass &&
          o.body.position.distanceTo(p) <= cfg.range &&
          !this.g.advanced?.owns(o.body) &&
          target.resistance(o) < 1 &&
          target.clear(o),
      )
      .sort((a, b) => {
        const fragments = this.g.destruction?.debris.fragments
        const priority = (body: Body) => Number(fragments?.get(body)?.node.role === 'wall')
        return (
          priority(b.body) - priority(a.body) ||
          a.body.position.distanceSquared(p) - b.body.position.distanceSquared(p)
        )
      })
    let mass = 0
    this.axis.setFromUnitVectors(up, player.up)
    this.angle = 0
    const order = new Map<Body, number>()
    for (const { body: b } of candidates) {
      if (mass + b.mass > cfg.total) continue
      mass += b.mass
      this.delta.copy(b.position).sub(p).applyQuaternion(this.axis.clone().invert())
      order.set(b, Math.atan2(this.delta.z, this.delta.x))
      if (order.size === this.g.upgrades.slots) break
    }
    const sorted = [...order].sort((a, b) => a[1] - b[1])
    // Keep circular ordering to avoid pulling objects through the player.
    this.angle =
      sorted.reduce((sum, [, angle], i) => sum + angle - (i * Math.PI * 2) / sorted.length, 0) /
      Math.max(1, sorted.length)
    sorted.forEach(([body], i) => this.slots.set(body, (i * Math.PI * 2) / sorted.length))
  }
  orbit(dt: number, charge: number) {
    const { physics, player } = this.g,
      p = player.body
    this.center.copy(p.position)
    this.axis.rotateTowards(this.target.setFromUnitVectors(up, player.up), dt * 6)
    const omega = ((cfg.degrees * Math.PI) / 180) * (1 + 0.8 * charge)
    this.angle += dt * omega
    for (const [b, offset] of this.slots) {
      const a = this.angle + offset
      const radial = this.radial.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(this.axis)
      const limit = physics.collisions.cameraLimit(this.center, radial, cfg.radius + b.boundingRadius)
      const r = Math.min(cfg.radius, limit - b.boundingRadius)
      const normal = this.normal.copy(b.position).sub(this.center)
      const d = normal.length()
      if (d > cfg.range + 2 || r < 1.25 || !b.world) {
        this.slots.delete(b)
        continue
      }
      normal.normalize()
      const k = 138 * (1 - 0.55 * this.g.fields!.resistanceOf(b))
      const drag = 2 * Math.sqrt(k)
      const delta = this.delta
        .copy(this.center)
        .addScaledVector(radial, r)
        .sub(b.position)
        .multiplyScalar(k)
        .addScaledVector(p.velocity, drag)
        .addScaledVector(b.velocity, -drag)
        .addScaledVector(radial, -omega * omega * r)
        .addScaledVector(
          radial.set(-Math.sin(a), 0, Math.cos(a)).applyQuaternion(this.axis),
          omega * r * drag,
        )
      if (d < 1.15 + b.boundingRadius) delta.addScaledVector(normal, (1.15 + b.boundingRadius - d) * 420)
      delta.clampLength(0, 290).sub(physics.world.gravity).multiplyScalar(b.mass)
      this.force.set(delta.x, delta.y, delta.z)
      b.applyForce(this.force)
    }
  }
}
