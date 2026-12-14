import * as T from 'three'
import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { DestructionCity } from '../levels/DestructionCity'
import type { GravityField } from '../fields/GravityField'
import type { Source } from '../combat/ImpactSystem'
import { config } from '../config/GameConfig'
import { DestructibleObject as Node, damage, type Hit } from './DestructibleObject'
import { StructuralIntegritySystem } from './StructuralIntegritySystem'
import { BuildingCollapseSystem } from './BuildingCollapseSystem'
import { DebrisManager } from './DebrisManager'
import { EnvironmentalHazardSystem, type EnvironmentChanged } from './EnvironmentalHazardSystem'
import { EnvironmentCombatSystem } from './EnvironmentCombatSystem'
import { DestructionEscape } from './DestructionEscape'
import { DestructionEffects } from './DestructionEffects'
import { cfg } from './DestructionConfig'

export class DestructionSystem {
  readonly fixed = new Map<Body, Node>()
  readonly integrity = new StructuralIntegritySystem()
  readonly collapse = new BuildingCollapseSystem()
  readonly debris
  readonly effects
  readonly escape
  combat
  hazard
  private broken: Node[] = []
  private touching = new Set<number>()
  best = 0
  private stepId = 0
  private start = 0
  milliseconds = 0
  collisions = 0
  constructor(
    readonly g: Game,
    readonly city: DestructionCity,
  ) {
    try {
      this.best = Number(localStorage.getItem('gravity-shift.destruction.environment')) || 0
    } catch {}
    for (const n of city.nodes) this.fixed.set(n.fixed.body, n)
    this.debris = new DebrisManager(g)
    this.hazard = new EnvironmentalHazardSystem(g)
    this.combat = new EnvironmentCombatSystem(g)
    this.escape = new DestructionEscape(g)
    this.effects = new DestructionEffects(this)
  }
  hit(n: Node, hit: Hit) {
    const before = n.hp
    if (!this.g.combat!.left || !damage(n, hit)) return
    this.g.battle?.structure(n, hit, before - n.hp)
    this.effects.hit(n, hit.point, false)
    if (n.hp === 0) {
      this.g.presentation?.hit(hit.point, 4, n.material)
      this.broken.push(n)
    } else {
      this.collapse.progress(n, 0)
      if (n.stage === 3 && n.support) this.hazard.warn(n.name + ' · 붕괴 임박')
    }
  }
  blast(source: Source, center: T.Vector3, radius: number, force: number) {
    const point = new T.Vector3()
    for (const n of this.fixed.values()) {
      if (n.protected || n.hp <= 0) continue
      n.fixed.box.clampPoint(center, point)
      const d = point.distanceTo(center)
      if (d > radius) continue
      const direction = n.center.clone().sub(center).normalize()
      // Structural decks resist a direct pulse, but lose their supports underneath.
      const deck = n.role === 'floor' || n.role === 'ceiling' || n.role === 'bridge'
      const attenuation =
        (1 - (0.68 * d) / radius) *
        (1 - 0.55 * n.spec.resistance) *
        (source.ability === 'collapse' && deck
          ? 0.18
          : this.g.battle && source.ability === 'burst' && n.role === 'platform' && n.supports.size
            ? 0.15
            : 1)
      this.hit(n, {
        id: 'area-' + source.id,
        source,
        point: point.clone(),
        direction,
        amount: force * attenuation,
        depth: 0,
      })
    }
  }
  field(f: GravityField) {
    if (f.kind === 'crush')
      this.blast(this.combat.impact.source('crush'), f.center, f.radius, 65 + f.power * 510)
  }
  private changed(n: Node, change: EnvironmentChanged['change']) {
    const detail: EnvironmentChanged = {
      id: n.id,
      center: n.center.clone(),
      size: n.size.clone(),
      change,
      cause: n.prior?.source?.ability ?? 'environment',
    }
    window.dispatchEvent(new CustomEvent('EnvironmentChanged', { detail }))
  }
  private remove(n: Node, detach: boolean) {
    const { g } = this
    this.fixed.delete(n.fixed.body)
    this.g.target = -1
    n.remove(g.physics, detach)
    const freed = detach ? 0 : this.integrity.cut(n)
    const chain = n.prior!.depth > 0 && n.prior!.from !== undefined && !!freed
    const large = this.collapse.progress(n, chain ? 2 : detach ? 1 : 0)
    this.combat.remove(n, large, chain)
    if (detach) this.debris.detach(n)
    else this.debris.fracture.fracture(n)
    if (freed) this.hazard.warn('지지점 손실 · ' + freed + '개 분리')
    if (n.role === 'floor') this.hazard.warn('바닥 개방 · 추락 주의')
    if (n.role === 'generator') {
      this.g.advanced!.effects.flash(n.center, 0xb796ff, 8)
      this.hazard.warn('중력 코어 방출')
      for (const o of [g.player, ...g.physics.objects]) {
        const impulse = new T.Vector3().copy(o.body.position).sub(n.center)
        const d = impulse.length()
        if (!o.body.mass || d > 8) continue
        impulse.normalize().multiplyScalar((8 - d) * 1.4)
        o.body.velocity.x += impulse.x
        o.body.velocity.y += impulse.y
        o.body.velocity.z += impulse.z
        o.body.wakeUp()
        window.dispatchEvent(
          new CustomEvent('EnvironmentalDamageEvent', {
            detail: {
              structure: n.id,
              target: o.body.id,
              speed: impulse.length(),
              mass: n.mass,
              energy: true,
            },
          }),
        )
      }
    }
    this.effects.hit(n, n.center, true)
    this.changed(n, detach ? 'detach' : 'fracture')
  }
  begin() {
    this.start = performance.now()
    this.stepId++
    this.escape.step()
    this.collapse.tick(config.step)
  }
  flush() {
    // Apply cuts only outside the solver. Rebuild targeting and camera surfaces in the same tick.
    for (const n of this.broken) if (!n.removed) this.remove(n, false)
    this.broken.length = 0
    this.integrity.drain(cfg.detach, (n) => this.remove(n, true))
    this.debris.drain(this.integrity.waiting)
  }
  contacts() {
    if (!this.g.combat!.left) return
    const { g } = this,
      impact = this.combat.impact,
      a = g.combat!.abilities
    const touching = new Set<number>()
    for (const f of this.debris.fragments.values()) this.combat.observe(f)
    for (const c of g.physics.world.contacts) {
      if (!c.enabled) continue
      const { bi, bj, ni } = c
      const n = this.fixed.get(bi) ?? this.fixed.get(bj)
      const fi = this.debris.fragments.get(bi),
        fj = this.debris.fragments.get(bj)
      if (!n && !fi && !fj) continue
      const pair = Math.min(bi.id, bj.id) * 4294967296 + Math.max(bi.id, bj.id)
      if (touching.has(pair)) continue
      touching.add(pair)
      if (this.touching.has(pair)) continue
      const speed = impact.normalSpeed(bi, bj, ni)
      if (speed < cfg.minContact) continue
      this.collisions++
      const sa = impact.sources.get(bi),
        sb = impact.sources.get(bj)
      const src = sa && (!sb || sa.id >= sb.id) ? sa : sb
      const f = fi ?? fj
      if (f) {
        const other = fi ? bj : bi
        const o = a.target.objects.get(other)
        const unit = o && this.city.units.get(o)
        if (unit || other === g.player.body) this.hazard.contact(f, other, speed)
        if (src) this.combat.impactHit(f, other, src, !!unit || !!g.enemies?.units.has(other))
        else if (unit) unit.hit(Math.min(550, Math.sqrt(f.mass) * speed * 3))
      }
      if (!n || n.protected) continue
      const b = bi === n.fixed.body ? bj : bi
      if (b === g.player.body || !b.mass) continue
      const point = n.fixed.box.clampPoint(new T.Vector3().copy(bi.position).add(c.ri), new T.Vector3())
      const dir = new T.Vector3().copy(ni).multiplyScalar(b === bi ? 1 : -1)
      const edge = point.distanceTo(n.center) / n.size.length()
      const power = src?.ability === 'throw' ? 1.55 : src?.ability === 'shield' ? 1.25 : 1
      const amount =
        Math.sqrt(Math.min(900, b.mass)) * speed * (0.92 + edge) * power * (1 - 0.4 * n.spec.resistance)
      if (amount < 12) continue
      const parent = f?.whole ? f.hit : undefined
      this.hit(n, {
        id: src ? 'contact-' + src.id + '-' + b.id : 'natural-' + this.stepId + '-' + b.id,
        source: src ?? parent?.source,
        point,
        direction: dir,
        amount,
        depth: (parent?.depth ?? 0) + 1,
        from: parent ? f!.node.id : undefined,
      })
    }
    this.touching = touching
  }
  finish() {
    for (const n of this.broken) if (!n.removed) this.remove(n, false)
    this.broken.length = 0
  }
  end() {
    if (
      !this.city.war &&
      this.city.zone === 5 &&
      !this.g.combat!.left &&
      !this.g.advanced!.gauge.debug &&
      this.combat.score > this.best
    ) {
      this.best = this.combat.score
      try {
        localStorage.setItem('gravity-shift.destruction.environment', String(this.best))
      } catch {}
    }
    this.milliseconds = performance.now() - this.start
  }
  reset() {
    this.debris.reset()
    this.integrity.reset()
    this.collapse.reset()
    this.escape.reset()
    this.touching.clear()
    this.broken.length = 0
    this.collisions = this.stepId = 0
    this.combat = new EnvironmentCombatSystem(this.g)
    this.hazard = new EnvironmentalHazardSystem(this.g)
    for (const n of this.city.nodes) {
      if (n.removed) {
        n.attach(this.g.physics)
        this.fixed.set(n.fixed.body, n)
        this.changed(n, 'restore')
      } else {
        n.events.clear()
        n.hp = n.max
        n.prior = undefined
        n.queued = false
      }
    }
    this.effects.reset()
  }
  draw(dt: number) {
    this.effects.draw(dt)
  }
  dispose() {
    this.effects.dispose()
  }
}
