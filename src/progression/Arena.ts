import { Vector3 as V } from 'three'
import { GravityField } from '../fields/GravityField'
import type { Game } from '../core/Game'
import type { CampaignManager } from '../campaign/CampaignManager'
import { balance } from '../mastery/CombatBalanceConfig'
import { difficulty } from '../enemies/EnemyConfig'
import { enemyCodes } from '../campaign/StageConfig'
import { log, derive, bossNames, sum } from './Profile'
import { type Trial, wave, classic, names, goals, buffs, start, grades, gifts } from './Modes'
import { scale } from './Session'

const events = [
  'REVERSE WORLD',
  'ZERO STORM',
  'CRUSH ZONE',
  'DIMENSION SHIFT',
  'BLACK HOLE STORM',
  'COLLAPSING ARENA',
]
const gates = [new V(0, 1, 7), new V(-29, 9, 3), new V(-10, 26, -9), new V(0, 1, -19)]
export function grade(
  i: number,
  time: number,
  hurt: number,
  impact: number,
  chain: number,
  blocks: number,
  dodges: number,
  breaks: number,
  spent: number,
  score: number,
) {
  const metric = [
    100 - time,
    impact * 0.65,
    125 - time - hurt,
    chain * 15 + score / 60,
    blocks * 16,
    dodges * 18 + 70 - time,
    breaks * 6 + 40 - time,
    130 - spent * 0.6,
    145 - time,
    score / 120 + chain * 8,
  ][i]
  return 1 + [25, 45, 65, 85].filter((x) => metric >= x).length
}
export class Arena {
  paused = false
  private done = false
  private startAt = 0
  private storm = 10
  private field?: GravityField
  private checkpoint = 0
  private next = 0
  private initial
  private redraw = 0
  private earned
  private grade = 0
  private record = false
  private cleared = 0
  private warning = ''
  private get mission() {
    return this.r.kind === 'master' ? this.r.index : -1
  }
  constructor(
    private c: CampaignManager,
    private g: Game,
    public r: Trial,
  ) {
    const d = c.s.data
    this.initial = d.growth.serial
    this.earned = d.growth.earned
    this.cleared = r.round - 1
    if (!c.persist()) {
      this.paused = true
      return
    }
    const a = g.advanced!,
      b = g.combat!.abilities,
      f = g.fields!,
      q = r.cd
    if (q.length) {
      ;[
        a.hole.cooldown,
        a.shield.cooldown,
        a.collapse.cooldown,
        b.cooldown.push,
        b.cooldown.pull,
        b.cooldown.throw,
        b.cooldown.wave,
        f.cooldown.zero,
        f.cooldown.local,
        f.cooldown.crush,
        f.charges,
        g.controller.recharge,
        g.controller.charges,
      ] = q
    }
    c.compass.hidden = true
    c.s.marker.visible = false
    if (this.mission === 2)
      c.s.ambient.push(new GravityField(-501, 'zero', new V(), new V(), -1, 1, true, 100, Infinity))
    if (this.mission === 0) c.s.marker.visible = true
    if (!g.boss) this.spawn()
  }
  private spawn() {
    const { r, g, c } = this,
      m = g.enemies!,
      n = r.round
    const base = difficulty.find((x) => x.name === m.level.name)!
    Object.assign(m.level, scale(g, base))
    const codes =
      this.mission === -1
        ? wave(n, r.index).foes
        : ['', 'SSG', 'DDDDD', 'SSSDDSS', 'SSSD', 'IIS', '', 'SSS', 'IGDR', ''][this.mission]
    for (const code of codes) m.waves.spawn.queue.push(enemyCodes[code as keyof typeof enemyCodes])
    this.startAt = c.time
    this.storm = c.time + (n >= 21 ? 5 : 10)
    if (r.kind === 'endless' && n > 1) {
      if (n >= 16 && !g.boss) {
        const p = new V(n % 2 ? 12 : -12, 3, 0)
        g.fields!.hostile(g.player.body, p, new V(0, 1, 0), 6, 8)
      }
      g.battle!.cells.spawn(n % 2 ? 0 : 2, new V(0, 1, 10))
      const stock = g.physics.objects.filter(
        (o) =>
          o.body.mass &&
          !m.units.has(o.body) &&
          !g.destruction!.debris.fragments.has(o.body) &&
          !g.advanced!.owns(o.body) &&
          o !== g.combat!.abilities.held,
      )
      for (const o of stock.slice(0, 2)) if (o.body.position.distanceTo(g.player.body.position) > 8) o.reset()
    }
  }
  private hazard() {
    const { c, g, r } = this,
      s = c.s,
      t = c.time
    if (this.field && t >= this.next) {
      this.field.end()
      s.ambient.splice(s.ambient.indexOf(this.field), 1)
      this.field = undefined
    }
    this.warning = ''
    if ((r.kind !== 'endless' && this.mission !== 9) || t < this.storm - 2.5) return
    const index =
      this.mission === 9 ? (Math.floor(this.storm / 12) % 2 ? 5 : 0) : wave(r.round, r.index).event
    this.warning = '⚠ ' + events[index] + '　' + Math.max(0, this.storm - t).toFixed(1) + ' s'
    if (t < this.storm) return
    this.storm = t + Math.max(10, 20 - r.round * 0.2)
    const p = g.enemies!.player.clone()
    if (index === 0) c.automatic(g.physics.gravity.index ^ 1)
    else if (index === 5) {
      const node = g.city!.nodes.find((x) => !x.removed && !x.protected)
      if (node) g.destruction!.blast(g.combat!.abilities.impact.source('shift'), node.center, 12, 900)
    } else if (index === 3 && s.late) s.late.arena.rebuild(g, t)
    else {
      const axis = index === 2 ? new V(0, -1, 0) : index === 3 ? new V(1, 0, 0) : new V()
      if (index === 4) p.add(new V(0, 3, -4))
      this.field = new GravityField(
        -502,
        index === 1 ? 'zero' : index === 3 ? 'local' : 'crush',
        p,
        axis,
        -1,
        1,
        true,
        10,
        5,
        { priority: 92, strength: index === 1 ? 0 : 22 },
      )
      s.ambient.push(this.field)
      this.next = t + 5
    }
    g.advanced!.effects.flash(p, 0xff599d, 10)
  }
  before() {
    if (this.paused) return true
    const { c, g } = this
    c.s.update(c.time)
    c.s.late?.arena.before(g, c.time)
    this.hazard()
    if (g.boss) {
      c.objective.encounter.tick()
      g.boss.tick()
      if (g.boss.run) g.input.clear()
    }
    return false
  }
  after() {
    if (this.paused || this.done) return
    const { c, g, r } = this,
      m = g.enemies!,
      b = g.battle!,
      s = b.stats,
      e = c.session.events,
      i = this.mission
    if (m.damage.health <= 0 || (i === 8 && m.damage.taken)) return this.finish(false, '생체 신호 손실')
    if (i >= 0 && c.time > (i === 9 ? 900 : i === 0 ? 100 : 240)) return this.finish(false, '시간 초과')
    if (g.boss) {
      if (!c.objective.encounter.defeated) return
      if (i === 9 && (b.combo.best < 6 || !b.combo.unique.size))
        return this.finish(false, 'SSS 또는 복합 콤보 미달')
      if (r.splits.length === 5 && r.kind === 'endless') r.splits = []
      r.splits.push(g.boss.run!.seconds)
      r.broken += g.boss.run!.broken
      if (r.kind === 'rush') {
        log(c.s.data, 'ROUND ' + r.round, 100 * r.round)
        if (r.round === 5) {
          c.session.add('rush')
          if (r.index === 2) c.session.add('nightmare')
          if (r.index === 1) c.session.add('classic')
          log(c.s.data, 'BOSS RUSH', 700, 500)
          this.finish(true)
        } else this.travel()
        return
      }
      if (i === 9) return this.finish(true)
    }
    if (r.kind === 'endless') {
      if (m.waves.left || c.time - this.startAt < 0.75) return
      this.cleared = r.round
      c.session.events.wave = r.round
      log(
        c.s.data,
        'WAVE ' + r.round,
        10 + Math.min(50, r.round) + (g.boss ? 150 : 0),
        30 + Math.min(70, r.round),
      )
      this.updateBest()
      this.pauseWave()
      return
    }
    const clear = !m.waves.left && m.kills > 0
    if (i === 0) {
      const p = gates[this.checkpoint]
      if (p) {
        c.s.marker.position.copy(p)
        c.s.marker.quaternion.copy(g.view.camera.quaternion)
        if (
          g.physics.gravity.index === [0, 2, 1, 0][this.checkpoint] &&
          p.distanceTo(g.player.body.position) < 4.5
        ) {
          this.checkpoint++
          c.session.notify('CHECKPOINT ' + this.checkpoint + ' / 4')
        }
      }
      if (this.checkpoint === 4 && g.controller.airJumps && b.dashAt >= 0 && c.objective.directions.size >= 3)
        this.finish(true)
    } else if (i === 3) {
      if (e.holes && s.peakChain >= 2 && m.score >= 600) this.finish(true)
    } else if (i === 4) {
      if (s.blocks && e.volleys && c.time >= 25) this.finish(true)
    } else if (i === 6) {
      if (s.broken >= 8 && e.throws) this.finish(true)
    } else if (clear) {
      if (i === 5 && (!s.dodges || !e.wall || b.dashAt < 0)) this.finish(false, '회피 · 벽 · 대시 조건 확인')
      else this.finish(true)
    }
  }
  private pauseWave() {
    const { r, c, g } = this
    if (r.round % 3 && r.round % 10) {
      this.advance()
      return
    }
    this.paused = true
    g.input.clear()
    document.exitPointerLock()
    const choices = buffs.map((_, i) => i).filter((i) => i === 0 || i === 8 || r.buffs[i] < (i === 7 ? 1 : 3))
    if (choices.length < 3) choices.push(buffs.length)
    const pick = Array.from(
      { length: Math.min(3, choices.length) },
      () => choices.splice(Math.floor(Math.random() * choices.length), 1)[0],
    )
    c.panel.innerHTML =
      '<small>WAVE ' +
      r.round +
      ' CLEAR</small><h2>임시 강화 선택</h2>' +
      pick.map((i) => '<button data-buff="' + i + '">' + (buffs[i] ?? '에너지 +30') + '</button>').join('') +
      '<p>이번 서바이벌에서만 유지됩니다.</p>'
    c.panel.querySelectorAll('button').forEach(
      (btn) =>
        (btn.onclick = () => {
          if (!this.paused || this.done) return
          const i = Number(btn.dataset.buff),
            a = g.upgrades,
            m = g.enemies!
          if (i === buffs.length) g.battle!.energy.add(30, '보급')
          else if (i === 0) m.damage.health = Math.min(a.hp, m.damage.health + Math.ceil(a.hp * 0.15))
          else if (i === 8) g.battle!.charge(20, '보급')
          else {
            r.buffs[i]++
            const { invincible, overdrive, phantom } = a
            Object.assign(a, derive(c.s.data.growth, r.buffs), { invincible, overdrive, phantom })
            if (i === 7) g.controller.charges++
          }
          c.panel.innerHTML = ''
          this.paused = false
          this.advance()
        }),
    )
  }
  private advance() {
    const { r, c } = this
    if (r.round % 10 === 9 || r.round % 10 === 0) {
      this.travel()
      return
    }
    r.round++
    this.spawn()
    c.persist()
  }
  private collect(win: boolean) {
    const { r, c, g } = this,
      p = c.s.data.growth,
      t = c.stats()
    c.session.settle(win)
    for (const k of ['seconds', 'kills', 'taken', 'score', 'blocks', 'dodges'] as const) r[k] += t[k]
    r.combo = Math.max(r.combo, t.combo)
    r.style = Math.max(r.style, t.style)
    r.impact = Math.max(r.impact, t.impact)
    r.environment += t.environment
    r.ultimate += g.advanced!.gauge.uses
    r.gp += p.earned - this.earned
    r.xp += sum(p.ledger.filter((l) => l.id > this.initial).map((l) => l.xp))
  }
  private travel() {
    const { r, c, g } = this,
      a = g.advanced!,
      b = g.combat!.abilities,
      f = g.fields!,
      mods = g.upgrades
    this.done = this.paused = true
    this.collect(true)
    const recovery = r.kind === 'endless' ? 0 : r.index === 2 ? 0.1 : 0.25
    r.hp = Math.min(mods.hp, g.enemies!.damage.health + Math.ceil(mods.hp * recovery))
    r.energy = Math.min(mods.energy, g.battle!.energy.value + mods.energy * recovery * 2)
    r.gauge = a.gauge.value
    const cd = [
      a.hole.cooldown,
      a.shield.cooldown,
      a.collapse.cooldown,
      b.cooldown.push,
      b.cooldown.pull,
      b.cooldown.throw,
      b.cooldown.wave,
      f.cooldown.zero,
      f.cooldown.local,
      f.cooldown.crush,
      f.charges,
      g.controller.recharge,
      g.controller.charges,
    ]
    c.close()
    r.round++
    r.token = crypto.randomUUID()
    const now = performance.now()
    const launch = () => {
      const dt = (performance.now() - now) / 1000
      r.cd = cd.map((x, i) => (i === 10 || i === 12 ? x : Math.max(0, x - dt)))
      for (const [timer, slot, cap, period] of [
        [11, 12, mods.charges, 1.2 * mods.dash],
        [8, 10, 3, 8],
      ]) {
        if (!cd[timer] || dt < cd[timer]) continue
        r.cd[slot] = Math.min(cap, cd[slot] + 1 + Math.floor((dt - cd[timer]) / period))
        r.cd[timer] = r.cd[slot] === cap ? 0 : period - ((dt - cd[timer]) % period)
      }
      this.launch(r)
    }
    if (r.kind === 'endless') {
      launch()
      return
    }
    if (!c.persist()) return
    c.panel.innerHTML =
      '<small>' +
      names.rush[r.index] +
      ' / ROUND ' +
      r.round +
      '</small><h2>' +
      bossNames[r.round - 1] +
      '</h2><p>HP ' +
      r.hp +
      '　ENERGY ' +
      Math.floor(r.energy) +
      '　ULT ' +
      Math.floor(r.gauge) +
      '</p>' +
      c.session.report() +
      '<button>다음 전투 →</button><a href="./">종료</a>'
    c.panel.querySelector('button')!.onclick = launch
  }
  private launch(r: Trial) {
    this.c.s.data.run = r
    if (this.c.persist()) location.replace('?map=run&ticket=' + r.token)
    else {
      this.c.panel.innerHTML = '<button>저장 다시 시도</button><a href="./">메뉴</a>'
      this.c.panel.querySelector('button')!.onclick = () => this.launch(r)
    }
  }
  recover() {
    if (this.mission !== 0 || !this.checkpoint || this.paused) return false
    const i = this.checkpoint - 1,
      p = gates[i],
      g = this.g
    g.physics.gravity.set([0, 2, 1, 0][i])
    g.hud.direction()
    g.player.spawn.set(p.x, p.y, p.z)
    g.player.reset()
    g.view.reset()
    if (i === 1 || i === 2) g.view.turn(new V(0, 1, 0), g.physics.gravity.up)
    this.c.time += 3
    return true
  }
  retry() {
    this.launch(start(this.r.kind, this.r.index))
  }
  private updateBest() {
    const { c, r, g } = this,
      d = c.s.data,
      p = d.growth
    const key =
      r.kind +
      ' / ' +
      names[r.kind][r.index] +
      ' / ' +
      d.difficulty +
      ' / ' +
      (classic(r) ? 'BASE' : 'TRAINED')
    const old = p.best[key],
      score = r.score + (this.done ? 0 : g.enemies!.score),
      time = r.seconds + (this.done ? 0 : c.time)
    const faster = !old || time < old.time
    this.record ||=
      !old ||
      (r.kind === 'endless'
        ? this.cleared > old.wave || score > old.score
        : r.kind === 'rush'
          ? faster
          : this.grade > old.grade || faster)
    p.best[key] = {
      time: r.kind === 'endless' ? Math.max(old?.time || 0, time) : Math.min(old?.time ?? Infinity, time),
      score: Math.max(old?.score || 0, score),
      grade: Math.max(old?.grade || 0, this.grade),
      wave: Math.max(old?.wave || 0, this.cleared),
      impact: Math.max(old?.impact || 0, r.impact, g.battle!.stats.impact),
      combo: Math.max(old?.combo || 0, r.combo, g.battle!.combo.max),
      splits: faster || r.kind === 'endless' ? [...r.splits] : old.splits,
    }
  }
  finish(win: boolean, reason = '') {
    if (this.done) return
    const { g, c, r } = this,
      d = c.s.data,
      p = d.growth,
      b = g.battle!,
      i = this.mission,
      m = g.enemies!
    this.done = this.paused = true
    if (win && i >= 0) {
      this.grade = grade(
        i,
        c.time,
        m.damage.taken,
        b.stats.impact,
        b.stats.peakChain,
        b.stats.blocks,
        b.stats.dodges,
        b.stats.broken,
        b.energy.spent,
        m.score,
      )
      const old = p.grades[i]
      log(
        d,
        names.master[i] + ' ' + grades[this.grade],
        this.grade > old ? sum(gifts.slice(old + 1, this.grade + 1)) : 20 * this.grade,
        100 * this.grade,
      )
      p.grades[i] = Math.max(old, this.grade)
    }
    this.collect(win)
    if (win || (r.kind === 'endless' && this.cleared)) this.updateBest()
    c.close()
    const ok = !c.session.tainted && c.persist()
    c.panel.innerHTML =
      '<small>' +
      names[r.kind][r.index] +
      '　' +
      (ok ? (this.record ? 'PERSONAL BEST' : 'RESULT') : '저장 안 됨') +
      '</small><h2>' +
      (win
        ? i >= 0
          ? grades[this.grade]
          : 'RUSH CLEAR'
        : r.kind === 'endless'
          ? 'WAVE ' + this.cleared + ' CLEAR'
          : 'FAILED · ' + (g.boss?.spec.id ?? '')) +
      '</h2><p>' +
      reason +
      '　' +
      r.seconds.toFixed(2) +
      '초　' +
      r.score +
      ' PTS　' +
      r.kills +
      ' 처치</p><p>보스 ' +
      r.splits.length +
      '　' +
      r.splits
        .map((s, i) => (r.kind === 'master' ? g.boss?.spec.id : bossNames[i % 5]) + ' ' + s.toFixed(1) + 's')
        .join(' · ') +
      '</p><p>피해 ' +
      r.taken +
      '　' +
      r.combo +
      ' HIT　' +
      balance.ranks[r.style] +
      '　부위 파괴 ' +
      r.broken +
      '　완벽 방어 ' +
      r.blocks +
      '　회피 ' +
      r.dodges +
      '　궁극기 ' +
      r.ultimate +
      '　최대 충돌 ' +
      r.impact +
      '　환경 ' +
      r.environment +
      '</p>' +
      (ok ? '<strong>+' + r.gp + ' GP　+' + r.xp + ' XP</strong>' + c.session.report() : '') +
      '<button>재도전</button><a href="./#upgrade">강화실</a><a href="./">메인 메뉴</a>'
    c.panel.querySelector('button')!.onclick = () => this.retry()
  }
  draw() {
    const { g, c, r } = this
    if (c.time < this.redraw) return
    this.redraw = c.time + 0.1
    const m = g.enemies!,
      s = g.battle!.stats
    c.mission.innerHTML =
      '<small>' +
      names[r.kind][r.index] +
      '　' +
      (r.seconds + c.time).toFixed(1) +
      's</small><b>' +
      (this.mission >= 0
        ? goals[this.mission]
        : r.kind === 'rush'
          ? 'ROUND ' + r.round + ' / 5'
          : 'WAVE ' + r.round + '　잔여 ' + m.waves.left) +
      '</b><small>' +
      m.score +
      ' PTS　파괴 ' +
      s.broken +
      '　연쇄 ' +
      s.peakChain +
      '　R 재도전</small>'
    c.radio.textContent =
      this.warning ||
      g.boss?.spec.tip ||
      (this.mission === 0
        ? '체크포인트 ' +
          this.checkpoint +
          '/4 · Backspace 복귀 · 대시 ' +
          (g.battle!.dashAt >= 0 ? '✓' : '○') +
          ' · 공중 점프 ' +
          (g.controller.airJumps ? '✓' : '○')
        : this.mission >= 0
          ? '제한시간 ' + Math.max(0, Math.ceil(240 - c.time)) + '초'
          : '')
  }
}
