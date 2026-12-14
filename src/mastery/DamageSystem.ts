import { Vector3 } from 'three'
import type { EnemyBase } from '../enemies/EnemyBase'
import type { Source } from '../combat/ImpactSystem'
import { balance as cfg } from './CombatBalanceConfig'
export type DamageKind =
  | 'gravity'
  | 'impact'
  | 'crush'
  | 'fall'
  | 'debris'
  | 'structural'
  | 'energy'
  | 'hole'
  | 'ultimate'
  | 'environment'
export type Motion = { mass: number; speed: number; relative: number; material: number }
export interface Attack {
  id: string
  attacker: number
  target: number
  ability: string
  kind: DamageKind
  point: Vector3
  direction: Vector3
  base: number
  motion?: Motion
  source?: Source
  power?: number
  periodic?: boolean
  chain?: number
}
export function kinetic({ mass, speed, relative, material }: Motion) {
  const normal = Math.min(55, Math.abs(speed))
  const joules = 0.5 * Math.min(500, mass) * normal ** 2
  const angle = Math.min(1, normal / Math.max(0.01, relative))
  const raw = normal < cfg.damage.minimum ? 0 : Math.sqrt(joules) * 1.16 * (0.5 + 0.5 * angle) * material
  return { joules, angle, raw }
}
export const impactGrade = (amount: number) =>
  ['LIGHT', 'MEDIUM', 'HEAVY', 'CRITICAL', 'DEVASTATING', 'TITAN'][
    [11, 31, 66, 121, 201].filter((n) => amount >= n).length
  ]
export function weakPoint(e: EnemyBase, p: Vector3, now: number) {
  const d = p.clone().sub(e.pos).divideScalar(e.radius)
  const y = d.dot(e.up),
    front = d.dot(e.forward),
    side = Math.abs(d.dot(new Vector3().crossVectors(e.up, e.forward)))
  switch (e.kind) {
    case 'Soldier':
      return front > 0.45 && side < 0.34 && y > -0.12 && y < 0.5 ? 1.5 : 1
    case 'Drone':
      return side > 0.5 ? 1.5 : 1
    case 'Guardian': {
      const i =
        front < -0.5 ? 1 : side > 0.55 ? (d.dot(new Vector3().crossVectors(e.up, e.forward)) < 0 ? 2 : 3) : 0
      return y > -0.26 && y < 0.73 ? (e.plates[i] ? 1.5 : 2) : 1
    }
    case 'Anchor':
      return e.anchored && y < -0.45 ? 2 : 1
    case 'Assassin':
      return e.shots && !e.struck && e.rush <= now && e.recovery > now ? 2 : 1
    case 'Reflector':
      return front < -0.5 ? 2 : front < 0.25 ? 1.5 : 1
    case 'Nullifier':
      return y > 0.45 ? 2 : 1
    case 'Controller':
      return Math.abs(y - 0.2) < 0.3 && side < 0.36 && front > 0.45 ? 1.5 : 1
  }
}
export function calculate(
  a: Attack,
  armor: number,
  gravity: number,
  impact: number,
  weak = 1,
  scale = 1,
  cap = 350,
) {
  const { raw, joules, angle } = a.motion ? kinetic(a.motion) : { raw: a.base, joules: 0, angle: 1 }
  const physical = !!a.motion || ['impact', 'debris', 'structural', 'fall'].includes(a.kind)
  const resist = physical ? impact : ['energy', 'environment'].includes(a.kind) ? 0 : gravity
  const armorFactor = 100 / (100 + Math.max(0, armor))
  const precision =
    a.ability === 'throw' && weak > 1 && angle > 0.88 && (a.motion?.speed ?? 0) >= 20 ? 1.25 : 1
  const factor = Math.min(2.5, weak * precision)
  const adjusted = raw * armorFactor * (1 - Math.min(0.95, resist)) * factor * scale
  const max =
    a.ability === 'throw'
      ? Math.min(cap, cfg.damage.throw)
      : a.ability === 'dash'
        ? Math.min(cap, cfg.damage.dash)
        : cap
  const final = raw > 0 ? Math.min(max, Math.max(a.ability === 'throw' ? 10 : 1, Math.round(adjusted))) : 0
  return {
    ...a,
    raw,
    joules,
    angle,
    armor,
    armorFactor,
    gravity,
    impact,
    weak,
    precision,
    critical: factor > 1,
    final,
    energy: 0,
    score: 0,
  }
}
export type DamageEvent = ReturnType<typeof calculate>
export class DamageSystem {
  readonly recent: DamageEvent[] = []
  readonly seen = new Map<string, number>()
  readonly budgets = new Map<string, { left: number; until: number }>()
  duplicates = 0
  ms = 0
  private sweep = 0
  accept(id: string, time: number, ttl = 6) {
    if ((this.seen.get(id) ?? -1) > time) {
      this.duplicates++
      return false
    }
    if (time >= this.sweep) {
      this.sweep = time + 1
      for (const [id, until] of this.seen) if (until <= time) this.seen.delete(id)
      for (const [id, b] of this.budgets) if (b.until <= time) this.budgets.delete(id)
    }
    this.seen.set(id, time + ttl)
    return true
  }
  limit(event: DamageEvent, time: number) {
    const src = event.source
    if (!src) return
    const key = (src.root ?? src.id) + '/' + event.target
    const max =
      src.ability === 'collapse'
        ? Math.max(cfg.damage.collapse, event.final)
        : src.ability === 'push'
          ? 155
          : src.ability === 'wave'
            ? 225
            : src.ability === 'throw'
              ? 180
              : 350
    const budget = this.budgets.get(key) ?? { left: max, until: time + 15 }
    event.final = Math.min(event.final, budget.left)
    budget.left -= event.final
    this.budgets.set(key, budget)
  }
  log(event: DamageEvent) {
    this.recent.unshift(event)
    if (this.recent.length > 32) this.recent.pop()
  }
}
