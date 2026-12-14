import type { Body } from 'cannon-es'
import type { Source } from '../combat/ImpactSystem'
import type { Game } from '../core/Game'
import type { Fragment } from './DebrisManager'
import type { DestructibleObject as Node } from './DestructibleObject'
import { cfg } from './DestructionConfig'

export class EnvironmentCombatSystem {
  score = 0
  destroyed = 0
  natural = 0
  detached = 0
  attacks = 0
  last = ''
  until = 0
  readonly combos = new Set<string>()
  private rewarded = new Set<number>()
  private paidBuildings = new Set<string>()
  private attacksPaid = new Set<string>()
  private crushed = new Map<number, number>()
  private dashed = new Set<Body>()
  private volleyId = 0
  private inField = new Set<number>()
  private waveCounts = new Map<number, number>()
  private world = new Set<Body>()
  constructor(private g: Game) {}
  get impact() {
    return this.g.combat!.abilities.impact
  }
  get now() {
    return this.g.fields!.combos!.time
  }
  get rank() {
    return cfg.ranks[cfg.levels.filter((t) => this.score >= t).length - 1]
  }
  private add(points: number, src?: Source, charge = 0) {
    if (!src || !this.g.combat!.left) return
    this.score += points
    this.impact.score += points
    if (this.g.battle) return
    const a = this.g.advanced!
    if (src.ability !== 'collapse' && !a.collapse.running && charge && !a.gauge.full) {
      a.gauge.value = Math.min(100, a.gauge.value + charge)
      if (a.gauge.full) a.audio.play('ready')
    }
  }
  private combo(i: number, src?: Source) {
    const name = cfg.combos[i]
    if (!src || this.combos.has(name) || !this.g.combat!.left) return
    this.combos.add(name)
    this.last = name + '  +' + cfg.bonus[i]
    this.until = this.now + 2.5
    if (this.g.battle) {
      this.g.battle.legacy(name, cfg.bonus[i], src)
      return
    }
    this.add(cfg.bonus[i], src, src.ability === 'collapse' ? 0 : 8)
  }
  remove(n: Node, large: boolean, chain: boolean) {
    const hit = n.prior!,
      src = hit.source
    if (this.rewarded.has(n.id)) return
    this.rewarded.add(n.id)
    this.g.battle?.destroy(n, large)
    if (n.detached) this.detached++
    else this.destroyed++
    if (!src) {
      this.natural++
      return
    }
    const p = cfg.points
    const points = n.detached
      ? p.detach
      : n.support
        ? p.support
        : n.material === 'glass'
          ? p.glass
          : n.role === 'prop'
            ? p.prop
            : p.wall
    this.add(points, src, hit.id.startsWith('area') ? 2 : 0)
    if (large && !this.paidBuildings.has(n.building)) {
      this.paidBuildings.add(n.building)
      this.add(p.collapse, src)
    }
    if (src.ability === 'wave') this.waveCounts.set(src.id, (this.waveCounts.get(src.id) ?? 0) + 1)
    if (this.g.fields!.fields.some((f) => f.kind === 'local' && f.center.distanceTo(n.center) < f.radius))
      this.inField.add(n.id)
    if (chain && hit.from !== undefined) this.combo(5, src)
  }
  reuse(b: Body) {
    const f = this.g.destruction!.debris.fragments.get(b)
    if (f?.node.role === 'wall' && f.hit.source?.ability === 'throw') this.combo(0, f.hit.source)
  }
  dash() {
    this.dashed.clear()
    for (const b of this.g.advanced!.shield.slots.keys()) {
      const f = this.g.destruction!.debris.fragments.get(b)
      if (f?.node.role === 'wall' && f.hit.source) this.dashed.add(b)
    }
  }
  volley(src: Source, bodies: Body[]) {
    if (bodies.some((b) => this.dashed.has(b))) this.volleyId = src.id
  }
  observe(f: Fragment) {
    const b = f.o.body,
      a = this.g.advanced!
    if (a.hole.targets.has(b)) f.captured = true
    if (f.captured && a.collapse.inherited.has(b) && this.inField.has(f.node.id) && f.node.role !== 'prop')
      this.world.add(b)
  }
  impactHit(f: Fragment, other: Body, src: Source, robot: boolean) {
    const b = f.o.body
    const event = src.id + '-' + b.id + '-' + other.id
    if (this.attacksPaid.has(event)) return
    this.attacksPaid.add(event)
    if (robot || (this.g.destruction!.fixed.has(other) && !this.g.destruction!.fixed.get(other)!.protected)) {
      if (!this.g.battle || !robot) this.add(cfg.points.debris, src)
      this.attacks++
    }
    if (f.whole && f.upward && robot && b.position.y > f.center.y + 0.5) this.combo(1, src)
    if (
      f.captured &&
      src.ability === 'burst' &&
      f.hit.source?.ability === 'wave' &&
      (this.waveCounts.get(f.hit.source.id) ?? 0) >= 2
    )
      this.combo(2, src)
    if (this.dashed.has(b) && src.id === this.volleyId) this.combo(3, src)
    if (f.zero && src.ability === 'crush' && b.position.distanceTo(f.o.spawn) > 0.12) {
      const count = (this.crushed.get(src.id) ?? 0) + 1
      this.crushed.set(src.id, count)
      if (count >= 2) this.combo(4, src)
    }
    if (src.ability === 'collapse' && this.world.has(b)) this.combo(6, src)
  }
}
