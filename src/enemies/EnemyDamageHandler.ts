import { prefs } from '../presentation/Settings'
import type { Motion, DamageKind } from '../mastery/DamageSystem'
import { balance as cfg } from '../mastery/CombatBalanceConfig'
import { Body } from 'cannon-es'
import { Vector3 as V } from 'three'
import { DestructibleObject } from '../destruction/DestructibleObject'
import type { Source } from '../combat/ImpactSystem'
import type { EnemyBase } from './EnemyBase'
import type { EnemyManager } from './EnemyManager'
import { skills } from './EnemyConfig'
export class EnemyDamageHandler {
  health = cfg.player.hp
  taken = 0
  until = 0
  constructor(private m: EnemyManager) {}
  hurt(amount: number, cooldown = 0.32) {
    const m = this.m
    if (m.g.upgrades.invincible > 0) return false
    if (m.god || m.done || this.health <= 0 || m.time < this.until) return false
    const loss = Math.min(this.health, Math.max(1, Math.round(amount)))
    const applied = loss === this.health && m.g.campaign?.session.protect() ? loss - 1 : loss
    this.health -= applied
    this.taken += applied
    this.until = m.time + cooldown
    m.g.battle?.hurt()
    m.g.presentation?.cue('hurt')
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
  hit(
    e: EnemyBase,
    amount: number,
    key: string,
    point?: V,
    source?: Source,
    motion?: Motion,
    kind?: DamageKind,
  ) {
    const { m } = this,
      { g, time } = m
    const started = performance.now()
    const ev = g.battle!.enemy(e, amount, key, point, source, motion, kind)
    if (!ev) return false
    let broken = false
    const p = point ?? e.pos
    if (e.kind === 'Guardian' && point) {
      const d = p.clone().sub(e.pos),
        side = d.dot(new V().crossVectors(e.up, e.forward)),
        height = d.dot(e.up)
      const plate = Math.abs(side) > 0.66 ? (side < 0 ? 2 : 3) : d.dot(e.forward) < 0 ? 1 : 0
      if (height > -0.38 && height < (e.enhanced ? 1.24 : 1.08)) {
        const prev = e.plates[plate]
        e.plates[plate] = Math.max(0, prev - (motion ? ev.raw : amount))

        if (prev && !e.plates[plate]) {
          e.resist = Math.max(0.1, e.resist - (plate === 1 ? 0.23 : 0.1))
          g.fields!.register(e.body, e.resist)
          broken = true
          this.parts(e, 2, p)
        }
      }
    }
    if (e.anchored) {
      e.mount -= (motion ? ev.raw : amount) * ev.weak
      if (e.mount <= 0) {
        this.detach(e)
        broken = true
      }
    }
    e.hp -= ev.final
    amount = ev.final
    e.blink = time + 0.14
    if (prefs.hitstop && !g.combat!.fx.reduced && time >= e.effects.freeze)
      e.effects.freeze =
        time +
        (ev.ability === 'collapse'
          ? 0.12
          : ev.ability === 'burst'
            ? 0.09
            : ev.critical
              ? 0.07
              : motion && amount >= 31
                ? 0.05
                : 0.025)
    e.lastHit = key
    g.battle!.scored(e, ev, broken)
    g.combat!.fx.hit(p, amount > 40 ? 3 : 1, 1)
    g.battle!.damage.ms += performance.now() - started
    if (ev.critical) g.campaign?.session.add('weak')
    if (e.hp) return false
    e.enter('DEAD', time)
    e.interrupt()
    m.kills++
    g.campaign?.session.kill(e, ev)
    m.fx.sound(e, 'death')
    g.advanced!.effects.flash(e.pos, e.spec.color, e.radius * 2.5)
    this.parts(e, e.spec.parts, e.pos, source)
    m.waves.lastKill = time
    return true
  }
  parts(e: EnemyBase, count: number, center = e.pos, source?: Source) {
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
      source: source?.ability === 'collapse' ? source : undefined,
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
      if (ally !== e && (offset.dot(incoming) < 0 || offset.length() > (ally.enhanced ? 6 : 4))) continue
      if (!ally.hits.has('reflect' + source.id)) {
        for (const [k, t] of ally.hits) if (t <= m.time) ally.hits.delete(k)
        ally.hits.set('reflect' + source.id, m.time + 1)
        ally.lastHit = 'reflect' + source.id
        m.g.battle!.receive(10, 'gravity', ally, false, undefined, 'reflect' + source.id)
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
      (wave ? cfg.damage.wave + (cfg.damage.fullWave - cfg.damage.wave) * power : cfg.damage.push) * factor,
      'direct' + source.id,
      point,
      source,
    )
    return e.anchored ? 0 : factor
  }
}
