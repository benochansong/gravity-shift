import { Body } from 'cannon-es'
import { Vector3 as V } from 'three'
import { DestructibleObject } from '../destruction/DestructibleObject'
import type { Source } from '../combat/ImpactSystem'
import type { EnemyBase } from './EnemyBase'
import type { EnemyManager } from './EnemyManager'
import { skills } from './EnemyConfig'
export class EnemyDamageHandler {
  health = 100
  taken = 0
  until = 0
  constructor(private m: EnemyManager) {}
  hurt(amount: number) {
    const m = this.m
    if (m.god || m.done || this.health <= 0 || m.time < this.until) return false
    const loss = Math.min(this.health, Math.max(1, Math.round(amount)))
    this.health -= loss
    this.taken += loss
    this.until = m.time + 0.46
    m.g.view.hit(0.48)
    m.g.sound.tone(145, 46, 0.08, 0.16)
    return true
  }
  detach(e: EnemyBase) {
    if (!e.anchored) return
    e.anchored = false
    e.mount = 0
    e.resist = 0.18
    const b = e.body
    b.type = Body.DYNAMIC
    b.mass = e.spec.mass
    b.updateMassProperties()
    b.aabbNeedsUpdate = true
    b.wakeUp()
    this.m.g.fields!.register(b, e.resist)
    e.interrupt()
    e.disable = this.m.time + 0.65
  }
  hit(e: EnemyBase, amount: number, key: string, point?: V, source?: Source) {
    const { m } = this,
      { g, time } = m
    if (e.dead || m.done || (e.hits.get(key) ?? -1) > time) return false
    for (const [k, t] of e.hits) if (t <= time) e.hits.delete(k)
    e.hits.set(key, time + (key.startsWith('contact') ? 0.4 : 5))
    const p = point ?? e.pos
    if (e.kind === 'Guardian' && point) {
      const d = p.clone().sub(e.pos),
        side = d.dot(new V().crossVectors(e.up, e.forward)),
        height = d.dot(e.up)
      const plate = Math.abs(side) > 0.66 ? (side < 0 ? 2 : 3) : d.dot(e.forward) < 0 ? 1 : 0
      if (height > -0.38 && height < 1.08) {
        const prev = e.plates[plate]
        e.plates[plate] = Math.max(0, prev - amount)
        amount *= prev ? 1.22 : 1.65
        if (prev && !e.plates[plate]) {
          e.resist = Math.max(0.1, e.resist - (plate === 1 ? 0.23 : 0.1))
          g.fields!.register(e.body, e.resist)
          e.disable = time + 0.5
          this.parts(e, 2, p)
        }
      } else amount *= 0.68
    }
    if (e.anchored) {
      e.mount -= amount
      amount *= 0.6
      if (e.mount <= 0) this.detach(e)
    }
    e.hp = Math.max(0, e.hp - Math.max(1, Math.round(amount)))
    e.blink = time + 0.14
    e.lastHit = key
    if (amount >= 6 && !e.anchored) {
      e.stagger = time + Math.min(0.85, 0.13 + amount * 0.009)
      if (amount > 18 || e.kind === 'Drone') e.interrupt()
    }
    g.combat!.fx.hit(p, amount > 40 ? 3 : 1, 1)
    if (e.hp) return false
    e.enter('DEAD', time)
    e.interrupt()
    m.kills++
    g.combat!.abilities.impact.score += Math.round(e.max * 3)
    if (!key.startsWith('contact') && source && !g.advanced!.collapse.running)
      g.advanced!.gauge.hit(source, 2, true, false)
    m.fx.sound(e, 'death')
    g.advanced!.effects.flash(e.pos, e.spec.color, e.radius * 2.5)
    this.parts(e, e.spec.parts)
    m.waves.lastKill = time
    return true
  }
  parts(e: EnemyBase, count: number, center = e.pos) {
    const r = count === 2 ? 0.32 : e.radius * 0.93
    const node = new DestructibleObject(
      -e.id,
      e.spec.name,
      'lightMetal',
      'machine',
      center.clone(),
      new V(r, r * 1.65, r),
      count,
      'robot',
      [],
    )
    node.prior = {
      id: 'robot-' + e.id,
      amount: 120,
      point: center.clone(),
      depth: 0,
      direction: e.up.clone(),
    }
    this.m.g.destruction!.debris.fracture.fracture(node)
  }
  direct(body: Body, source: Source, power: number) {
    const m = this.m,
      e = m.units.get(body)
    const factor = m.suppressed ? 0.6 : 1
    if (!e) return factor
    const incoming = m.player.clone().sub(e.pos).normalize()
    for (const ally of m.units.values()) {
      if (
        ally.dead ||
        ally.kind !== 'Reflector' ||
        ally.specialEnd <= m.time ||
        ally.shield.dot(incoming) < skills.reflect.cone
      )
        continue
      const offset = ally.pos.clone().sub(e.pos)
      if (ally !== e && (offset.dot(incoming) < 0 || offset.length() > 4)) continue
      if (!ally.hits.has('reflect' + source.id)) {
        ally.hits.set('reflect' + source.id, m.time + 1)
        ally.lastHit = 'reflect' + source.id
        m.damage.hurt(8 * m.level.damage)
        const v = m.g.player.body.velocity
        v.x += incoming.x * 6
        v.y += incoming.y * 6
        v.z += incoming.z * 6
        m.fx.sound(ally, 'special')
      }
      return 0
    }
    const wave = source.ability === 'wave'
    const point = e.pos.clone().addScaledVector(incoming, e.radius)
    if (m.g.combat!.abilities.target.target?.body === body) {
      const camera = m.g.view.camera,
        dir = camera.getWorldDirection(new V())
      point.copy(camera.position).addScaledVector(dir, e.pos.clone().sub(camera.position).dot(dir))
      point.addScaledVector(dir, -Math.sqrt(Math.max(0, e.radius ** 2 - point.distanceToSquared(e.pos))))
    }
    this.hit(
      e,
      (wave ? 32 + power * 95 : 36) * factor * (1 - e.resist * 0.72 + 0.6 * Number(e.anchored)),
      'direct' + source.id,
      point,
      source,
    )
    return e.anchored ? 0 : factor
  }
}
