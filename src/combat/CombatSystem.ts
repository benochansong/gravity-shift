import { prefs } from '../presentation/Settings'
import { arenas } from '../mastery/CombatBalanceConfig'
import type { Game } from '../core/Game'
import { config } from '../config/GameConfig'
import { get } from '../ui/HUD'
import { zones } from '../levels/CombatLab'
import { AbilityManager } from './AbilityManager'
import { CombatEffects } from './CombatEffects'
import { combatConfig as cfg } from './CombatConfig'

import { fieldZones } from '../levels/FieldLab'
import { apocalypseZones } from '../levels/ApocalypseLab'
import { cityZones } from '../levels/DestructionCity'
import { zones as warZones } from '../enemies/EnemyConfig'
import { advancedConfig } from '../advanced/AdvancedCombatConfig'
import { fieldConfig } from '../fields/GravityFieldConfig'
export class CombatSystem {
  readonly abilities: AbilityManager
  readonly fx: CombatEffects
  private key = 'gravity-shift.combat.best'
  private duration = cfg.challenge
  zone = 0
  left = cfg.challenge
  best = 0
  active = false
  private slow = 0
  private ui = 0
  constructor(
    private g: Game,
    signal: AbortSignal,
  ) {
    if (g.fieldLab) {
      this.zone = g.fieldLab.zone
      this.key = 'gravity-shift.chaos.best'
      this.left = this.duration = fieldConfig.challenge
    }
    if (g.apocalypseLab) {
      this.zone = g.apocalypseLab.zone
      this.key = 'gravity-shift.apocalypse.best'
      this.left = this.duration = advancedConfig.challenge
    }
    if (g.city) this.key = 'gravity-shift.destruction.best'
    this.abilities = new AbilityManager(g)
    this.fx = new CombatEffects(g, this.abilities)
    g.renderer.scene.add(this.fx)
    if (g.physics.objects.length > cfg.maxObjects) throw Error('Combat object limit exceeded')
    for (const o of g.physics.objects) {
      o.bounds = { x: 36, y: 36, z: 36 }
      o.maxSpeed = cfg.maxSpeed
    }
    g.player.bounds = { x: 36, y: 36, z: 36 }
    if (g.city) {
      g.player.bounds = g.city.bounds
      for (const o of g.physics.objects) o.bounds = g.city.bounds
    }
    this.abilities.onCast = (type, power, o) => {
      this.g.presentation?.cue(type, undefined, type === 'wave' ? 9 : 3)
      this.fx.cast(type, power, o)
      this.g.enemies?.cast(type)
      if (type === 'wave' && power === 1 && !this.fx.reduced) this.slow = 0.085
    }
    this.abilities.impact.onHit = (pos, rank, count) => this.fx.hit(pos, rank, count)
    try {
      this.best = Number(localStorage.getItem(this.key)) || 0
    } catch {}
    document.querySelector('header small')!.textContent = g.city
      ? 'GRAVITY DESTRUCTION CITY'
      : g.apocalypseLab
        ? 'GRAVITY APOCALYPSE LAB'
        : g.fieldLab
          ? 'GRAVITY FIELD LABORATORY'
          : 'GRAVITY COMBAT LAB'
    for (const id of ['combat', 'race', 'training', 'reduceLabel']) get(id).hidden = false
    get('count').textContent = String(g.physics.objects.filter((o) => o.body.mass).length)
    get('reduce').addEventListener(
      'change',
      () => (this.fx.reduced = (get('reduce') as HTMLInputElement).checked),
      { signal },
    )
    get('training').innerHTML = zones
      .slice(0, g.city ? cityZones.length : g.apocalypseLab ? apocalypseZones.length : zones.length)
      .map(
        ([id, title], i) =>
          `<button data-zone="${i}">${id} · ${g.city?.mastery ? arenas[i] : g.city?.war ? warZones[i] : g.city ? cityZones[i] : g.apocalypseLab ? apocalypseZones[i] : g.fieldLab ? fieldZones[i] : title}</button>`,
      )
      .join('')
    get('training')
      .querySelectorAll('button')
      .forEach((el, i) => {
        el.addEventListener(
          'click',
          () => {
            this.select(i)
            g.pause(false)
          },
          { signal },
        )
      })
  }
  get challenge() {
    if (this.g.city?.war) return false
    return this.zone === (this.g.apocalypseLab && !this.g.city ? 4 : 5)
  }
  slowMotion() {
    this.slow = 0.08
  }
  select(i: number) {
    if (this.g.apocalypseLab) return this.g.apocalypseLab.select(i)
    if (this.g.fieldLab) {
      this.g.fieldLab.select(i)
      return
    }
    this.zone = i
    const [, , x, z] = zones[i]
    this.g.player.spawn.set(x, 1.06, z)
    this.g.reset()
  }
  action(code: string) {
    if (code === 'KeyG') {
      this.select(
        (this.zone + 1) %
          (this.g.city ? cityZones.length : this.g.apocalypseLab ? apocalypseZones.length : zones.length),
      )
      return
    }
    if (code === 'KeyF') {
      this.select(5)
      return
    }
    if (!this.left) return
    if (this.challenge && ['Attack', 'Pull'].includes(code)) this.active = true
    this.abilities.action(code)
  }
  cancel() {
    this.abilities.cancel()
    this.slow = 0
    this.g.loop.timeScale = 1
  }
  reset() {
    this.cancel()
    this.fx.cancel()
    this.abilities.reset()
    for (const robot of this.g.combatLab!.units.values()) robot.reset()
    this.active = false
    this.left = this.duration
    this.ui = 0
  }
  before() {
    const dt = config.step
    this.slow -= dt
    this.g.loop.timeScale =
      !prefs.slow || this.g.battle?.noSlow ? 1 : this.slow > 0 ? 0.38 : (this.g.battle?.speed ?? 1)
    this.abilities.step(dt)
    this.abilities.impact.capture(dt)
  }
  after() {
    const { impact } = this.abilities
    if (!this.left) return
    impact.resolve()
    this.g.destruction?.finish()
    for (const [obj, robot] of this.g.combatLab!.units) {
      if (robot.respawn <= 0) continue
      robot.respawn -= config.step
      if (robot.respawn <= 0) {
        if (this.g.player.body.position.distanceTo(obj.spawn) < 2) {
          robot.respawn = 0.25
          continue
        }
        obj.reset()
        impact.sources.delete(obj.body)
        this.g.fields?.combos?.forget(obj.body)
        robot.reset()
      }
    }
    if (this.active && (this.left = Math.max(0, this.left - config.step)) < 1e-8) {
      this.left = 0
      this.active = false
      this.g.fields?.cancel()
      this.cancel()
      this.g.advanced?.stop()
      this.ui = 0
      if (this.g.advanced?.gauge.debug) return
      this.best = Math.max(this.best, impact.score)
      try {
        localStorage.setItem(this.key, String(this.best))
      } catch {}
      this.ui = 0
    }
  }
  draw(dt: number) {
    const a = this.abilities,
      { target: t, impact, held, cooldown: cd } = a
    const o = held ?? t.aim()
    const unavailable = o && !held && (t.blocked || !t.available(o) || this.g.advanced?.owns(o.body))
    const heavy = o && !t.light(o)
    const color = !o
      ? '#ffffff'
      : heavy
        ? '#ffd367'
        : unavailable
          ? '#ff6363'
          : held || cd.pull === 0
            ? '#d19aff'
            : '#57faff'
    this.fx.update(dt, color)
    for (const unit of this.g.combatLab!.units.values()) unit.update(dt, this.g.view.camera)
    this.ui -= dt
    if (this.ui > 0) return
    this.ui = 0.05
    get('reticle').style.color = color
    const action = held ? '제어 중' : heavy ? '고저항' : unavailable ? '차단' : cd.pull ? '대기' : '당기기'
    get('focus').style.color = color
    get('focus').textContent = o
      ? `${action} · ${t.name(o)} · ${o.body.mass || '고정'}${o.body.mass ? 'kg' : ''} · 저항 ${Math.round(t.resistance(o) * 100)}%`
      : ''
    const status = (v: number) => (v ? v.toFixed(1) + 's' : '준비')
    if (!this.g.battle)
      get('combat').innerHTML =
        `밀기 ${status(cd.push)}　당기기 ${held ? '유지' : status(cd.pull)}　투척 ${status(cd.throw)}<br>충격파 ${status(cd.wave)}　명중 ${impact.hits}　최대 연쇄 ${impact.bestChain}`
    const [id, label] = zones[this.zone]
    const title = this.g.city
      ? cityZones[this.zone]
      : this.g.apocalypseLab
        ? apocalypseZones[this.zone]
        : this.g.fieldLab
          ? fieldZones[this.zone]
          : label
    const clock = this.challenge
      ? this.left
        ? this.active
          ? this.left.toFixed(1) + 's'
          : '첫 공격으로 시작'
        : '종료 · R 재도전'
      : this.g.apocalypseLab
        ? 'G 구역 변경 · J 도전'
        : 'G 구역 변경 · F 도전'
    if (!this.g.city?.war)
      get('race').innerHTML = `${id} / ${title}　<b>${impact.score}</b> PTS<br>${clock}　최고 ${this.best}`
    get('combo').textContent =
      a.charge > 0
        ? `${a.charge === 1 ? 'MAXIMUM FORCE' : a.charge >= 0.5 ? 'OVERDRIVE' : 'BASIC'}  ${Math.round(a.charge * 100)}%`
        : impact.last
  }
}
