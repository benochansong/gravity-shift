import { prefs } from '../presentation/Settings'
import { factor } from '../progression/Session'
import { Vector3 as V } from 'three'
import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { EnemyBase } from '../enemies/EnemyBase'
import type { Source } from '../combat/ImpactSystem'
import type { DestructibleObject, Hit } from '../destruction/DestructibleObject'
import { balance as cfg, tier } from './CombatBalanceConfig'
import {
  DamageSystem,
  calculate,
  weakPoint,
  type Motion,
  type DamageKind,
  type DamageEvent,
} from './DamageSystem'
import { ComboTracker, recipes } from './ComboTracker'
import { EnergySystem } from './EnergySystem'
import { Cells } from './Cells'
import { CombatHUD } from './CombatHUD'
import { config } from '../config/GameConfig'
const dt = config.step
const stats = () => ({
  ultimate: 0,
  dealt: 0,
  impact: 0,
  blocks: 0,
  dodges: 0,
  broken: 0,
  clean: 0,
  waves: 0,
  peakChain: 0,
  lastDamage: -100,
  points: 0,
  record: false,
  grade: 'D',
  diversity: new Set<string>(),
})
export class CombatManager {
  energy = new EnergySystem()
  damage = new DamageSystem()
  combo = new ComboTracker()
  stats = stats()
  cells: Cells
  hud: CombatHUD
  armorUntil = 0
  armed = -10
  shiftAt = -10
  dashAt = -10
  airborneDash = -10
  lastCombat = -10
  engaged = false
  lastWaveLoss = 0
  lastCharge = ''
  hitScale = 1
  noSlow = false
  numbers = true
  details = false
  debug = false
  private activePairs = new Set<string>()
  private previous = new Set<string>()
  private counters = new Map<
    number,
    { hits: Set<number>; kills: number; gauge: number; expiry: number; zero: number; chain: boolean }
  >()
  private dot = new WeakMap<object, Source>()
  private recentHit = new Map<DamageKind, number>()
  private serial = 0
  private dashSource?: Source
  private pulled?: Body
  private freeze = 0
  private nextSlow = 0
  private previousRank = 0
  private evasion?: { time: number; position: V; paid: boolean }
  get m() {
    return this.g.enemies!
  }
  get time() {
    return this.m.time
  }
  get rules() {
    return tier(this.m.level.name)
  }
  get impact() {
    return this.g.combat!.abilities.impact
  }
  get advanced() {
    return this.g.advanced!
  }
  get mastery() {
    return this.g.map === 'mastery'
  }
  get timed() {
    return this.mastery && this.m.waves.challenge
  }
  get status() {
    const m = this.m
    return m.damage.health <= 0
      ? 'DEAD'
      : m.time < 0.18
        ? 'RESPAWNING'
        : m.damage.health <= 25
          ? 'CRITICAL HEALTH'
          : m.time - this.stats.lastDamage < 0.2
            ? 'DAMAGED'
            : this.g.controller.state.locked
              ? 'STAGGERED'
              : 'NORMAL'
  }
  constructor(
    readonly g: Game,
    signal: AbortSignal,
  ) {
    this.energy.mods = g.upgrades
    this.cells = new Cells(this)
    this.hud = new CombatHUD(this, signal)
  }
  reset() {
    this.energy = new EnergySystem()
    this.energy.mods = this.g.upgrades
    this.damage = new DamageSystem()
    this.combo = new ComboTracker()
    this.stats = stats()
    this.activePairs.clear()
    this.previous.clear()
    this.counters.clear()
    this.recentHit.clear()
    this.dot = new WeakMap()
    this.lastCharge = ''
    this.dashSource = this.pulled = this.evasion = undefined
    this.shiftAt = this.dashAt = this.airborneDash = this.armed = this.lastCombat = -10
    this.hitScale = 1
    this.engaged = false
    this.armorUntil = this.lastWaveLoss = this.freeze = this.nextSlow = this.previousRank = 0
    this.cells.reset()
    this.hud.reset()
  }
  private counter(id: number) {
    let n = this.counters.get(id)
    if (!n) {
      n = { hits: new Set(), kills: 0, gauge: 0, expiry: this.time + 16, zero: 0, chain: false }
      this.counters.set(id, n)
    }
    return n
  }
  charge(value: number, reason: string, src?: Source) {
    const gauge = this.advanced.gauge
    if (src?.ability === 'collapse' || this.advanced.collapse.running || gauge.full) return
    value *= this.g.upgrades.gauge
    if (src) {
      const c = this.counter(src.root ?? src.id)
      value = Math.min(value, 12 - c.gauge)
      c.gauge += value
    }
    if (value <= 0) return
    this.lastCharge = reason
    gauge.value = Math.min(100, gauge.value + value)
    if (gauge.full) {
      this.advanced.audio.play('ready')
      this.hud.notify('GRAVITY COLLAPSE READY', 5)
    }
  }
  mark(tag: string, target = 0, root = 0, src?: Source) {
    const r = this.combo.mark(tag, this.time, target, root)
    if (r) this.bonus(r.name, r.points, root, src)
  }
  bonus(name: string, points: number, root: number, src?: Source) {
    const paid = this.combo.paidPoints(root)
    if (!root || !this.combo.grant(name, root, this.time, points)) return
    this.impact.score += Math.round((points - paid) * this.combo.multiplier)
    this.combo.raise(Math.min(800, points * 0.7) - Math.min(800, paid * 0.7))
    if (!this.combo.unique.has(name)) {
      this.combo.unique.add(name)
      if (!paid && src?.ability !== 'collapse') this.energy.add(5, name, this.time)
    }
    this.charge((points > 850 ? 10 : 5) - (paid > 850 ? 10 : paid ? 5 : 0), name, src)
    this.hud.notify(name, 4)
    this.slow(0.09)
  }
  legacy(name: string, points: number, src: Source) {
    if (name === 'TOTAL COLLAPSE' || recipes.some((r) => r.name === name)) return
    this.bonus(name, points, src.root ?? src.id, src)
  }
  private slow(duration: number) {
    if (this.noSlow || this.time < this.nextSlow || this.g.combat!.fx.reduced) return
    this.freeze = prefs.hitstop ? duration : 0
    this.nextSlow = this.time + 0.42
  }
  get speed() {
    return this.freeze > 0 ? 0.36 : 1
  }
  shift(reverse: boolean) {
    this.evade()
    this.shiftAt = this.time
    const src = this.impact.source('shift')
    for (const o of this.g.physics.objects)
      if (o.body.mass && !this.g.advanced?.owns(o.body) && !this.impact.sources.has(o.body))
        this.impact.sources.set(o.body, src)
    for (const e of this.m.units.values()) {
      if (!e.grounded) this.mark('turn', e.id)
      if (reverse) this.mark('reverse', e.id)
    }
    if (this.g.physics.gravity.index === 1) this.mark('up')
  }
  dash() {
    this.evade()
    this.dashAt = this.time
    this.dashSource = this.impact.source('dash')
    this.mark('dash')
    if (!this.g.player.grounded) {
      this.airborneDash = this.time
      this.mark('dashAir')
    }
  }
  pull(b: Body) {
    this.pulled = b
    this.mark('pull', b.id)
  }
  launch(b: Body, src: Source) {
    if (b === this.pulled && this.time - this.airborneDash < 6) this.mark('launch', b.id, src.id)
    this.pulled = undefined
    const e = this.m.units.get(b)
    if (e) e.effects.lock = this.time + 1.25
  }
  shield() {
    this.armed = this.time
    if ([...this.advanced.shield.slots.keys()].some((b) => this.g.destruction!.debris.fragments.has(b)))
      this.mark('scrap')
  }
  defense(block: boolean) {
    const tag = block ? 'block' : 'dodge'
    if (block) {
      if (this.time - this.armed > 0.3 + this.g.upgrades.guard) return
      this.armed = -10
      this.stats.blocks++
      this.mark(tag)
    } else {
      this.stats.dodges++
      this.g.campaign?.session.dodge()
    }
    this.lastCombat = this.time
    this.energy.add(
      block ? (this.g.upgrades.r[13] === 3 ? 12 : 6) : 4 + this.g.upgrades.dodge,
      tag,
      this.time,
    )
    this.charge(block ? 3 : 2, tag)
    this.impact.score += this.combo.hit(this.time, this.rules.window, tag, cfg.points[tag])
    this.hud.notify(block ? 'PERFECT BLOCK' : 'PERFECT DODGE', 4)
    this.g.presentation?.cue(block ? 'block' : 'dodge', undefined, 4)
    this.slow(0.115)
  }
  private evade() {
    this.evasion = { time: this.time, position: new V().copy(this.g.player.body.position), paid: false }
  }
  dodge(near: (p: V) => boolean) {
    const x = this.evasion
    if (
      !x ||
      x.paid ||
      this.time - x.time > 0.2 ||
      this.stats.lastDamage >= x.time ||
      !near(x.position) ||
      near(this.m.player)
    )
      return
    if (x.position.distanceTo(this.m.player) < 0.45) return
    x.paid = true
    this.defense(false)
  }
  receive(
    base: number,
    kind: DamageKind,
    from?: EnemyBase,
    area = false,
    motion?: Motion,
    id = 'incoming' + ++this.serial,
  ) {
    const start = performance.now()
    const m = this.m
    if (m.done || m.god || m.damage.health <= 0 || !this.damage.accept(id, this.time, 0.4)) return false
    if ((this.recentHit.get(kind) ?? 0) > this.time) return false
    const slots = this.advanced.shield.slots.size
    const shield = area ? 1 - 0.35 * Math.min(1, slots / 6) : 1
    const scale =
      (kind === 'environment' ? 1 - this.g.upgrades.resist : 1) *
      (from ? m.level.damage : 1) *
      shield *
      (this.armorUntil > this.time ? 0.65 : 1)
    const ev = calculate(
      {
        id,
        attacker: from?.body.id ?? -1,
        target: this.g.player.body.id,
        kind,
        ability: from?.kind ?? kind,
        point: m.player.clone(),
        direction: from ? m.player.clone().sub(from.pos).normalize() : new V(),
        base,
        motion,
      },
      cfg.player.armor,
      cfg.player.gravity,
      cfg.player.impact + this.g.upgrades.resist,
      1,
      scale,
      motion ? 32 : 100,
    )
    const prior = m.damage.health
    if (!ev.final || !m.damage.hurt(ev.final, kind === 'energy' ? 0.2 : 0.32)) return false
    ev.final = prior - m.damage.health
    this.damage.log(ev)
    this.recentHit.set(kind, this.time + (motion ? 0.4 : 0.25))
    this.hud.number(ev, true)
    this.damage.ms += performance.now() - start
    return true
  }
  hurt() {
    this.stats.lastDamage = this.lastCombat = this.time
    this.combo.hurt()
  }
  field(e: EnemyBase) {
    const field = this.g.physics.gravity.resolver.field(e.body)
    const status = e.effects
    if (!e.grounded) {
      if (this.g.physics.gravity.index === 1 && e.body.velocity.y > 2) this.mark('lift', e.id)
      if (this.time - this.shiftAt < 4 && e.body.velocity.length() > 4) this.mark('falling', e.id)
    }
    if (!field) return
    const kind = field.kind
    if (kind === 'zero' && !e.grounded) this.mark('float', e.id)
    if (kind === 'local' && field.direction.y > 0.9 && e.body.velocity.y > 2) this.mark('lift', e.id)
    if (kind === 'crush' && field.direction.y < -0.8) this.mark('down', e.id)
    if (kind !== 'crush' && kind !== 'hole' && kind !== 'collapse') return
    if (kind === 'collapse' && this.advanced.collapse.phase !== 2) return
    let src = this.dot.get(field)
    if (!src) {
      src = kind === 'crush' ? this.impact.sources.get(e.body) : this.advanced.volume?.source
      if (!src || src.ability !== kind) src = this.impact.source(kind)
      this.dot.set(field, src)
    }
    if (status.volume === src.id && this.time - status.lastTick < 0.5 - 1e-6) return
    status.volume = src.id
    status.lastTick = this.time
    const c = cfg.damage
    const dps =
      kind === 'crush'
        ? c.crush + (c.fullCrush - c.crush) * ('power' in field ? field.power : 1)
        : kind === 'hole'
          ? c.hole
          : 28
    this.m.damage.hit(e, dps * 0.5, 'tick' + src.id + '/' + ++this.serial, undefined, src)
  }
  enemy(
    e: EnemyBase,
    base: number,
    key: string,
    point?: V,
    src?: Source,
    motion?: Motion,
    kind?: DamageKind,
  ) {
    const id = e.body.id + '/' + key
    if (e.dead || this.m.done || !this.damage.accept(id, this.time, motion ? 0.4 : 7)) return
    const ability = src?.ability ?? (kind || 'environment')
    if (this.g.trial?.kind === 'master' && this.g.trial.index === 1 && ability !== 'throw') return
    const type =
      kind ??
      (ability === 'collapse'
        ? 'ultimate'
        : ability === 'crush'
          ? 'crush'
          : ability === 'hole' || ability === 'burst'
            ? 'hole'
            : src
              ? 'gravity'
              : 'environment')
    const p = point ?? e.pos
    const weak = point ? weakPoint(e, point, this.time) : 1
    const armor = cfg.armor[e.kind] * (e.effects.armor > this.time ? 0.4 : 1)
    const gravity = e.anchored ? 0.25 : this.g.fields!.resistanceOf(e.body)
    const ev = calculate(
      {
        id,
        attacker: src ? this.g.player.body.id : -1,
        target: e.body.id,
        ability,
        kind: type,
        base,
        source: src,
        point: p.clone(),
        direction: e.pos
          .clone()
          .sub(point ?? this.m.player)
          .normalize(),
        motion,
        chain: src?.count ?? 0,
        periodic: key.startsWith('tick'),
      },
      armor,
      gravity,
      e.spec.impact,
      weak > 1 ? weak + this.g.upgrades.critical : weak,
      this.hitScale * factor(this.g.upgrades, ability, !!motion),
      ability === 'collapse' ? 455 : 350,
    )
    this.damage.limit(ev, this.time)
    if (!ev.final) return
    ev.final = Math.min(e.hp, ev.final)
    return ev
  }
  scored(e: EnemyBase, ev: DamageEvent, broken: boolean) {
    const { source: src, final, critical, motion, ability } = ev
    const id = src?.root ?? src?.id ?? 0
    e.effects.apply(e, this.time, final, critical, broken)
    if (critical || broken) {
      this.hud.notify(broken ? 'ARMOR BREAK' : 'CRITICAL HIT', 3)
      this.g.sound.tone(930, 225, 0.065, 0.16, 'triangle')
    }
    this.hud.number(ev, false)
    this.damage.log(ev)
    if (!src) return
    const oldScore = this.impact.score,
      oldEnergy = this.energy.value
    this.lastCombat = this.time
    this.stats.dealt += final
    if (motion) this.stats.impact = Math.max(this.stats.impact, final)
    const c = this.counter(id)
    const fresh = !c.hits.has(e.id)
    c.hits.add(e.id)
    if (e.dead) c.kills++
    const air = !e.grounded && !e.anchored && e.home.distanceTo(e.body.position) > 0.25
    const rubble = ev.kind === 'debris' || ev.kind === 'structural'
    const chain = (ev.chain ?? 0) > 0
    if (motion) {
      if (ability === 'throw' && air && motion.speed >= 14) this.mark('aerial', e.id, id, src)
      if (final >= 31 && motion.speed >= 9) this.mark('land', e.id, id, src)
      if (rubble) {
        this.mark('debris', e.id, id, src)
        this.mark('rubbleHit', e.id, id, src)
      }
    }
    if (
      ability === 'wave' &&
      src.power === 1 &&
      this.g.physics.gravity.resolver.field(e.body)?.kind === 'zero' &&
      fresh &&
      ++c.zero >= 2
    )
      this.mark('doubleWave', e.id, id, src)
    if (ability === 'shield' && e.dead) {
      this.mark('orbitKill', e.id, id, src)
      if (c.kills >= 2) this.mark('multiKill', e.id, id, src)
    }
    if (ability === 'collapse' && c.kills >= 2) this.mark('finish', e.id, id, src)
    const valid = fresh && c.hits.size <= 10
    const worth =
      final +
      (e.dead ? cfg.kills[e.kind] : 0) +
      (broken ? cfg.points.break : 0) +
      (rubble && fresh ? cfg.points.environment : 0)
    if (valid) {
      this.stats.diversity.add(ability)
      this.impact.score += this.combo.hit(this.time, this.rules.window, ability, worth, {
        critical,
        air,
        chain,
        debris: rubble || !!motion,
        structure: rubble,
        wall: this.g.player.up.y < 0.5,
        clean: this.time - this.stats.lastDamage > 6,
      })
    } else if (e.dead || broken) this.impact.score += Math.round((worth - final) * this.combo.multiplier)
    if (valid || e.dead || broken) {
      const heavy = e.kind === 'Guardian',
        normal = e.kind === 'Soldier' || e.kind === 'Drone'
      const gain = e.dead
        ? heavy
          ? 10
          : normal
            ? 5
            : 8
        : critical || final >= 66
          ? 5
          : motion && final >= 31
            ? 3
            : final >= 15
              ? 2
              : 1
      this.charge(gain, ability, src)
      if (ability !== 'collapse') {
        if (e.dead) this.energy.add(heavy ? 15 : normal ? 9 : 12, e.kind, this.time)
        else if (broken) this.energy.add(5, '장갑 파괴', this.time)
      }
      if (e.dead && ability !== 'collapse') this.cells.drop(e)
    }
    if (
      (e.dead && this.m.waves.left === 1) ||
      critical ||
      ability === 'burst' ||
      (ability === 'collapse' && e.dead)
    )
      this.slow(ability === 'collapse' ? 0.12 : ability === 'burst' ? 0.09 : 0.07)
    ev.energy = this.energy.value - oldEnergy
    ev.score = this.impact.score - oldScore
  }
  chain(src: Source) {
    if (!src.count) return
    this.stats.peakChain = Math.max(this.stats.peakChain, src.count)
    const root = src.root ?? src.id
    if (src.ability === 'burst' && src.count >= 2) this.mark('chain', 0, root, src)
    if (src.count === 5 && src.ability !== 'shift' && src.ability !== 'zero' && src.ability !== 'local') {
      this.hud.notify('CHAIN REACTION', 2)
      if (src.ability !== 'collapse') {
        this.energy.add(10, '연쇄', this.time)
        this.charge(12, '연쇄', src)
      }
      this.slow(0.09)
    }
    if (src.count === 10) this.hud.notify('MASS DESTRUCTION', 3)
  }
  structure(n: DestructibleObject, hit: Hit, amount: number) {
    if (!hit.source) return
    const start = performance.now()
    const src = hit.source,
      id = 'structure/' + n.id + '/' + hit.id
    if (!this.damage.accept(id, this.time)) return
    const ev = calculate(
      {
        id,
        attacker: this.g.player.body.id,
        target: n.fixed.body.id,
        kind: 'structural',
        ability: src.ability,
        point: hit.point.clone(),
        direction: hit.direction.clone(),
        source: src,
        base: hit.amount,
        chain: hit.depth,
      },
      0,
      0,
      0,
    )
    ev.final = amount
    this.damage.log(ev)
    this.damage.ms += performance.now() - start
  }
  destroy(n: DestructibleObject, large: boolean) {
    const src = n.prior?.source
    if (!src) return
    const id = src.root ?? src.id
    this.stats.broken++
    this.mark('break')
    if (n.support) this.mark('support')
    if (n.detached || large) {
      this.mark('collapse')
      if (src.ability === 'burst') this.mark('more', 0, id, src)
    }
    if (src.ability !== 'shift' && this.stats.broken <= 20) this.charge(1, '구조물', src)
  }
  wave() {
    const loss = this.m.damage.taken,
      clean = loss === this.lastWaveLoss
    this.stats.waves++
    if (clean) this.stats.clean++
    this.lastWaveLoss = loss
    this.impact.score += cfg.points.wave + (clean ? cfg.points.clean : 0)
    this.hud.notify(clean ? 'FLAWLESS WAVE' : 'WAVE CLEAR', 3)
  }
  contact(a: Body, b: Body, speed: number, relative: number, point: V) {
    const pair = a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id
    if (this.activePairs.has(pair)) return
    this.activePairs.add(pair)
    if (this.previous.has(pair) || speed < cfg.damage.minimum) return
    const { g, m, impact } = this,
      player = g.player.body,
      other = a === player ? b : b === player ? a : undefined
    const sa = impact.sources.get(a),
      sb = impact.sources.get(b)
    let src = sa && (!sb || sa.id >= sb.id) ? sa : sb
    const frag = g.destruction!.debris.fragments.get(a) ?? g.destruction!.debris.fragments.get(b)
    if (!src && frag?.hit.source && impact.valid(frag.hit.source)) src = frag.hit.source
    const mass = 1 / (a.invMass + b.invMass)
    const motion = {
      mass,
      speed,
      relative,
      material: frag?.node.spec.metal ? 1.1 : frag?.node.material === 'glass' ? 0.68 : 1,
    }
    if (other) {
      const e = m.units.get(other)
      if (e && this.dashSource && g.controller.remaining && speed >= 12) {
        m.damage.hit(
          e,
          Math.min(cfg.damage.dash, speed),
          'dash' + this.dashSource.id,
          point,
          this.dashSource,
          undefined,
          'impact',
        )
        return
      }
      if (e || this.advanced.shield.has(other) || g.combat!.abilities.held?.body === other) return
      const thrown = m.combat.thrown.delete(other)
      if (!other.mass) {
        if (speed > cfg.damage.fallThreshold && this.time - this.shiftAt > 3.4 && !g.controller.remaining)
          this.receive(Math.min(24, speed - 25), 'fall')
      } else if (thrown || (speed > 9 && (!src || (other.mass >= 45 && m.level.name !== 'EASY')))) {
        this.receive(
          0,
          frag ? 'debris' : 'impact',
          undefined,
          false,
          { ...motion, material: motion.material * (thrown ? 0.55 : src ? 0.13 : 0.26) },
          'contact' + pair,
        )
      }
      return
    }
    const apply = (e: EnemyBase | undefined, object: Body) => {
      if (!e || e.dead || (!object.mass && !src)) return
      const key = 'contact' + pair + '/' + (src?.id ?? 0)
      m.damage.hit(e, 0, key, point, src, motion, frag?.whole ? 'structural' : frag ? 'debris' : 'impact')
    }
    apply(m.units.get(a), b)
    apply(m.units.get(b), a)
  }
  before() {
    this.damage.ms = 0
    this.freeze = Math.max(0, this.freeze - dt)
    const p = this.previous
    this.previous = this.activePairs
    this.activePairs = p
    this.activePairs.clear()
    const { m, energy, advanced } = this
    const a = this.g.combat!.abilities
    if (a.held && !energy.use(cfg.cost.pull * dt)) a.action('Drop')
    if (advanced.shield.active && !energy.use(cfg.cost.orbit * dt)) advanced.shield.stop()
    this.engaged = !!this.g.boss || (m.units.size > 0 && this.time - this.lastCombat < 5)
    if (!this.engaged)
      for (const unit of m.units.values())
        if (unit.target) {
          this.engaged = true
          break
        }
    energy.tick(
      dt,
      this.engaged,
      this.rules.regen * (this.g.trial?.kind === 'master' && this.g.trial.index === 7 ? 0.25 : 1),
    )
    this.combo.tick(this.time, dt, this.engaged)
    this.cells.tick()
    const fields = this.g.fields!.fields
    for (const f of fields)
      if (!f.hostile && f.targets.size > 0) {
        if (f.kind === 'zero') this.mark('zero')
        if (f.kind === 'local') this.mark('field')
      }
    const h = advanced.hole
    if (h.active && h.targets.size) {
      this.mark('absorb')
      if (h.targets.size >= 2) this.mark('mass')
      if ([...h.targets].some((b) => this.g.destruction!.debris.fragments.has(b))) this.mark('swallow')
    }
    if (this.combo.grade === 6 && this.previousRank !== 6) {
      this.hud.notify('GRAVITY GOD', 6)
      this.g.sound.tone(420, 1480, 0.12, 0.52)
      this.slow(0.12)
    }
    this.previousRank = this.combo.grade
    if (this.counters.size > 48)
      for (const [id, c] of this.counters) if (c.expiry < this.time) this.counters.delete(id)
  }
  finish(success: boolean) {
    const { m, stats: s, combo: c } = this
    const value =
      Math.min(3800, m.score / 12) +
      c.best * 350 +
      s.diversity.size * 150 +
      (success ? 950 : 0) +
      (c.goal ? 700 : 0) -
      Math.min(1300, m.damage.taken * 3)
    s.grade =
      cfg.ranks[Math.min(success ? 6 : 4, Math.max(0, cfg.thresholds.filter((t) => value >= t).length - 1))]
    const practice = m.practice || this.advanced.gauge.debug
    s.record = !practice && m.waves.challenge && m.score > m.waves.best
    if (m.waves.challenge && !practice) {
      s.points = Math.min(
        500,
        Math.floor(m.score / 1000) +
          s.waves * 3 +
          (success ? 25 : 0) +
          cfg.ranks.indexOf(s.grade) * 4 +
          (c.goal ? 30 : 0),
      )
      try {
        const key = 'gravity-shift.rewards.v1'
        const old = JSON.parse(localStorage.getItem(key) || '{}')
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            total: (Number(old.total) || 0) + s.points,
            last: {
              ...s,
              diversity: [...s.diversity],
              score: m.score,
              mode: this.g.map,
              difficulty: m.level.name,
            },
          }),
        )
      } catch {}
    }
    this.counters.clear()
    this.activePairs.clear()
    this.previous.clear()
    this.recentHit.clear()
    this.cells.clear()
    if (document.pointerLockElement) document.exitPointerLock()
  }
}
