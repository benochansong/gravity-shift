import type { Body } from 'cannon-es'
import type { Game } from '../core/Game'
import type { Source } from '../combat/ImpactSystem'
import { config } from '../config/GameConfig'
import { get } from '../ui/HUD'
import { BlackHoleSystem } from './BlackHoleSystem'
import { GravityShieldSystem } from './GravityShieldSystem'
import { GravityCollapseSystem } from './GravityCollapseSystem'
import type { GravityVolume } from './GravityVolume'
import { UltimateGauge } from './UltimateGauge'
import { AdvancedCombos } from './AdvancedCombos'
import { AdvancedCombatEffects } from './AdvancedCombatEffects'
import { AdvancedCombatAudio } from './AdvancedCombatAudio'
import { advancedConfig as cfg } from './AdvancedCombatConfig'
export class GravityAbilityCoordinator {
  readonly hole
  readonly shield
  readonly collapse
  readonly gauge = new UltimateGauge()
  readonly effects
  readonly audio
  combos
  ultimateScore = 0
  ultimateChain = 0
  constructor(readonly g: Game) {
    this.hole = new BlackHoleSystem(g)
    this.shield = new GravityShieldSystem(g)
    this.collapse = new GravityCollapseSystem(g)
    this.combos = new AdvancedCombos(g)
    this.effects = new AdvancedCombatEffects(this)
    this.audio = new AdvancedCombatAudio(g)
  }
  get volume() {
    return this.collapse.active ? this.collapse : this.hole.active ? this.hole : undefined
  }
  owns(b: Body) {
    return this.shield.has(b) || !!this.volume?.targets.has(b)
  }
  take(bodies: Iterable<Body>) {
    const a = this.g.combat!.abilities
    for (const b of bodies) {
      if (a.held?.body === b) a.action('Drop')
      this.shield.slots.delete(b)
    }
  }
  forget(b: Body) {
    this.take([b])
    for (const f of [this.hole, this.collapse]) {
      f.targets.delete(b)
      f.inherited.delete(b)
    }
    this.combos.forget(b)
    this.g.apocalypseLab!.forget(b)
    this.g.combat!.abilities.impact.sources.delete(b)
  }
  cancel() {
    this.shield.hold = -1
    this.audio.stop()
  }
  stop() {
    this.cancel()
    this.hole.stop()
    this.collapse.stop()
    this.shield.stop()
  }
  reset() {
    this.stop()
    this.hole.reset()
    this.collapse.reset()
    this.shield.reset()
    this.gauge.reset()
    this.combos = new AdvancedCombos(this.g)
    this.ultimateScore = this.ultimateChain = 0
    this.effects.reset()
    this.g.apocalypseLab!.reset()
  }
  action(code: string) {
    const c = this.g.combat!
    if (code === 'Cancel') this.cancel()
    if (code === 'KeyJ') {
      c.select(this.g.city ? 5 : 4)
      return true
    }
    if (!['KeyF', 'KeyC', 'EndKeyC', 'KeyX', 'KeyU'].includes(code)) return false
    if (!c.left) return true
    if (this.collapse.running) return true
    if (code === 'KeyU' && !get('debug').hidden) this.gauge.fill()
    let started = false
    if (code === 'KeyF' && this.hole.cast()) {
      this.combos.open()
      this.transition(this.hole)
      started = true
    }
    if (code === 'KeyC') started = this.shield.press()
    if (code === 'EndKeyC') this.shield.release()
    if (code === 'KeyX' && this.gauge.full && !this.collapse.cooldown) {
      c.abilities.cancel()
      this.shield.stop()
      this.collapse.cast(this.hole)
      this.g.battle?.mark('ultimate', 0, this.collapse.source!.id, this.collapse.source)
      this.combos.transfer()
      if (this.g.battle) this.g.battle.stats.ultimate++
      this.gauge.consume()
      this.ultimateScore = this.ultimateChain = 0
      this.transition(this.collapse)
      started = true
    }
    if (started && c.challenge) c.active = true
    return true
  }
  transition(v: GravityVolume) {
    if (v.phase === 0) this.g.presentation?.cue(v.kind, v.focus, v.radius)
    else if (v.phase === 3) this.g.presentation?.cue('burst', v.focus, v.radius)
    if (v.phase === 3) {
      if (v === this.hole) {
        this.combos.explode(v.source!)
        this.g.battle?.mark('burst', 0, v.source!.root ?? v.source!.id, v.source)
      }
      this.g.enemies?.blast(v.focus, v === this.hole ? cfg.hole.burstRadius : cfg.collapse.radius, v.source!)
      this.g.destruction?.blast(
        v.source!,
        v.focus,
        v === this.hole ? cfg.hole.burstRadius : cfg.collapse.radius,
        v === this.hole ? 400 + 200 * this.hole.power : 1150,
      )
      const ultimate = v === this.collapse
      this.effects.flash(v.focus, ultimate ? 0x80eaff : 0xca72ff, ultimate ? 30 : cfg.hole.burstRadius)
      if (!this.g.combat!.fx.reduced) {
        this.g.view.hit(ultimate ? 1.5 : 0.85)
        if (ultimate) this.g.combat!.slowMotion()
      }
    }
    this.audio.phase(v)
  }
  prepare() {
    this.hole.tick(config.step)
    this.collapse.tick(config.step)
  }
  control() {
    const v = this.volume
    if (v) {
      this.take(v.targets)
      const sources = this.g.combat!.abilities.impact.sources
      for (const b of v.targets) {
        if (v === this.hole) this.combos.capture(b)
        sources.set(b, v.source!)
      }
      if (v === this.hole) this.hole.measure()
    } else if (!this.hole.running) this.hole.mass = 0
    this.shield.tick(config.step)
    this.g.apocalypseLab!.tick(this.g)
  }
  impact(src: Source, rank: number, killed: boolean, fieldCombo: boolean, points: number) {
    const combo = this.combos.hit(src)
    const ready = this.gauge.full
    if (!this.g.battle && !this.collapse.running) this.gauge.hit(src, rank, killed, fieldCombo || combo)
    if (!ready && this.gauge.full) this.audio.play('ready')
    if (src.ability === 'collapse') {
      this.ultimateScore += points + (combo ? cfg.comboScore : 0)
      this.ultimateChain = Math.max(this.ultimateChain, src.count)
    }
  }
  draw(dt: number) {
    this.effects.update(dt)
    this.audio.update(dt, this.collapse.running ? this.collapse : this.hole)
  }
}
