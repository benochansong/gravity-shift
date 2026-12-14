import { Body, Vec3 } from 'cannon-es'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import type { Source } from '../combat/ImpactSystem'
import { advancedConfig as cfg } from './AdvancedCombatConfig'

export function launch(b: Body, velocity: Vector3, source: Source, g: Game) {
  const impulse = velocity.sub(b.velocity).multiplyScalar(b.mass)
  b.applyImpulse(new Vec3(impulse.x, impulse.y, impulse.z))
  g.combat!.abilities.impact.sources.set(b, source)
}

export abstract class GravityVolume {
  readonly targets = new Set<Body>()
  readonly inherited = new Set<Body>()
  readonly center = new Vector3()
  readonly focus = new Vector3()
  readonly up = new Vector3()
  readonly spec
  readonly id
  readonly owner
  readonly priority
  readonly radius
  private delta = new Vector3()
  private tangent = new Vector3()
  private velocity = new Vector3()
  source?: Source
  running = false
  elapsed = 0
  phase = 0
  cooldown = 0
  releases = 0
  constructor(
    protected g: Game,
    readonly kind: 'hole' | 'collapse',
  ) {
    this.spec =
      kind === 'hole'
        ? {
            ...cfg.hole,
            radius: cfg.hole.radius * (g.upgrades.hole ? 1.1 : 1),
            lifetime: cfg.hole.lifetime + (g.upgrades.hole >= 3 ? 2 : 0),
            cooldown: cfg.hole.cooldown * g.upgrades.holeCD,
          }
        : cfg.collapse
    this.id = this.priority = this.spec.priority
    this.radius = this.spec.radius
    this.owner = g.player.body.id
  }
  abstract advance(): number
  get active() {
    return this.running && this.phase < 3
  }
  get remaining() {
    return Math.max(0, this.spec.lifetime - this.elapsed)
  }
  begin() {
    this.running = true
    this.elapsed = this.phase = 0
    this.up.copy(this.g.player.up)
    if (this.kind === 'hole') this.g.campaign?.session.add('holes')
    this.source = this.g.combat!.abilities.impact.source(this.kind)
    this.source.expires += this.spec.lifetime
  }
  stop() {
    if (this.running) this.cooldown = this.spec.cooldown
    if (this.active && this.source) {
      const sources = this.g.combat!.abilities.impact.sources
      for (const [b, s] of sources) if (s === this.source) sources.delete(b)
    }
    this.running = false
    this.targets.clear()
    this.inherited.clear()
    this.source = undefined
  }
  reset() {
    this.stop()
    this.cooldown = this.releases = this.phase = this.elapsed = 0
  }
  tick(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt - 1e-12)
    if (!this.running) return
    this.elapsed += dt + 1e-12
    if (this.elapsed >= this.spec.lifetime) {
      this.stop()
      return
    }
    const previous = this.phase
    this.phase = this.advance()
    if (previous !== this.phase) {
      if (this.phase === 3) this.release()
      this.g.advanced!.transition(this)
    }
  }
  accepts(b: Body) {
    if (b.id === this.owner) return false
    const o = this.g.combat!.abilities.target.objects.get(b)
    if (o && this.g.combatLab!.units.get(o)?.respawn) return false
    const d = this.delta.copy(b.position).sub(this.focus).length()
    return (
      d < 0.01 || this.g.physics.collisions.cameraLimit(this.focus, this.delta.normalize(), d) >= d - 0.01
    )
  }
  acceleration(b: Body, out: Vector3) {
    const hole = this.kind === 'hole'
    if (!hole && this.phase < 2) return out.copy(this.up).multiplyScalar(this.phase === 0 ? 1 : 6)
    const radial = this.delta.copy(b.position).sub(this.focus)
    const r = radial.length()
    if (r < 1e-5) radial.set(1, 0, 0)
    else radial.divideScalar(r)
    const velocity = this.velocity.copy(b.velocity)
    const tangent = this.tangent.crossVectors(this.up, radial).normalize()
    const core = this.spec.core * (this.phase === 2 ? 0.78 : 1)
    const orbit = hole
      ? Math.min(cfg.hole.spin, Math.sqrt(this.spec.acceleration * Math.max(0, r)) * 0.62)
      : 1.8
    // Shell spring, radial damping and centripetal acceleration. Never divide by a tiny radius.
    const speed = velocity.dot(tangent)
    const inward = (r - core) * 9 + velocity.dot(radial) * 4 + (speed * speed) / Math.max(core, r)
    return out
      .copy(radial)
      .multiplyScalar(-inward)
      .addScaledVector(tangent, (orbit - speed) * 5)
      .addScaledVector(this.up, -velocity.dot(this.up) * 1.1)
      .clampLength(0, this.spec.acceleration * (this.phase === 0 ? 0.2 : 1))
  }
  protected abstract release(): void
  protected eject(bodies: Body[], power: number) {
    const root = this.source?.id
    const source = (this.source = this.g.combat!.abilities.impact.source(
      this.kind === 'hole' ? 'burst' : 'collapse',
    ))
    source.root = root
    this.releases++
    if (this.kind === 'collapse') this.g.campaign?.session.singularity(this.focus, source)
    for (const b of bodies) {
      const v = this.delta.copy(b.position).sub(this.focus)
      if (v.lengthSq() < 1e-6) v.copy(this.up)
      const resist = this.g.fields!.resistanceOf(b)
      if (resist >= 1) continue
      v.normalize()
        .addScaledVector(this.up, 0.18)
        .normalize()
        .multiplyScalar(this.spec.speed * power * (1 - resist))
      launch(b, v, source, this.g)
    }
    this.targets.clear()
    this.inherited.clear()
  }
}
