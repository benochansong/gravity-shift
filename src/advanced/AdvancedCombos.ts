import type { Game } from '../core/Game'
import type { Body } from 'cannon-es'
import type { GravityField } from '../fields/GravityField'
import type { Source } from '../combat/ImpactSystem'
import { advancedConfig as cfg } from './AdvancedCombatConfig'
export const names = [
  'BLACK HOLE STORM',
  'ORBITAL CANNON',
  'ZERO SINGULARITY',
  'REVERSE APOCALYPSE',
  'GRAVITY BARRAGE',
  'TOTAL COLLAPSE',
]
export class AdvancedCombos {
  readonly awards: string[] = []
  private moved = new Map<Body, number>()
  private dash = -Infinity
  private flip = -Infinity
  private reverse = false
  private flipped = false
  private zero = false
  private local = false
  private sequence = false
  private total = false
  private volley?: Source
  private waveId = 0
  private cannon = false
  private burst?: Source
  private awarded = new Set<number>()
  last = ''
  until = 0
  constructor(private g: Game) {}
  get now() {
    return this.g.fields!.combos!.time
  }
  get a() {
    return this.g.advanced!
  }
  forget(b: Body) {
    this.moved.delete(b)
  }
  move(b: Body) {
    if (this.g.physics.gravity.resolver.field(b)?.kind === 'zero') this.moved.set(b, this.now)
  }
  field(f: GravityField) {
    if (f.kind === 'local' && this.a.shield.active) this.local = true
  }
  arm() {
    this.local = false
    this.dash = -Infinity
  }
  dashed() {
    if (this.a.shield.active) this.dash = this.now
  }
  fired(src: Source) {
    this.volley = src
    this.waveId = 0
    this.cannon = this.now - this.dash < 3
    this.awarded.delete(1)
    this.awarded.delete(4)
  }
  wave(src: Source) {
    if (this.local && this.volley && this.g.combat!.abilities.impact.valid(this.volley)) this.waveId = src.id
  }
  reversed() {
    if (
      this.g.combat!.left &&
      this.burst &&
      this.reverse &&
      this.g.combat!.abilities.impact.valid(this.burst)
    ) {
      this.flipped = true
      if (this.burst.count) this.grant(3, this.burst)
    }
    this.flip = this.now
  }
  open() {
    this.awarded.delete(0)
    this.awarded.delete(2)
    this.awarded.delete(3)
    this.burst = undefined
    this.flipped = this.zero = false
    this.reverse =
      this.now - this.flip < 5 &&
      this.g.physics.objects.some((o) => this.g.physics.gravity.up.dot(o.body.velocity) < -1)
    const fields = this.g.fields!.fields
    this.sequence = fields.some(
      (f) => f.kind === 'zero' && fields.some((l) => l.kind === 'local' && l.id > f.id),
    )
  }
  capture(b: Body) {
    if (this.now - (this.moved.get(b) ?? -Infinity) < 8 && b.velocity.lengthSquared() > 0.05) this.zero = true
  }
  explode(source: Source) {
    this.burst = source
  }
  transfer() {
    this.awarded.delete(5)
    this.total = this.sequence && this.a.collapse.inherited.size > 0
  }
  private grant(i: number, src?: Source) {
    if (this.awarded.has(i)) return
    this.awarded.add(i)
    this.awards.push(names[i])
    this.last = names[i]
    this.until = this.now + 2
    if (this.g.battle) {
      if (src) this.g.battle.legacy(names[i], cfg.comboScore, src)
    } else this.g.combat!.abilities.impact.score += cfg.comboScore
  }
  hit(src: Source) {
    const n = this.awards.length
    if (src === this.burst) {
      if (this.a.hole.compressed) this.grant(0, src)
      if (this.zero) this.grant(2, src)
      if (this.flipped) this.grant(3, src)
    }
    if (src === this.volley && this.cannon) this.grant(1, src)
    if (this.volley?.count && src.id === this.waveId) this.grant(4, src)
    if (src.ability === 'collapse' && this.total) this.grant(5, src)
    return n !== this.awards.length
  }
}
