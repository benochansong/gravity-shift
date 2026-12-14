import { Vector3 } from 'three'
import { OrbitalObjectManager } from './OrbitalObjectManager'
import { launch } from './GravityVolume'
import { advancedConfig } from './AdvancedCombatConfig'
const cfg = advancedConfig.shield

export class GravityShieldSystem extends OrbitalObjectManager {
  remaining = 0
  cooldown = 0
  blocks = 0
  lost = 0
  hold = -1
  get active() {
    return this.remaining > 0
  }
  get charge() {
    return Math.max(0, Math.min(1, this.hold / cfg.charge))
  }
  press() {
    if (this.active) {
      this.hold = 0
      return false
    }
    if (this.cooldown) return false
    this.collect()
    if (!this.slots.size) return false
    if (this.g.battle && !this.g.battle.energy.pay('shield')) {
      this.slots.clear()
      return false
    }
    this.g.battle?.shield()
    this.remaining = cfg.lifetime + this.g.upgrades.shield
    this.g.advanced!.combos.arm()
    this.g.advanced!.audio.play('shield')
    this.g.presentation?.cue('shield', undefined, 3)
    return true
  }
  release() {
    if (this.hold < 0 || !this.active) return
    const fired =
      this.charge >= 1 && this.slots.size > 0 && (!this.g.battle || this.g.battle.energy.pay('volley'))
    if (fired) {
      this.g.presentation?.cue('volley', undefined, 5)
      this.volley()
    }
    this.stop(fired)
  }
  private volley() {
    const { view, combat, advanced } = this.g
    const src = combat!.abilities.impact.source('shield')
    const forward = view.camera.getWorldDirection(new Vector3())
    const right = new Vector3(1, 0, 0).applyQuaternion(view.camera.quaternion)
    const lateral = (b: import('cannon-es').Body) => right.dot(b.position)
    const sorted = [...this.slots.keys()].sort((a, b) => lateral(a) - lateral(b))
    sorted.forEach((b, i) => {
      const speed = cfg.speed * Math.min(1, (25 / b.mass) ** 0.18)
      const v = forward
        .clone()
        .addScaledVector(right, (i - (sorted.length - 1) / 2) * 0.09)
        .normalize()
        .multiplyScalar(speed)
      launch(b, v, src, this.g)
    })
    if (sorted.length) {
      this.g.campaign?.session.volley(src.id)
      this.g.battle?.mark('volley', 0, src.id, src)
      advanced!.combos.fired(src)
      this.g.destruction?.combat.volley(src, sorted)
      advanced!.audio.play('volley')
      advanced!.effects.flash(this.g.player.model.position, 0x71ffff, 5)
    }
  }
  stop(fired = false) {
    if (this.active) {
      this.cooldown = cfg.cooldown
      if (!fired) this.g.advanced!.effects.flash(this.g.player.model.position, 0x32f9e8, 3)
    }
    this.slots.clear()
    this.remaining = 0
    this.hold = -1
  }
  reset() {
    this.stop()
    this.cooldown = this.blocks = this.lost = 0
  }
  tick(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt - 1e-12)
    if (!this.active) return
    if (!this.slots.size || this.remaining <= dt + 1e-9) {
      this.stop()
      return
    }
    this.remaining -= dt
    if (this.hold >= 0) this.hold += dt + 1e-12
    this.orbit(dt, this.charge)
  }
  contacts() {
    if (!this.active) return
    const { physics, apocalypseLab: lab, advanced, combat } = this.g
    for (const c of physics.world.contacts) {
      if (!c.enabled) continue
      const b = this.has(c.bi) ? c.bi : this.has(c.bj) ? c.bj : null
      if (!b) continue
      const other = b === c.bi ? c.bj : c.bi
      if (this.has(other) || other === this.g.player.body) continue
      if (this.g.enemies?.combat.thrown.delete(other)) {
        this.blocks++
        this.g.battle?.defense(true)
        other.velocity.scale(0.16, other.velocity)
        advanced!.audio.play('block')
      }
      if (lab!.incoming.delete(other)) {
        this.blocks++
        combat!.abilities.impact.score += advancedConfig.blockScore
        advanced!.effects.flash(new Vector3().copy(b.position), 0x6cffff, 2)
        combat!.fx.hit(new Vector3().copy(b.position), 2, 1)
        advanced!.audio.play('block')
      }
      if (other.mass && combat!.abilities.impact.normalSpeed(c.bi, c.bj, c.ni) > cfg.breakSpeed) {
        this.slots.delete(b)
        this.lost++
      }
    }
    if (!this.slots.size) this.stop()
  }
}
