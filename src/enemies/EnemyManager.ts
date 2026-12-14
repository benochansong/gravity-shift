import { scale } from '../progression/Session'
import { balance as cfg } from '../mastery/CombatBalanceConfig'
import { Vector3 as V } from 'three'
import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { Source } from '../combat/ImpactSystem'
import type { EnvironmentalDamageEvent, EnvironmentChanged } from '../destruction/EnvironmentalHazardSystem'
import { EnemyFactory } from './EnemyFactory'
import { EnemyController } from './EnemyController'
import { EnemyGroupCoordinator } from './EnemyGroupCoordinator'
import { EnemyPerception } from './EnemyPerception'
import { EnemyCombatSystem } from './EnemyCombatSystem'
import { EnemyDamageHandler } from './EnemyDamageHandler'
import { EnemyWaveManager } from './EnemyWaveManager'
import { GravityNavigationGraph } from './GravityNavigationGraph'
import { EnemyEffects } from './EnemyEffects'
import type { EnemyBase } from './EnemyBase'
import { difficulty, dt, budgets, kinds, skills } from './EnemyConfig'
export class EnemyManager {
  units = new Map<Body, EnemyBase>()
  player = new V()
  risks: V[] = []
  factory = new EnemyFactory(this)
  controller = new EnemyController(this)
  perception = new EnemyPerception(this)
  combat = new EnemyCombatSystem(this)
  damage = new EnemyDamageHandler(this)
  group = new EnemyGroupCoordinator(this)
  waves: EnemyWaveManager
  graph: GravityNavigationGraph
  fx: EnemyEffects
  level =
    difficulty.find((d) => d.name === new URLSearchParams(location.search).get('difficulty')) ?? difficulty[1]
  time = 0
  kills = 0
  done = ''
  practice = false
  suppressed = false
  god = false
  mode = 0
  selected = 0
  searches = 0
  aiMs = 0
  physicsMs = 0
  private scan = 0
  private quality = document.getElementById('quality') as HTMLSelectElement
  get limit() {
    return budgets[this.quality.selectedIndex]
  }
  get score() {
    return this.g.combat!.abilities.impact.score
  }
  constructor(
    readonly g: Game,
    signal: AbortSignal,
  ) {
    if (g.progress) this.level = difficulty.find((d) => d.name === g.progress!.difficulty) ?? difficulty[1]
    this.level = { ...this.level, ...scale(g, this.level) }
    this.waves = new EnemyWaveManager(this)
    this.graph = new GravityNavigationGraph(g)
    this.fx = new EnemyEffects(this, signal)
    this.player.copy(g.player.body.position)
    window.addEventListener(
      'EnvironmentChanged',
      (event) => {
        const change = (event as CustomEvent<EnvironmentChanged>).detail
        this.graph.invalidate()
        if (change.change === 'restore') return
        this.perception.hear(change.center, 24)
        for (const e of this.units.values()) {
          if (e.support === change.id) this.damage.detach(e)
          e.path = []
          e.pathAt = 0
        }
      },
      { signal },
    )
    window.addEventListener(
      'EnvironmentalDamageEvent',
      (event) => {
        const h = (event as CustomEvent<EnvironmentalDamageEvent>).detail
        if (h.target === g.player.body.id) {
          if (h.energy) g.battle!.receive(25, 'environment')
        } else if (h.energy) {
          for (const e of this.units.values())
            if (e.body.id === h.target) this.damage.hit(e, 26, 'core' + h.structure)
        }
      },
      { signal },
    )
    g.physics.gravity.resolver.modifier = (b, f, r) => {
      // Ambient volumes share the same arbitration as player fields.
      if (f.kind === 'zero' && this.units.has(b)) return 0
      if (
        this.suppressed &&
        f.owner === g.player.body.id &&
        (f.kind === 'local' || f.kind === 'crush' || f.kind === 'hole')
      )
        return 1 - (1 - r) * (1 - skills.jam.power)
      return r
    }
  }
  cast(type: string) {
    if (type === 'push') this.group.pushed++
    if (type === 'throw') this.group.thrown++
    if (type === 'wave' || type === 'throw') this.perception.hear(this.player, type === 'wave' ? 35 : 20)
  }
  blast(p: V, r: number, s: Source) {
    this.perception.hear(p, 60)
    for (const e of this.units.values())
      if (e.pos.distanceTo(p) <= r && this.perception.clear(p, e.pos))
        this.damage.hit(
          e,
          s.ability === 'collapse'
            ? cfg.damage.collapse
            : cfg.damage.burst + (cfg.damage.fullBurst - cfg.damage.burst) * this.g.advanced!.hole.power,
          'blast' + s.id,
          undefined,
          s,
        )
  }
  debug(active: boolean) {
    if (!active) {
      this.god = false
      this.mode = 0
    }
  }
  action(code: string) {
    const debug = !document.getElementById('debug')!.hidden
    if (this.done) return !['KeyR', 'KeyM', 'KeyP', 'KeyG', 'KeyJ', 'Escape', 'F2'].includes(code)
    if (debug && code === 'KeyU') this.practice = true
    if (!debug && this.g.city!.zone !== 0) return false
    if (code === 'BracketLeft' || code === 'BracketRight') {
      this.selected = (this.selected + (code === 'BracketLeft' ? 7 : 1)) % 8
      return true
    }
    if (['KeyN', 'KeyI', 'Delete', 'Backspace', 'KeyK', 'PageUp', 'PageDown'].includes(code)) {
      if (!debug && !['KeyN', 'KeyI'].includes(code)) return false
      this.practice = true
      if (code === 'KeyN') this.waves.spawn.queue.push(kinds[this.selected])
      if (code === 'KeyI') this.mode = (this.mode + 1) % 3
      if (code === 'KeyK') this.god = !this.god
      if (code === 'Delete') {
        const o = this.g.combat!.abilities.target.aim()
        const e = o && this.units.get(o.body)
        if (e) this.remove(e)
      }
      if (code === 'Backspace') this.clear()
      if (code.startsWith('Page') && this.waves.challenge) {
        const n = this.waves.number
        this.clear()
        this.waves.start(Math.max(1, Math.min(10, n + (code === 'PageUp' ? 1 : -1))))
      }
      return true
    }
    return false
  }
  remove(e: EnemyBase) {
    const { g } = this,
      b = e.body
    if (!this.units.delete(b)) return
    e.enter('DESPAWN', this.time)
    e.interrupt()
    this.combat.release(e)
    g.fields!.releaseOwner(b)
    if (g.combat!.abilities.held === e.object) g.combat!.abilities.action('Drop')
    g.physics.world.removeBody(b)
    g.physics.objects.splice(g.physics.objects.indexOf(e.object), 1)
    e.object.model.removeFromParent()
    this.fx.unbind(e)
  }
  clear() {
    for (const e of this.units.values()) this.remove(e)
    this.waves.spawn.queue = []
    this.waves.spawn.pending = []
    this.combat.release()
    this.suppressed = false
    this.risks = []
  }
  reset() {
    this.done = ''
    this.practice = this.god = false
    this.time = this.kills = this.mode = this.scan = this.nextNoise = 0
    this.factory.serial = 0
    this.damage = new EnemyDamageHandler(this)
    this.group = new EnemyGroupCoordinator(this)
    this.waves = new EnemyWaveManager(this)
    this.graph.invalidate()
    this.player.copy(this.g.player.body.position)
  }
  finish(success: boolean) {
    if (this.done) return
    this.done = success ? (this.g.battle!.timed ? 'GRAVITY GOD CHALLENGE' : 'WARZONE CLEAR') : 'SYSTEM DOWN'
    this.g.battle!.finish(success)
    this.waves.save()
    this.g.combat!.cancel()
    this.g.advanced!.stop()
    this.g.combat!.left = 0
    this.g.input.clear()
    this.combat.release()
  }
  before() {
    const start = performance.now(),
      { g } = this
    this.time += dt
    this.searches = 0
    this.player.copy(g.player.body.position)
    this.waves.update()
    if (this.done) return
    this.group.sample()
    if (this.time >= this.scan) {
      this.scan = this.time + 0.16
      this.risks = []
      for (const [b, f] of g.destruction!.debris.fragments) {
        if (b.velocity.lengthSquared() > 36 || f.whole)
          this.risks.push(new V().copy(b.position).addScaledVector(b.velocity, 0.35))
      }
    }
    const jammers = [...this.units.values()].filter(
      (e) => e.kind === 'Nullifier' && !e.dead && e.specialEnd > this.time,
    )
    const jam = (p: V) =>
      jammers.some((e) => e.pos.distanceToSquared(p) < (skills.jam.radius + (e.enhanced ? 2 : 0)) ** 2)
    this.suppressed = jam(this.player) || !!g.stage?.late?.suppressed(this.player)
    for (const e of this.units.values()) {
      if (e.dead) continue
      g.fields!.register(
        e.body,
        Math.min(
          e.anchored ? 1 : 0.9,
          Math.max(0, e.resist - (e.effects.weak > this.time && !e.anchored ? 0.22 : 0)) +
            (jam(e.pos) ? 0.16 : 0),
        ),
      )
      this.controller.step(e)
      e.grounded = false
    }
    this.combat.update()
    this.aiMs = performance.now() - start
  }
  contacts() {
    const { g } = this,
      impact = g.combat!.abilities.impact
    for (const c of g.physics.world.contacts) {
      if (!c.enabled) continue
      const { bi, bj, ni } = c
      const a = this.units.get(bi),
        b = this.units.get(bj)
      const player = bi === g.player.body ? bj : bj === g.player.body ? bi : undefined
      if (!a && !b && !player && !impact.sources.has(bi) && !impact.sources.has(bj)) continue
      if (a && a.up.dot(ni) < -0.55) a.grounded = true
      if (b && b.up.dot(ni) > 0.55) b.grounded = true
      const speed = impact.normalSpeed(bi, bj, ni)
      if (speed > 9 && this.time > this.nextNoise) {
        this.nextNoise = this.time + 0.18
        this.perception.hear(new V().copy(bi.position).add(c.ri), 17)
      }
      if (a || b || player)
        g.battle!.contact(bi, bj, speed, impact.relativeSpeed, new V().copy(bi.position).add(c.ri))
    }
  }
  private nextNoise = 0
  after() {
    for (const e of this.units.values()) if (e.dead) this.remove(e)
    if (this.g.campaign) return
    if (this.damage.health <= 0) this.finish(false)
    else if (this.g.battle!.timed && this.time >= cfg.duration - 1e-7) this.finish(true)
  }
  draw(dt: number) {
    this.fx.update(dt)
  }
}
