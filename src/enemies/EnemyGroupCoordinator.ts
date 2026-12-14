import { Vector3 as V } from 'three'
import type { EnemyManager } from './EnemyManager'
import type { EnemyBase, Attack } from './EnemyBase'
export class EnemyGroupCoordinator {
  special = 0
  volley = 0
  pushed = 0
  thrown = 0
  shifted = 0
  airborne = 0
  near = 0
  direction = new V()
  repeat = 0
  next = 0
  constructor(private m: EnemyManager) {}
  sample() {
    const { time, g } = this.m
    if (time < this.next) return
    this.next = time + 0.25
    this.pushed *= 0.95
    this.thrown *= 0.95
    this.shifted *= 0.95
    this.airborne = 0.92 * this.airborne + (!g.player.grounded || g.player.up.y < 0.5 ? 0.08 : 0)
    this.near =
      this.near * 0.91 +
      ([...this.m.units.values()].some((e) => e.target && e.pos.distanceTo(this.m.player) < 6) ? 0.09 : 0)
    const v = new V().copy(g.player.body.velocity).normalize()
    this.repeat = this.repeat * 0.9 + (this.direction.dot(v) > 0.85 ? 0.1 : 0)
    this.direction.copy(v)
  }
  reserve(kind: Attack) {
    const { time, level, units } = this.m
    const melee = ['strike', 'slam', 'dash', 'charge']
    if (
      melee.includes(kind) &&
      [...units.values()].filter((e) => e.rush > time || (e.attack && melee.includes(e.attack))).length >=
        (level.delay < 1 ? 3 : 2)
    )
      return false
    if (kind === 'bolt' || kind === 'strike') {
      if (this.volley > time) return false
      this.volley = time + 0.22 * level.delay
    } else {
      if (this.special > time) return false
      this.special = time + 0.86 * level.delay
    }
    return true
  }
  formation(e: EnemyBase, dist: number) {
    const { time, level, g, units } = this.m
    const side = new V()
      .crossVectors(e.forward, e.up)
      .normalize()
      .multiplyScalar((e.id % 2 ? 1 : -1) * (Math.floor(time / (3 * level.delay) + e.id) % 2 ? 1 : -1))
    e.goal.copy(e.last)
    e.plan = 'CHASE'
    e.role = 'FRONT'
    const flank =
      this.repeat > 0.4 ||
      this.pushed > 1.5 ||
      this.thrown > 1 ||
      g.advanced!.shield.active ||
      level.delay < 1
    if (e.kind === 'Drone') {
      e.role = 'AIR'
      e.goal
        .addScaledVector(e.up, this.airborne > 0.35 || this.shifted > 1 ? 6 : 3.5)
        .addScaledVector(side, 6)
        .addScaledVector(e.forward, -6)
      if (g.controller.remaining) e.goal.addScaledVector(g.player.body.velocity, 0.16)
    } else if (e.kind === 'Assassin') {
      e.role = 'FLANK'
      e.goal.addScaledVector(side, dist > 9 ? 4 : 0)
      if (e.recovery > time - 0.7 && e.shots)
        e.goal.copy(e.pos).addScaledVector(e.forward, -6).addScaledVector(side, 4)
    } else if (e.kind === 'Controller' || e.kind === 'Nullifier') {
      e.role = 'SUPPORT'
      e.plan = dist < 5 ? 'RETREAT' : 'SUPPORT'
      e.goal.addScaledVector(e.forward, e.kind === 'Nullifier' ? -6 : -11).addScaledVector(side, 2)
    } else if (e.kind === 'Guardian' || e.kind === 'Reflector') {
      e.role = 'GUARD'
      const ally = [...units.values()].find(
        (u) => !u.dead && (u.kind === 'Controller' || u.kind === 'Nullifier') && u.pos.distanceTo(e.pos) < 14,
      )
      if (ally && dist > 8) e.goal.lerp(ally.pos, 0.65)
    } else if (e.kind === 'Soldier' && dist < 15) {
      e.plan = dist < 5 ? 'RETREAT' : 'REPOSITION'
      e.goal.addScaledVector(e.forward, this.near > 0.35 ? -11 : -8).addScaledVector(side, flank ? 5 : 2)
    }
  }
}
