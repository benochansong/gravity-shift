import * as C from 'cannon-es'
import { advancedConfig } from '../advanced/AdvancedCombatConfig'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import type { TargetingSystem } from './TargetingSystem'
import { combatConfig as cfg, type Ability } from './CombatConfig'

// Unique unordered pair for consecutive non-negative body IDs. Avoid creating
// strings for every point of the same contact on every physics tick.
export function contactPair(a: number, b: number) {
  const hi = Math.max(a, b)
  return (hi * (hi - 1)) / 2 + Math.min(a, b)
}

export type Source = {
  id: number
  root?: number
  power?: number
  ability: Ability | 'dash' | 'zero' | 'shift' | 'local' | 'crush' | 'hole' | 'burst' | 'shield' | 'collapse'
  credited: number
  expires: number
  count: number
  total: number
  pairs: Set<number>
}
const ranks = ['LIGHT', 'MEDIUM', 'HEAVY', 'CRITICAL', 'DEVASTATING']
const chains = ['DOUBLE IMPACT', 'TRIPLE IMPACT', 'CHAIN REACTION', 'GRAVITY STORM', 'MASS DESTRUCTION']
export class ImpactSystem {
  readonly sources = new Map<C.Body, Source>()
  private before = new Map<C.Body, C.Vec3>()
  private active = new Set<number>()
  private time = 0
  private sequence = 0
  private relative = new C.Vec3()
  score = 0
  hits = 0
  bestChain = 0
  last = ''
  lastUntil = 0
  lastChain = 0
  recent?: {
    speed: number
    score: number
    source: number
    ability: Source['ability']
    rank: number
    point: Vector3
    normal: Vector3
    bodies: C.Body[]
  }
  onHit?: (pos: Vector3, rank: number, count: number) => void
  onScore?: (source: Source, a: C.Body, b: C.Body) => void
  constructor(
    private g: Game,
    private targeting: TargetingSystem,
  ) {
    for (const b of g.physics.world.bodies) this.before.set(b, new C.Vec3())
  }
  unregister(body: C.Body) {
    if (this.targeting.surface === body) this.targeting.surface = undefined
    this.sources.delete(body)
    this.before.delete(body)
    if (this.recent?.bodies.includes(body)) this.recent = undefined
    const object = this.targeting.objects.get(body)
    if (object && this.targeting.target === object) this.targeting.target = undefined
    this.targeting.objects.delete(body)
  }
  reset() {
    this.sources.clear()
    this.active.clear()
    this.score = this.hits = this.bestChain = this.lastChain = this.time = this.lastUntil = 0
    this.last = ''
    this.recent = undefined
  }
  source(ability: Source['ability']): Source {
    return {
      id: ++this.sequence,
      ability,
      expires: this.time + cfg.attribution,
      count: 0,
      credited: 0,
      total: 0,
      pairs: new Set(),
    }
  }
  valid(source: Source) {
    return this.time < source.expires
  }
  capture(dt: number) {
    this.time += dt
    for (const [body, source] of this.sources) if (this.time >= source.expires) this.sources.delete(body)
    for (const body of this.g.physics.world.bodies) {
      let v = this.before.get(body)
      if (!v) {
        v = new C.Vec3()
        this.before.set(body, v)
      }
      v.copy(body.velocity)
    }
    if (this.time > this.lastUntil) this.last = ''
  }
  normalSpeed(a: C.Body, b: C.Body, normal: C.Vec3) {
    this.before.get(a)!.vsub(this.before.get(b)!, this.relative)
    return this.relative.dot(normal)
  }
  get relativeSpeed() {
    return this.relative.length()
  }
  resolve() {
    const touching = new Set<number>()
    for (const { bi: a, bj: b, ni, ri, enabled } of this.g.physics.world.contacts) {
      if (!enabled || a === this.g.player.body || b === this.g.player.body) continue
      const pair = contactPair(a.id, b.id)
      if (touching.has(pair)) continue
      touching.add(pair)
      if (this.active.has(pair)) continue
      const sa = this.sources.get(a),
        sb = this.sources.get(b)
      const src = sa && (!sb || sa.id >= sb.id) ? sa : sb
      if (!src || src.pairs.has(pair)) continue
      const speed = this.normalSpeed(a, b, ni)
      if (speed < 2.6) continue
      const reduced = 1 / (a.invMass + b.invMass)
      const angle = speed / Math.max(0.001, this.relative.length())
      const other = src === sa ? b : a
      const object = this.targeting.objects.get(other)
      const resistance = object ? this.targeting.resistance(object) : 0
      const material = other.shapes[0] instanceof C.Sphere ? 1.08 : other.mass ? 1 : 0.83
      const energy = 0.5 * reduced * speed * speed
      const score = Math.min(
        1200,
        Math.round(6 * Math.sqrt(energy) * (0.65 + 0.35 * angle) * material * (1 - 0.35 * resistance)),
      )
      const rank = Number(score >= 70) + Number(score >= 170) + Number(score >= 350) + Number(score >= 620)
      src.pairs.add(pair)
      src.count++
      src.total += score
      if (other.mass) this.sources.set(other, src)
      this.hits++
      this.bestChain = Math.max(this.bestChain, src.count)
      this.lastChain = src.count
      let points = score + Math.min(500, (src.count - 1) * 25) + (src.ability === 'throw' ? 50 : 0)
      if (src.ability === 'burst') points += Math.round(100 * (this.g.advanced?.hole.power ?? 0))
      if (['hole', 'burst', 'shield', 'collapse'].includes(src.ability))
        points = Math.min(advancedConfig.scoreCap - src.credited, points)
      src.credited += points
      if (!this.g.battle) this.score += points
      else this.g.battle.chain(src)
      const chain = src.count >= 2 ? chains[Math.min(4, src.count - 2)] + ' ×' + src.count : ''
      this.last = this.g.battle ? chain : ranks[rank] + ' +' + points + '  ' + chain
      this.lastUntil = this.time + 1.6
      const point = new Vector3().copy(a.position).add(ri)
      this.recent = {
        speed,
        score,
        source: src.id,
        ability: src.ability,
        rank,
        point,
        normal: new Vector3().copy(ni),
        bodies: [a, b],
      }
      const prior = this.score
      this.onScore?.(src, a, b)
      let killed = false
      this.onHit?.(point, rank, src.count)
      for (const body of [a, b]) {
        const o = this.targeting.objects.get(body)
        const unit = o && this.g.combatLab?.units.get(o)
        if (unit && !unit.respawn) {
          unit.hit(score)
          if (unit.respawn) {
            killed = true
            this.g.advanced?.forget(body)
          }
        }
      }
      this.g.advanced?.impact(src, rank, killed, prior !== this.score, points)
    }
    this.active = touching
  }
}
