import type { Game } from '../core/Game'
import { GravityVolume } from './GravityVolume'
import { advancedConfig } from './AdvancedCombatConfig'
const cfg = advancedConfig.hole
export class BlackHoleSystem extends GravityVolume {
  mass = 0
  power = 0
  compressed = false
  constructor(g: Game) {
    super(g, 'hole')
  }
  cast() {
    if (this.running) {
      if (this.active && this.elapsed >= cfg.early) this.elapsed = this.spec.lifetime - cfg.burstTime
      return false
    }
    if (this.cooldown) return false
    const aim = this.g.fields!.targeting.aim('local', cfg.range, cfg.depth)
    if (!aim.valid || (this.g.battle && !this.g.battle.energy.pay('hole'))) return false
    this.center.copy(aim.point).addScaledVector(aim.normal, 1.5)
    if (!aim.surface && !aim.depth) {
      const up = this.g.player.up
      const gap = this.g.physics.collisions.cameraLimit(this.center, up.clone().negate(), 3.3)
      const lift = Math.min(3.3 - gap, this.g.physics.collisions.cameraLimit(this.center, up, 4) - 0.2)
      if (lift > 0) this.center.addScaledVector(up, lift)
    }
    this.focus.copy(this.center)
    this.mass = this.power = 0
    this.compressed = false
    this.begin()
    return true
  }
  advance() {
    return this.elapsed >= this.spec.lifetime - cfg.burstTime
      ? 3
      : this.elapsed >= cfg.horizon
        ? 2
        : this.elapsed >= cfg.opening
          ? 1
          : 0
  }
  measure() {
    this.mass = 0
    let near = 0
    for (const b of this.targets) {
      this.mass += b.mass
      if (this.focus.distanceToSquared(b.position) < (cfg.core + 1.5) ** 2) near++
    }
    if (this.phase === 2 && near >= 3) this.compressed = true
    this.power = Math.min(1, this.targets.size / 80 + this.mass / 3000)
  }
  protected release() {
    const bodies = this.g.physics.objects
      .map((o) => o.body)
      .filter(
        (b) =>
          b.mass &&
          b.world &&
          this.focus.distanceToSquared(b.position) <= cfg.burstRadius ** 2 &&
          this.accepts(b),
      )
    this.g.advanced!.take(bodies)
    this.eject(bodies, 0.65 + 0.35 * this.power)
  }
}
