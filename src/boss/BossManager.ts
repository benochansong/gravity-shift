import { factor, scale } from '../progression/Session'
import * as T from 'three'
import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { BossPort, encounter } from '../campaign/BossEncounter'
import { config } from '../config/GameConfig'
import { BossModel, type Part } from './BossModel'
import { bosses, difficulty, stepPhase, multiplier } from './BossConfig'
import { BossArena } from './BossArena'
import { BossAttacks } from './BossAttacks'
import { award, type Run } from './BossRewards'
import { BossHUD } from './BossHUD'
import { mountLab } from './BossLab'
const V = T.Vector3,
  dt = config.step
type State =
  | 'INACTIVE'
  | 'INTRO'
  | 'IDLE'
  | 'TRACKING'
  | 'REPOSITION'
  | 'ATTACK_WINDUP'
  | 'ATTACK_EXECUTE'
  | 'ATTACK_RECOVERY'
  | 'DEFENDING'
  | 'STAGGERED'
  | 'WEAKPOINT_EXPOSED'
  | 'PHASE_TRANSITION'
  | 'ARENA_RECONFIGURATION'
  | 'OVERLOAD'
  | 'DEFEATED'
  | 'OUTRO'
  | 'CLEANUP'
export class BossManager implements BossPort {
  readonly spec
  readonly rules
  readonly model: BossModel
  readonly arena: BossArena
  readonly attacks: BossAttacks
  readonly hud: BossHUD
  readonly lab: boolean
  event?: ReturnType<typeof encounter>
  time = 0
  state: State = 'INTRO'
  until = 0
  duration = 0
  hp: number
  max: number
  index = 0
  broken = 0
  possible: number
  ultimate = 0
  ai = true
  exposeUntil = 0
  overload = 0
  destination?: T.Vector3
  player = new V()
  ms = 0
  run?: Run
  reward?: ReturnType<typeof award>
  private charged = false
  private hole = false
  private latch = false
  private timed = 0
  private lastBeat = 0
  private stageChanges = 0
  private physical = new WeakMap<Body, number>()
  private dashUntil = 0
  private ray = new T.Ray()
  private hitPoint = new V()
  private lastDebris = -10
  private volleys = new WeakMap<object, number>()
  private dir = new V()
  private saved = false
  history: number[] = []
  constructor(public g: Game) {
    this.spec = bosses.find((s) => s.id === g.stage!.zone.elite)!
    this.rules = difficulty(g.progress!.difficulty)
    if (g.cycle || (g.trial?.kind === 'endless' && g.trial.round >= 40) || g.trial?.kind === 'master')
      this.rules.tier = Math.max(2, this.rules.tier)
    this.lab = g.map === 'boss'
    Object.assign(this.rules, scale(g, this.rules))
    this.max = this.hp = Math.round(this.spec.hp * this.rules.hp)
    if (g.stage!.late) {
      g.stage!.late.art.aura.visible = false
      if (this.spec.stage === 10) g.stage!.late.art.rotor.visible = false
    }
    this.model = new BossModel(g, this.spec)
    this.possible = this.model.parts.filter((p) => p.max).length
    this.arena = new BossArena(this)
    this.attacks = new BossAttacks(this)
    this.hud = new BossHUD(this)
    if (this.lab) mountLab(this)
  }
  get phase() {
    return this.spec.phases[this.index]
  }
  get final() {
    return this.index === this.spec.phases.length - 1
  }
  get tracking() {
    return this.state === 'TRACKING' || this.state === 'REPOSITION'
  }
  get anchored() {
    return this.state === 'DEFENDING' || this.state === 'STAGGERED' || this.state === 'WEAKPOINT_EXPOSED'
  }
  get exposed() {
    return this.final || this.time < this.exposeUntil || this.broken >= Math.ceil(this.possible * 0.65)
  }
  get resist() {
    return Math.max(
      0.06,
      this.spec.resist -
        this.index * 0.024 -
        this.broken * 0.075 -
        (this.exposed ? 0.29 : 0) -
        (this.overload > this.time ? 0.18 : 0) -
        this.links * 0.045,
    )
  }
  get links() {
    return this.g.stage!.late?.links.filter((n) => n.removed).length ?? 0
  }
  get wind() {
    return this.state === 'ATTACK_WINDUP' ? 1 - Math.max(0, this.until - this.time) / this.duration : 0
  }
  get swing() {
    return this.state === 'ATTACK_EXECUTE'
      ? Math.sin((Math.PI * (this.until - this.time)) / this.duration)
      : 0
  }
  get aim() {
    return this.attacks.current ? this.attacks.aim : undefined
  }
  get slow() {
    return this.hole || this.broken >= 2
  }
  get live() {
    return !!this.event && !this.run && this.state !== 'CLEANUP' && this.hp > 0
  }
  // The intro runs on the campaign clock while normal physics is suspended.
  preview(u: number) {
    const { g, model, spec } = this,
      camera = g.view.camera
    g.player.model.visible = false
    const reduced = g.combat!.fx.reduced || !g.view.smooth
    const orbit = reduced ? 0 : Math.sin((u - 0.5) * 2.8)
    const k = spec.stage
    const rise =
      k === 3
        ? -6 + 10 * u
        : k === 4
          ? 14 - 19 * u
          : k === 6
            ? 12 * Math.sin(u * 3) - 6
            : k === 9
              ? 8 * Math.cos(4 * u)
              : 4 - 7 * u
    camera.position.set(
      orbit * (k === 4 ? 19 : 12),
      model.altitude + (reduced ? 1 : rise),
      k === 10 ? 29 : k === 9 ? 28 - 11 * u : 22 - 6 * u,
    )
    camera.lookAt(model.pos)
    model.rings.forEach((ring, i) => ring.rotation.set(i * 0.6 + u, i * 0.47 + u * 2, u * 4))
    if (spec.stage !== 10) return
    const axis = [0, 1, 2, 4, 3, 5][Math.min(5, Math.floor(u * 6))]
    if (g.physics.gravity.set(axis)) g.hud.direction()
    const lift = Math.sin(u * Math.PI)
    for (const { body, model: object } of g.physics.objects) {
      object.position.copy(body.position).addScaledVector(g.physics.gravity.up, -2 * lift)
      object.position.y += lift * (7 + (body.id % 5))
    }
    model.shell.scale.setScalar(0.4 + 0.6 * Math.min(1, u * 2))
  }
  restorePreview() {
    this.g.player.model.visible = true
    const { g, model } = this
    if (g.physics.gravity.set(g.stage!.cp.gravity)) g.hud.direction()
    for (const o of g.physics.objects) o.sync(1)
    model.shell.scale.setScalar(1)
  }
  start(event: ReturnType<typeof encounter>) {
    if (this.event) return
    event.phases = this.spec.phases.map((p) => p.name)
    event.weakPoints = this.model.parts.filter((p) => p.max || p.kind === 'core').map((p) => p.sphere.center)
    this.event = event
    this.player.copy(this.g.player.body.position)
    event.health.fraction = this.hp / this.max
    this.arena.enter()
    this.history.push(this.index)
    if (this.index) this.arena.phase()
    this.hud.say('BOSS ENCOUNTER', 2.2)
    this.enter('IDLE', 1.25)
  }
  enter(state: State, duration: number) {
    this.state = state
    this.duration = duration
    this.until = this.time + duration
  }
  expose(seconds: number, final = false) {
    this.attacks.stop()
    const d = Math.max(2, seconds * this.rules.expose) + (final ? 0.75 : this.spec.stage === 3 ? 0.5 : 0.25)
    this.exposeUntil = this.time + d
    if (final) this.overload = this.exposeUntil
    this.hud.say(final ? 'CORE OVERLOAD · X 또는 집중 공격' : 'WEAKPOINT EXPOSED', d)
    this.enter('WEAKPOINT_EXPOSED', d)
  }
  hit(p: Part, base: number, type: string, physical = false) {
    if (p.owner) p = p.owner
    if (!this.live || !this.model.bodyMap.has(p.body) || !Number.isFinite(base) || base <= 0) return 0
    const g = this.g,
      combat = g.battle!
    const critical = p.kind === 'weak' || (p.kind === 'core' && this.exposed)
    const armor = this.state === 'DEFENDING' && !critical ? 0.48 : 1
    const modifier = multiplier(p.kind, this.exposed, this.time < this.overload)
    const gravity = physical ? 1 : 1 - this.resist * 0.65
    const damage = Math.min(
      this.hp,
      Math.max(
        1,
        Math.round(
          base *
            factor(g.upgrades, type, physical) *
            (critical ? Math.min(2.5, modifier + g.upgrades.critical) : modifier) *
            gravity *
            armor *
            (1 + this.links * 0.09),
        ),
      ),
    )
    if (critical) g.campaign?.session.add('weak')
    this.hp -= damage
    this.event!.health.fraction = this.hp / this.max
    this.model.stagger = 0.14
    if (physical && damage > 90 && !g.combat!.fx.reduced) g.combat!.slowMotion()
    this.model.drift.addScaledVector(
      this.dir.copy(this.model.pos).sub(this.player).normalize(),
      Math.min(6, damage * 0.045) * (1 - this.resist),
    )
    combat.stats.dealt += damage
    if (p.max) {
      p.hp = Math.max(0, p.hp - base * (physical ? 1.4 : 1))
      if (!p.hp) {
        this.model.detach(p)
        this.broken++
        this.attacks.stop()
        this.exposeUntil = this.time + Math.max(2.3, 4 * this.rules.expose)
        if (!this.transitioning) this.enter('STAGGERED', 1.2)
        this.hud.say('ARMOR BREAK · ' + p.name, 2)
        g.sound.tone(680, 48, 0.12, 0.32, 'sawtooth')
        combat.charge(7, '장갑 파괴')
      }
    }
    combat.lastCombat = combat.time
    combat.impact.score += combat.combo.hit(combat.time, combat.rules.window, type, damage, {
      critical,
      debris: physical,
      air: !g.player.grounded,
      wall: g.player.up.y < 0.5,
    })
    if (g.campaign!.has('collapse') && type !== 'collapse') combat.charge(physical ? 3 : 1, '보스 타격')
    if (type !== 'field') combat.energy.add(critical ? 3 : 1, '약점')
    this.hud.damage(damage, p, critical)
    g.combat!.fx.hit(p.sphere.center, critical ? 3 : 1, 1)
    if (critical || physical) g.sound.tone(critical ? 960 : 360, 120, 0.055, 0.13, 'triangle')
    return damage
  }
  burst(push: boolean, power: number, range: number) {
    if (!this.live) return
    const g = this.g,
      cam = g.view.camera
    this.ray.set(cam.position, cam.getWorldDirection(this.dir))
    const origin = this.player.copy(g.player.body.position)
    let best: Part | undefined,
      near = Infinity
    for (const p of this.model.bodyMap.values()) {
      const s = p.sphere
      if (origin.distanceTo(s.center) > range + s.radius) continue
      let d = origin.distanceTo(s.center)
      if (push) {
        const h = this.ray.intersectSphere(s, this.hitPoint)
        if (!h) continue
        d = cam.position.distanceTo(h)
        if (g.physics.collisions.cameraLimit(cam.position, this.ray.direction, d) < d - 0.3) continue
      } else if (!g.enemies!.perception.clear(origin, s.center)) continue
      if (d < near) {
        best = p
        near = d
      }
    }
    if (best) this.hit(best, push ? 21 : 55 + power * 115, push ? 'push' : 'wave')
  }
  contacts() {
    if (!this.live) return
    const g = this.g
    for (const c of g.physics.world.contacts) {
      if (!c.enabled) continue
      const p = this.model.bodyMap.get(c.bi) ?? this.model.bodyMap.get(c.bj)
      if (!p) continue
      const other = c.bi === p.body ? c.bj : c.bi
      if (other === g.player.body) {
        if (g.controller.remaining > 0 && this.dashUntil < this.time) {
          this.hit(p, 68, 'dash', true)
          this.dashUntil = this.time + 0.75
        }
        continue
      }
      if (
        !other.mass ||
        other.mass < 2 ||
        this.time < (this.physical.get(other) ?? 0) ||
        g.combat!.abilities.held?.body === other
      )
        continue
      const src = g.combat!.abilities.impact.sources.get(other)
      // Use the incoming normal speed. Separation impulses from a falling plate cannot hurt its parent.
      if (!other.world || g.enemies!.combat.thrown.has(other)) continue
      const impact = g.combat!.abilities.impact
      const speed = impact.normalSpeed(c.bi, c.bj, c.ni)
      if (speed < 5) continue
      const frag = g.destruction!.debris.fragments.get(other)
      if (
        !src &&
        (!frag ||
          frag.node.building === 'boss' ||
          this.time - this.lastDebris < 1 ||
          g.campaign!.time - g.campaign!.lastShift > 3)
      )
        continue
      if (src && (this.volleys.get(src) ?? 0) >= 3) continue
      if (src) this.volleys.set(src, (this.volleys.get(src) ?? 0) + 1)
      else this.lastDebris = this.time
      this.physical.set(other, this.time + 1.4)
      const amount =
        Math.min(315, Math.sqrt(other.mass) * speed * 1.26) *
        (src ? (src.ability === 'throw' ? 1 : src.ability === 'shift' ? 0.16 : 0.48) : 0.15)
      this.hit(p, amount, src?.ability ?? 'debris', true)
    }
  }
  private forces() {
    const g = this.g,
      a = g.advanced!,
      volume = a.volume
    if (a.collapse.running && !this.charged) {
      this.ultimate++
      this.charged = true
      this.latch = false
    }
    if (!a.collapse.running) this.charged = false
    this.hole = false
    const pulse = this.time >= this.timed
    if (pulse) this.timed = this.time + 0.5
    let closest: Part | undefined,
      range = Infinity
    if (volume) {
      for (const p of this.model.bodyMap.values()) {
        const d = p.sphere.center.distanceTo(volume.center) - p.sphere.radius
        if (d <= volume.radius && d < range) {
          closest = p
          range = d
        }
      }
      if (closest) {
        this.hole = true
        this.model.drift.addScaledVector(
          this.dir.copy(volume.focus).sub(this.model.pos).normalize(),
          dt * (1 - this.resist) * 5,
        )
        if (volume.kind === 'collapse' && volume.phase === 2 && !this.latch) {
          this.latch = true
          this.hit(closest, 660, 'collapse')
          if (!g.combat!.fx.reduced) g.combat!.slowMotion()
        } else if (volume.kind === 'hole' && pulse) this.hit(closest, 40, 'hole')
        return
      }
    }
    if (!pulse) return
    for (const f of g.fields!.fields) {
      if (f.hostile || !f.active) continue
      for (const p of this.model.bodyMap.values()) {
        const d = f.center.distanceTo(p.sphere.center) - p.sphere.radius
        if (d <= f.radius && d < range) {
          closest = p
          range = d
        }
      }
      if (!closest) continue
      if (f.kind === 'zero') {
        this.exposeUntil = Math.max(this.exposeUntil, this.time + 0.8)
        return
      }
      this.model.drift.addScaledVector(f.direction, 2 * (1 - this.resist))
      this.hit(closest, f.kind === 'crush' ? 48 : 9, f.kind === 'crush' ? 'crush' : 'field')
      return
    }
  }
  get transitioning() {
    return this.state === 'PHASE_TRANSITION' || this.state === 'ARENA_RECONFIGURATION'
  }
  private change() {
    this.attacks.clear()
    this.arena.clear()
    this.exposeUntil = this.overload = 0
    this.index++
    this.history.push(this.index)
    this.event!.phase(this.index + 1)
    this.hud.say(this.final ? 'FINAL PHASE' : 'PHASE TRANSITION', 1.7)
    this.g.sound.tone(80, 510, 0.105, 0.87)
    this.model.plate.color.lerp(this.model.neon.color, 0.22)
    if (this.final) this.model.shell.scale.setScalar(0.88)
    this.enter('PHASE_TRANSITION', 1.1)
  }
  private defeat() {
    const g = this.g,
      m = g.enemies!,
      c = g.battle!
    this.run = {
      seconds: this.time,
      taken: m.damage.taken,
      combo: c.combo.max,
      style: c.combo.best,
      broken: this.broken,
      blocks: c.stats.blocks,
      dodges: c.stats.dodges,
      ultimate: this.ultimate,
      special: c.combo.unique.size,
    }
    this.attacks.clear()
    this.arena.clear()
    m.clear()
    m.god = true
    g.input.clear()
    g.combat!.cancel()
    g.fields!.clearPlayerFields()
    g.advanced!.stop()
    this.hud.say('BOSS DEFEATED', 3)
    this.enter('DEFEATED', 0.2)
    g.sound.tone(170, 33, 0.145, 1.9, 'sawtooth')
    for (const p of this.model.parts)
      if (!p.max && !p.owner) {
        this.model.detach(p, false)
        p.node.visible = true
        p.target.visible = false
        p.debug.visible = false
      }
  }
  private outro() {
    const g = this.g,
      t = this.time - this.until + 4
    if (this.state === 'DEFEATED') {
      if (this.time < this.until) return
      this.enter('OUTRO', 4)
      if (this.spec.stage === 10) this.arena.field(this.model.pos, 60, -1, 3)
      return
    }
    for (const [i, p] of this.model.parts.entries()) if (p.hp && t > i * 0.17) this.model.detach(p)
    this.arena.tick()
    this.model.shell.rotation.z += dt * 2
    this.model.shell.scale.setScalar(Math.max(0.06, 1 - t * 0.24))
    this.model.root.scale.setScalar(Math.max(0.04, 1 - t * 0.23))
    this.model.sync()
    this.model.flare.intensity = g.combat!.fx.reduced ? 180 : 400 + Math.sin(t * 23) * 300
    if (this.spec.stage === 4) {
      this.model.pos.y -= dt * 5
      this.model.pos.z -= dt * 4
      this.model.root.rotation.z += dt * 0.47
    }
    if (this.spec.stage === 3) this.model.root.rotation.x += dt * 0.35
    if (t > 2 && this.stageChanges === 0) {
      this.stageChanges++
      g.advanced!.effects.flash(this.model.pos, this.spec.color, 23)
      this.arena.collapse(2)
      if (this.spec.stage === 9) this.event!.reshape()
      g.sound.tone(90, 27, 0.15, 1)
    }
    if (this.time < this.until) return
    this.cleanup()
    this.event!.defeated()
  }
  settle() {
    if (
      this.g.trial ||
      this.g.campaign?.session.tainted ||
      this.saved ||
      !this.run ||
      this.lab ||
      this.g.enemies!.practice ||
      this.g.advanced!.gauge.debug
    )
      return
    this.saved = true
    this.reward = award(this.g.progress!, this.spec, this.run, this.possible)
  }
  tick() {
    if (!this.event || this.state === 'CLEANUP') return
    const start = performance.now()
    this.time += dt
    this.player.copy(this.g.player.body.position)
    if (this.run) {
      this.outro()
      return
    }
    this.arena.tick()
    this.attacks.update()
    if (this.hp > 0) this.forces()
    this.model.animate(this, dt)
    if (this.time >= this.lastBeat) {
      this.lastBeat = this.time + (0.87 - this.index * 0.095) * this.rules.delay
      this.g.sound.tone(this.spec.tone * (1 + this.index * 0.25), this.spec.tone, 0.033, 0.42, 'triangle')
    }
    if (this.transitioning) {
      if (this.time >= this.until) {
        if (this.state === 'PHASE_TRANSITION') {
          this.arena.phase()
          this.enter('ARENA_RECONFIGURATION', 0.45)
        } else this.enter('TRACKING', 0.7)
      }
    } else if (stepPhase(this.spec, this.index, this.hp, this.max) > this.index) this.change()
    else if (this.hp <= 0) this.defeat()
    else {
      if (['ATTACK_EXECUTE', 'OVERLOAD', 'DEFENDING'].includes(this.state)) this.attacks.resolve()
      if (this.time >= this.until) {
        switch (this.state) {
          case 'ATTACK_WINDUP':
            this.attacks.execute()
            break
          case 'ATTACK_EXECUTE':
          case 'DEFENDING':
          case 'OVERLOAD':
            this.attacks.finish()
            break
          case 'STAGGERED':
            this.enter('WEAKPOINT_EXPOSED', Math.max(0.5, this.exposeUntil - this.time))
            break
          case 'TRACKING':
          case 'REPOSITION': {
            const move = this.ai && this.attacks.choose()
            if (move) this.attacks.begin(move)
            else this.enter('TRACKING', 0.25)
            break
          }
          default:
            this.enter(this.spec.stage === 4 ? 'REPOSITION' : 'TRACKING', 0.88 * this.rules.delay)
        }
      }
    }
    this.ms = performance.now() - start
  }
  cameraLimit(origin: T.Vector3, dir: T.Vector3, limit: number) {
    this.ray.set(origin, dir)
    for (const p of this.model.bodyMap.values()) {
      if (this.ray.intersectSphere(p.sphere, this.hitPoint))
        limit = Math.min(limit, Math.max(0.02, this.hitPoint.distanceTo(origin) - 0.12))
    }
    return limit
  }
  cleanup() {
    if (this.state === 'CLEANUP') return
    this.enter('CLEANUP', 0)
    this.arena.dispose()
    this.attacks.dispose()
    this.model.dispose()
    this.hud.dispose()
    this.g.enemies!.clear()
  }
}
