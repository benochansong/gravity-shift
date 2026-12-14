import { binds } from '../input/Bindings'
import * as T from 'three'
import * as C from 'cannon-es'
import type { Game } from '../core/Game'
import type { PhysicsObject } from '../objects/PhysicsObject'
import { combatConfig as cfg, type Ability } from './CombatConfig'
import { TargetingSystem } from './TargetingSystem'
import { ImpactSystem } from './ImpactSystem'

export class AbilityManager {
  readonly target: TargetingSystem
  readonly impact: ImpactSystem
  readonly cooldown = { push: 0, pull: 0, throw: 0, wave: 0 }
  readonly direction = new T.Vector3()
  private force = new C.Vec3()
  private delta = new T.Vector3()
  private goal = new T.Vector3()
  private origin = new T.Vector3()
  private holdTime = 0
  held?: PhysicsObject
  charging = false
  chargeTime = 0
  affected = 0
  onCast?: (type: Ability, power: number, object?: PhysicsObject) => void
  constructor(private g: Game) {
    this.target = new TargetingSystem(g)
    this.impact = new ImpactSystem(g, this.target)
  }
  get charge() {
    return Math.min(
      1,
      Math.max(0, (this.chargeTime - cfg.wave.threshold) / (cfg.wave.charge - cfg.wave.threshold)),
    )
  }
  reset() {
    this.cancel()
    this.affected = this.holdTime = 0
    for (const k of Object.keys(this.cooldown) as Ability[]) this.cooldown[k] = 0
    this.impact.reset()
  }
  cancel() {
    this.charging = false
    this.chargeTime = 0
    this.drop()
  }
  private drop() {
    if (this.held) {
      this.cooldown.pull = cfg.pull.cooldown
      const m = this.g.enemies,
        e = m?.units.get(this.held.body)
      if (e && m) e.effects.lastPull = m.time + 1.35
    }
    this.held = undefined
  }
  action(code: string) {
    if (code === 'Drop') {
      this.drop()
      return
    }
    if (code === 'Cancel') {
      this.cancel()
      return
    }
    if (code === 'Pull' && !this.cooldown.pull && !this.held) {
      const t = this.target,
        o = t.aim()
      if (!o || t.blocked || !t.available(o) || !t.light(o) || this.g.advanced?.owns(o.body)) return
      this.charging = false
      this.chargeTime = this.holdTime = 0
      const e = this.g.enemies?.units.get(o.body)
      if (
        this.g.battle &&
        (this.g.battle.energy.value <= 0 || (e && e.effects.lastPull > this.g.enemies!.time))
      )
        return
      this.g.battle?.pull(o.body)
      this.g.campaign?.performed.add('pull')
      this.held = o
      o.body.wakeUp()
      this.impact.sources.delete(o.body)
      this.g.fields?.combos?.pull(o.body)
      this.g.advanced?.combos.move(o.body)
      this.g.destruction?.combat.reuse(o.body)
      this.onCast?.('pull', 1, o)
    }
    if (code === 'Attack') {
      if (this.held) {
        this.launch(this.held)
        return
      }
      if (!this.charging) {
        this.charging = true
        this.chargeTime = 0
      }
    }
    if ((code === 'Release' || code === 'ReleaseWave') && this.charging) {
      this.charging = false
      this.burst(
        (!binds.Wave || this.g.input.keys.has('Wave') || code === 'ReleaseWave') &&
          this.chargeTime >= cfg.wave.threshold &&
          (!this.g.campaign || this.g.campaign.has('wave'))
          ? 'wave'
          : 'push',
      )
      this.chargeTime = 0
    }
  }
  private burst(type: 'wave' | 'push') {
    if (this.cooldown[type]) return
    this.target.aim()
    const push = type === 'push',
      power = push ? 1 : this.charge
    if (this.g.battle && !this.g.battle.energy.pay(type, power)) return
    const range = push
      ? cfg.push.range * this.g.upgrades.range
      : T.MathUtils.lerp(cfg.wave.min, cfg.wave.range, power)
    this.g.boss?.burst(push, power, range)
    const hits = this.target.hits(range, cfg[type].targets, push)
    const source = this.impact.source(type)
    source.power = power
    this.direction.copy(this.target.direction)
    for (const { o, d } of hits) {
      const dir = this.delta.copy(o.body.position).sub(this.g.player.body.position).normalize()
      if (push) dir.lerp(this.direction, 0.84).normalize()
      const multiplier = this.g.enemies?.damage.direct(o.body, source, power) ?? 1
      if (!multiplier) continue
      const strength =
        multiplier *
        cfg[type].impulse *
        (push ? 1 : 0.33 + 0.67 * power) *
        (1 - (0.65 * d) / range) *
        (1 - this.target.resistance(o))
      this.force.set(dir.x * strength, dir.y * strength, dir.z * strength)
      o.body.applyImpulse(this.force)
      o.recover()
      this.impact.sources.set(o.body, source)
      this.g.fields?.combos?.attack(o.body, source, power)
      if (push) this.g.advanced?.combos.move(o.body)
      else this.g.advanced?.combos.wave(source)
    }
    if (!push)
      this.g.destruction?.blast(
        source,
        this.origin.copy(this.g.player.body.position),
        range,
        45 + power * 235,
      )
    this.affected = hits.length
    this.cooldown[type] = cfg[type].cooldown
    this.g.campaign?.performed.add(type)
    this.onCast?.(type, power)
  }
  private launch(o: PhysicsObject) {
    if (
      this.cooldown.throw ||
      !o.body.world ||
      !this.target.available(o) ||
      (this.g.battle && !this.g.battle.energy.pay('throw'))
    )
      return
    this.g.view.camera.getWorldDirection(this.direction)
    const v = o.body.velocity
    const speed = cfg.throw.speed * T.MathUtils.clamp(Math.pow(28 / o.body.mass, 0.22), 0.56, 1.42)
    const impulse = this.delta
      .copy(this.direction)
      .multiplyScalar(speed * (this.g.enemies?.suppressed ? 0.6 : 1))
      .addScaledVector(v, -0.72)
      .multiplyScalar(o.body.mass)
    this.force.set(impulse.x, impulse.y, impulse.z)
    o.body.applyImpulse(this.force)
    o.recover()
    const source = this.impact.source('throw')
    this.g.battle?.launch(o.body, source)
    this.impact.sources.set(o.body, source)
    this.g.fields?.combos?.attack(o.body, source, 1)
    this.drop()
    this.g.campaign?.session.add('throws')
    this.cooldown.throw = cfg.throw.cooldown
    this.g.campaign?.performed.add('throw')
    this.onCast?.('throw', 1, o)
  }
  step(dt: number) {
    for (const key of Object.keys(this.cooldown) as Ability[])
      this.cooldown[key] = Math.max(0, this.cooldown[key] - dt - 1e-12)
    if (this.charging) this.chargeTime = Math.min(cfg.wave.charge, this.chargeTime + dt + 1e-12)
    const o = this.held
    if (!o) return
    this.holdTime += dt
    const b = o.body,
      p = this.g.player.body
    const d = p.position.distanceTo(b.position)
    if (this.holdTime >= cfg.pull.duration || d > cfg.pull.range + 2 || !this.target.available(o)) {
      this.drop()
      return
    }
    this.g.view.camera.getWorldDirection(this.direction)
    const origin = this.origin.copy(p.position)
    const limit = this.g.physics.collisions.cameraLimit(origin, this.direction, 6)
    const r = b.boundingRadius
    const length = Math.min(cfg.pull.hold, limit - r)
    if (length < 1.35) {
      // Keep control through a turn into a nearby wall, without dragging through the player.
      this.direction.copy(b.position).sub(p.position).normalize()
      this.goal.copy(origin).addScaledVector(this.direction, Math.min(cfg.pull.hold, Math.max(r + 1, d)))
    } else this.goal.copy(origin).addScaledVector(this.direction, length)
    const k = 140 / (1 + b.mass / 55) / (1 + 0.035 * d)
    const desired = this.delta.copy(this.goal).sub(b.position).multiplyScalar(k)
    desired.addScaledVector(p.velocity, 2 * Math.sqrt(k)).addScaledVector(b.velocity, -2 * Math.sqrt(k))
    desired.sub(this.g.physics.world.gravity)
    if (d < r + 1.18)
      desired.addScaledVector(origin.copy(b.position).sub(p.position).normalize(), (r + 1.18 - d) * 350)
    desired.clampLength(0, 155).multiplyScalar(b.mass)
    this.force.set(desired.x, desired.y, desired.z)
    b.applyForce(this.force)
    b.angularVelocity.scale(0.93, b.angularVelocity)
  }
}
