import { teams } from '../mastery/CombatBalanceConfig'
import { Vector3 as V } from 'three'
import type { EnemyManager } from './EnemyManager'
import { waves, kinds, types, type Kind } from './EnemyConfig'
type Spawn = { kind: Kind; p: V; up: V; support?: number; at: number }
const squads: Kind[][] = [
  ['Soldier'],
  ['Drone', 'Assassin', 'Drone'],
  ['Anchor', 'Anchor', 'Anchor', 'Assassin', 'Soldier'],
  ['Anchor', 'Soldier', 'Guardian', 'Drone', 'Soldier', 'Assassin'],
  ['Controller', 'Nullifier', 'Reflector'],
]
export class EnemySpawnManager {
  pending: Spawn[] = []
  queue: Kind[] = []
  cursor = 0
  next = 0
  constructor(private m: EnemyManager) {}
  clear(s: Spawn) {
    const { g, player } = this.m,
      r = types[s.kind].radius,
      p = s.p
    return (
      p.distanceTo(player) > 5 &&
      !g.physics.collisions.solids.some((box) => box.distanceToPoint(p) < r - 0.001) &&
      !g.physics.objects.some((o) => p.distanceTo(o.body.position) < r + o.body.boundingRadius + 0.15) &&
      !this.pending.some((o) => s !== o && p.distanceTo(o.p) < r + types[o.kind].radius + 0.2) &&
      (!s.support || !g.city!.nodes[s.support - 1].removed)
    )
  }
  choose(kind: Kind): Spawn | undefined {
    const { m } = this,
      { g, time } = m,
      r = types[kind].radius,
      zone = g.city!.zone
    const anchor = g.city!.nodes.find((n) => n.name === '포탑 받침' && !n.removed)
    const ordinary = g.physics.gravity.up
    for (let k = 0; k < 80; k++) {
      const i = this.cursor++,
        up = ordinary.clone()
      let support: number | undefined
      const a = i * 2.39996
      const p = new V(Math.sin(a) * 18, 13.5 + Math.cos(a) * 11, -Math.cos(a) * 17)
      if (i === 0 && zone === 0) p.set(0, 0, 2)
      if (i < 3 && zone === 4) p.set([0, -5, 4][i], 0, [0, 6, 3][i])
      if (kind === 'Anchor' && i === 1 && zone === 2) up.set(-1, 0, 0)
      if (kind === 'Anchor' && i === 2 && zone === 2) up.set(0, -1, 0)
      const axis = up.x ? 0 : up.y ? 1 : 2
      const large = g.stage?.zone.elite === 'GRAVITY CORE'
      const surface =
        axis === 1 ? (up.y > 0 ? 0 : large ? 40 : 27) : -(large ? 40 : 30) * up.getComponent(axis)
      p.setComponent(axis, surface + up.getComponent(axis) * (r + (kind === 'Drone' ? 4 : 0.04)))
      if (g.stage?.zone.falling && up.y === 1) p.y = 16 + (i % 7)
      if (i === 0 && kind === 'Anchor' && anchor) {
        up.set(0, 1, 0)
        p.copy(anchor.center).addScaledVector(up, anchor.size.y * 0.5 + r + 0.04)
        support = anchor.id
      }
      const s = { kind, p, up, support, at: time + 0.85 }
      if (this.clear(s)) return s
    }
  }
  tick() {
    const { m } = this
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const s = this.pending[i]
      if (m.time < s.at) continue
      this.pending.splice(i, 1)
      if (
        !this.clear(s) ||
        m.units.size >= m.limit ||
        (s.kind !== 'Anchor' && s.up.dot(m.g.physics.gravity.up) < 0.99)
      ) {
        this.queue.push(s.kind)
        continue
      }
      m.factory.create(s.kind, s.p, s.up, s.support)
    }
    if (!this.queue.length || m.units.size + this.pending.length >= m.limit || m.time < this.next) return
    this.next = m.time + 0.2
    const s = this.choose(this.queue[0])
    if (!s) return
    this.queue.shift()
    this.pending.push(s)
    m.g.advanced!.effects.flash(s.p, types[s.kind].color, 2.2)
  }
}
export class EnemyWaveManager {
  number = 0
  lastKill = 0
  next = 0
  best = 0
  spawn: EnemySpawnManager
  constructor(private m: EnemyManager) {
    this.spawn = new EnemySpawnManager(m)
    try {
      this.best = Number(localStorage.getItem(this.key)) || 0
    } catch {}
    if (m.g.stage) return
    if (!this.challenge) this.spawn.queue = [...(m.g.city!.mastery ? teams : squads)[m.g.city!.zone]]
    else this.next = 2.5
  }
  get key() {
    return (
      (this.m.g.city!.mastery ? 'gravity-shift.mastery.v1.' : 'gravity-shift.warzone.') + this.m.level.name
    )
  }
  get challenge() {
    return this.m.g.city!.zone === 5
  }
  get left() {
    return this.m.units.size + this.spawn.queue.length + this.spawn.pending.length
  }
  start(number: number) {
    this.number = number
    this.next = 0
    this.spawn.queue = waves[Math.min(number, 10) - 1].flatMap((n, i) => Array<Kind>(n).fill(kinds[i]))
    if (this.m.level.name === 'NIGHTMARE' && number >= 3) this.spawn.queue[0] = 'Controller'
  }
  update() {
    this.spawn.tick()
    if (!this.challenge || this.left) return
    if (!this.next && this.number) this.m.g.battle!.wave()
    if (this.number === 10 && !this.m.g.city!.mastery) {
      this.m.finish(true)
      return
    }
    if (!this.next) {
      this.next = this.m.time + 3.5
      if (!this.m.g.city!.mastery) this.m.damage.health = Math.min(100, this.m.damage.health + 25)
    }
    if (this.m.time >= this.next) this.start(this.number + 1)
  }
  save() {
    if (!this.challenge || this.m.practice || this.m.g.advanced!.gauge.debug) return
    this.best = Math.max(this.best, this.m.score)
    try {
      localStorage.setItem(this.key, String(this.best))
    } catch {}
  }
}
