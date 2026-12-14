import * as C from 'cannon-es'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import type { TargetingSystem } from './TargetingSystem'
import { combatConfig as cfg, type Ability } from './CombatConfig'

export type Source = {
  id: number
  ability: Ability | 'local' | 'crush'
  expires: number
  count: number
  total: number
  pairs: Set<string>
}
const ranks = ['LIGHT', 'MEDIUM', 'HEAVY', 'CRITICAL', 'DEVASTATING']
const chains = ['DOUBLE IMPACT', 'TRIPLE IMPACT', 'CHAIN REACTION', 'GRAVITY STORM', 'MASS DESTRUCTION']
export class ImpactSystem {
  readonly sources = new Map<C.Body, Source>()
  private before = new Map<C.Body, C.Vec3>()
  private active = new Set<string>()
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
    for (const [body, v] of this.before) v.copy(body.velocity)
    if (this.time > this.lastUntil) this.last = ''
  }
  resolve() {
    const touching = new Set<string>()
    for (const { bi: a, bj: b, ni, ri, enabled } of this.g.physics.world.contacts) {
      if (!enabled || a === this.g.player.body || b === this.g.player.body) continue
      const pair = a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id
      if (touching.has(pair)) continue
      touching.add(pair)
      if (this.active.has(pair)) continue
      const sa = this.sources.get(a),
        sb = this.sources.get(b)
      const src = sa && (!sb || sa.id >= sb.id) ? sa : sb
      if (!src || src.pairs.has(pair)) continue
      this.before.get(a)!.vsub(this.before.get(b)!, this.relative)
      const speed = this.relative.dot(ni)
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
      this.score += score + Math.min(500, (src.count - 1) * 25) + (src.ability === 'throw' ? 50 : 0)
      const chain = src.count >= 2 ? chains[Math.min(4, src.count - 2)] + ' ×' + src.count : ''
      this.last = ranks[rank] + ' +' + score + '  ' + chain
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
      this.onScore?.(src, a, b)
      this.onHit?.(point, rank, src.count)
      for (const body of [a, b]) {
        const o = this.targeting.objects.get(body)
        if (o) this.g.combatLab?.units.get(o)?.hit(score)
      }
    }
    this.active = touching
  }
}
