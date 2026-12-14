import { Vector3 as V } from 'three'
import type { Game } from '../core/Game'
import type { CampaignManager } from '../campaign/CampaignManager'
import type { Source } from '../combat/ImpactSystem'
import type { EnemyBase } from '../enemies/EnemyBase'
import type { DamageEvent } from '../mastery/DamageSystem'
import { launch } from '../advanced/GravityVolume'
import { derive, skills, check, log, locked, need, bossNames } from './Profile'
import { wave, classic } from './Modes'
import { config } from '../config/GameConfig'

export function factor(a: ReturnType<typeof derive>, type: string, physical = false) {
  if (physical || type === 'throw') return a.kinetic
  switch (type) {
    case 'push':
    case 'wave':
      return a.force
    case 'crush':
      return a.crush
    case 'burst':
      return a.hole >= 2 ? 1.15 : 1
    case 'collapse':
      return a.ultimate
    default:
      return 1
  }
}
export function scale(g: Game, base: { hp: number; damage: number; delay: number }) {
  const n = g.cycle,
    r = g.trial,
    w = r?.kind === 'endless' ? wave(r.round, r.index) : null
  return {
    hp: Math.min(3, base.hp * (w?.hp ?? 1 + 0.25 * n)),
    damage: Math.min(2.5, base.damage * (w?.damage ?? 1 + 0.15 * n)),
    delay: Math.max(0.5, base.delay * (w?.delay ?? 1 - 0.05 * n)),
  }
}
export class Session {
  events: Record<string, number> = {}
  private xp = 0
  private volleyId = -1
  private consecutive = 0
  private echo?: { at: number; p: V; source: Source }
  private settled = false
  tainted = false
  private local = [0, 0, 0, 0, 0]
  private toast = document.createElement('div')
  private status = document.createElement('div')
  private initial
  constructor(
    private c: CampaignManager,
    private g: Game,
  ) {
    const p = c.s.data.growth
    this.initial = [p.level, p.trophies.length, p.serial]
    this.toast.id = 'unlock'
    this.status.id = 'growth-strip'
    document.body.append(this.toast, this.status)
    g.player.suit.skin(p.skin)
    this.local = p.deadlines.map((x) => Math.max(0, (x - Date.now()) / 1000))
  }
  add(name: string, n = 1) {
    this.events[name] = (this.events[name] || 0) + n
  }
  private max(name: string, n: number) {
    this.events[name] = Math.max(this.events[name] || 0, n)
  }
  volley(id: number) {
    this.volleyId = id
    this.consecutive = 0
    this.add('volleys')
  }
  kill(e: EnemyBase, ev: DamageEvent) {
    this.add(e.kind)
    this.add('kills')
    if (this.g.controller.zero) this.add('zero')
    if (ev.source?.id === this.volleyId) this.max('volley', ++this.consecutive)
    this.xp += this.c.s.elite(e.kind) ? 100 : e.kind === 'Guardian' ? 60 : e.kind === 'Soldier' ? 20 : 40
    if (ev.ability !== 'collapse' && ev.motion && ev.raw >= 60 && this.activate(4, 5)) this.wave(e.pos, 6, 24)
  }
  private wave(p: V, r: number, value: number, s?: Source) {
    const g = this.g
    g.advanced!.effects.flash(p, s ? 0xb179ff : 0x74fff7, r)
    if (s) g.advanced!.effects.flash(p, 0x98ecff, r * 0.72)
    const src = s ?? g.combat!.abilities.impact.source('wave')
    for (const e of g.enemies!.units.values())
      if (!e.dead && p.distanceTo(e.pos) <= r)
        g.enemies!.damage.hit(e, value, 'master' + src.id, undefined, src)
    if (s) {
      let left = 24
      for (const b of g.destruction!.debris.fragments.keys()) {
        if (
          !b.world ||
          g.advanced!.owns(b) ||
          g.combat!.abilities.held?.body === b ||
          p.distanceTo(b.position) > r
        )
          continue
        launch(b, new V().copy(b.position).sub(p).normalize().multiplyScalar(21), s, g)
        if (!--left) break
      }
    }
  }
  singularity(p: V, source: Source) {
    if (this.activate(24, 60)) this.echo = { at: this.c.time + 0.32, p: p.clone(), source }
  }
  protect() {
    if (!this.activate(14, 180)) return false
    this.g.upgrades.invincible = 2
    this.wave(this.g.enemies!.player, 5, 10)
    return true
  }
  dodge() {
    if (!this.activate(9, 10)) return
    const c = this.g.controller
    if (++c.charges >= this.g.upgrades.charges) {
      c.charges = this.g.upgrades.charges
      c.recharge = 0
    }
    this.g.upgrades.phantom = 3
  }
  private activate(i: number, seconds: number) {
    const index = Math.floor(i / 5)
    if (!this.g.upgrades.masters.includes(i) || this.local[index] > 0 || this.tainted) return false
    const deadlines = this.c.s.data.growth.deadlines
    deadlines[index] = Date.now() + seconds * 1000
    if (!this.c.persist()) return false
    this.local[index] = seconds
    this.notify(skills[i])
    return true
  }
  notify(message: string) {
    this.toast.textContent = message
    this.toast.getAnimations().forEach((a) => a.cancel())
    this.toast.animate(
      [
        { opacity: 1, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'none', offset: 0.8 },
        { opacity: 0 },
      ],
      3600,
    )
    this.g.sound.tone(420, 1080, 0.075, 0.36)
    this.g.advanced!.effects.flash(this.g.player.model.position, 0x62ffe7, 3)
  }
  tick() {
    const { g, c } = this,
      a = g.upgrades
    if (
      g.map === 'boss' ||
      g.enemies!.practice ||
      g.advanced!.gauge.debug ||
      (g.enemies!.god && !g.boss?.run)
    )
      this.tainted = true
    for (let i = 0; i < 5; i++)
      if (this.local[i] > 0) this.local[i] = Math.max(0, this.local[i] - config.step)
    for (const k of ['phantom', 'overdrive', 'invincible'] as const)
      if (a[k] > 0) a[k] = Math.max(0, a[k] - config.step)
    const en = g.battle!.energy
    if (en.value <= 15 && this.activate(19, 90)) {
      en.add(25, 'OVERDRIVE')
      a.overdrive = 8
    }
    if (this.echo && c.time >= this.echo.at) {
      this.wave(this.echo.p, 12, 50, this.echo.source)
      this.echo = undefined
    }
    if (g.player.grounded) {
      if (g.physics.gravity.index === 1) this.events.sky = 1
      if (g.physics.gravity.index >= 2) this.events.wall = 1
    }
    if (g.controller.surf && g.controller.speed >= 19) this.events.surf = 1
  }
  draw() {
    const p = this.c.s.data.growth,
      a = this.g.upgrades
    const powers = a.masters
      .map((i) => skills[i] + ' ' + (Math.ceil(this.local[Math.floor(i / 5)]) || '✓'))
      .join('　')
    const line =
      (classic(this.g.trial)
        ? 'CLASSIC'
        : 'LV ' +
          p.level +
          '　' +
          (p.level === 30 ? 'MAX' : p.xp + '/' + need(p.level) + ' XP') +
          '　' +
          this.c.s.data.gp +
          ' GP') +
      '　' +
      powers
    if (line !== this.status.textContent) this.status.textContent = line
    this.status.classList.toggle('boost', a.overdrive > 0 || a.invincible > 0 || a.phantom > 0)
  }
  settle(success = true) {
    if (this.settled || this.tainted || this.g.map === 'boss') return
    this.settled = true
    const { g, c } = this,
      d = c.s.data,
      p = d.growth,
      m = g.enemies!,
      b = g.battle!,
      s = b.stats,
      run = g.boss?.run
    this.add('seconds', c.time)
    this.add('damage', s.dealt)
    this.add('blocks', s.blocks)
    this.add('dodges', s.dodges)
    this.add('ultimate', g.advanced!.gauge.uses)
    this.add('destroyed', s.broken)
    this.max('breaks', s.broken)
    this.max('combo', b.combo.max)
    this.max('style', b.combo.best)
    this.max('impact', s.impact)
    if (run && success) {
      const id = g.boss!.spec.id
      this.add(id)
      if (!run.taken) this.add('perfect')
      this.xp += [500, 650, 800, 1000, 2000][bossNames.indexOf(id)]
    }
    if (success && (run || m.kills) && !m.damage.taken) this.add('clean')
    for (const [k, v] of Object.entries(this.events))
      p.stats[k] = ['breaks', 'combo', 'style', 'impact', 'volley', 'wave'].includes(k)
        ? Math.max(p.stats[k] || 0, v)
        : (p.stats[k] || 0) + v
    const special = b.combo.unique.size
    const gp = m.kills * 3 + special * 6 + (b.combo.best >= 4 ? 10 : 0)
    if (gp || this.xp || special) log(d, 'COMBAT', gp, this.xp + special * 20)
    check(d)
  }
  report(forward = false) {
    const d = this.c.s.data,
      p = d.growth
    const recent = p.ledger.filter((l) => l.id > this.initial[2])
    const up =
      p.level > this.initial[0]
        ? 'LEVEL UP　' +
          p.level +
          ' · +' +
          (p.level - this.initial[0]) * 50 +
          ' GP　' +
          (skills.find((_, i) => !locked(d, i)) ?? '')
        : ''
    const info = [up, ...p.trophies.slice(this.initial[1]).map((t) => '★ ' + t)].filter(Boolean).join('　')
    if (info) {
      if (forward) {
        try {
          sessionStorage.setItem('gravity.notice', info)
        } catch {}
      } else this.notify(info)
    }
    return recent.length
      ? '<p class="xp-gain">+' + recent.reduce((n, l) => n + l.xp, 0) + ' XP　' + info + '</p>'
      : ''
  }
}
