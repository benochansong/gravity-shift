import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { ImpactSystem, Source } from '../combat/ImpactSystem'
import type { GravityField } from './GravityField'

type History = {
  zero: number
  up: number
  local?: GravityField
  cross: number
  execution: number
  orbital: number
}
export class FieldCombos {
  private histories = new Map<Body, History>()
  private sources = new Map<GravityField, Source>()
  private units = new Set<Body>()
  private pending = new WeakMap<Source, Map<Body, string>>()
  private awarded = new WeakSet<Source>()
  private dash = -Infinity
  private entered = -Infinity
  private flip = -Infinity
  time = 0
  bonus = 0
  last = ''
  until = 0
  constructor(
    private g: Game,
    private impact: ImpactSystem,
  ) {
    for (const obj of g.combatLab!.units.keys()) if (obj.body.mass) this.units.add(obj.body)
    impact.onScore = (source, a, b) => {
      if (this.awarded.has(source)) return
      const events = this.pending.get(source)
      const label = events?.get(a) ?? events?.get(b)
      if (!label) return
      this.awarded.add(source)
      this.bonus += 500
      if (this.g.battle) this.g.battle.legacy(label, 500, source)
      else impact.score += 500
      this.last = label
      this.until = this.time + 2.5
    }
  }
  reset() {
    this.sources.clear()
    this.histories.clear()
    this.last = ''
    this.time = this.bonus = this.until = 0
    this.flip = this.entered = this.dash = -Infinity
  }
  forget(body: Body) {
    this.histories.delete(body)
  }
  register(body: Body) {
    this.units.add(body)
  }
  unregister(body: Body) {
    this.forget(body)
    this.units.delete(body)
  }
  end(field: GravityField) {
    this.sources.delete(field)
    for (const h of this.histories.values()) if (h.local === field) h.local = undefined
  }
  private data(b: Body) {
    let h = this.histories.get(b)
    if (!h) {
      h = { zero: -Infinity, up: -Infinity, cross: -Infinity, execution: -Infinity, orbital: -Infinity }
      this.histories.set(b, h)
    }
    return h
  }
  private link(src: Source, b: Body, name: string) {
    let bodies = this.pending.get(src)
    if (!bodies) {
      bodies = new Map()
      this.pending.set(src, bodies)
    }
    bodies.set(b, name)
  }
  dashed() {
    this.dash = this.time
  }
  reversed() {
    this.flip = this.time
  }
  pull(b: Body) {
    if (this.time - this.entered < 6 && this.g.controller.zero) this.data(b).orbital = this.time
  }
  apply(b: Body, field?: GravityField) {
    if (!field) return
    if (b === this.g.player.body) {
      if (field.kind === 'zero' && this.time - this.dash < 1.5) this.entered = this.time
      return
    }
    const h = this.data(b)
    if (field.kind === 'zero') {
      if (this.g.battle && b !== this.g.player.body) {
        let zero = this.sources.get(field)
        if (!zero) {
          zero = this.impact.source('zero')
          zero.expires += field.remaining
          this.sources.set(field, zero)
        }
        this.impact.sources.set(b, zero)
      }
      h.zero = this.time
      return
    }
    let src = this.sources.get(field)
    if (!src || !this.impact.valid(src)) {
      src = this.impact.source(field.kind)
      this.sources.set(field, src)
    }
    const previous = this.impact.sources.get(b)
    if (!previous || previous.id < src.id) this.impact.sources.set(b, src)
    if (field.kind === 'local') {
      if (field.direction.y > 0.9) h.up = this.time
      if (h.local && this.time - h.cross < 11 && h.local.direction.dot(field.direction) < 0.99)
        this.link(src, b, 'CROSS GRAVITY')
      else if (this.time - this.flip < 5 && Math.abs(field.direction.y) < 0.5)
        this.link(src, b, 'REVERSE IMPACT')
      h.local = field
      h.cross = this.time
    } else {
      if (this.time - h.up < 11 && field.direction.y < -0.9) this.link(src, b, 'GRAVITY HAMMER')
      if (this.time - h.zero < 9 && field.power === 1) {
        let gathered = 0
        for (const other of field.targets) {
          if (this.units.has(other) && this.time - this.data(other).zero < 9) gathered++
          if (gathered >= 2) {
            h.execution = this.time
            break
          }
        }
      }
    }
  }
  attack(b: Body, src: Source, power: number) {
    const h = this.data(b)
    if (src.ability === 'throw' && this.time - h.orbital < 5) this.link(src, b, 'ORBITAL STRIKE')
    if (src.ability === 'wave') {
      if (this.time - h.execution < 4) this.link(src, b, 'GRAVITY EXECUTION')
      else if (power === 1 && this.g.physics.gravity.resolver.field(b)?.kind === 'zero')
        this.link(src, b, 'ZERO BOMB')
    }
  }
}
