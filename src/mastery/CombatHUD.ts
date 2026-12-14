import { hints, keyName } from '../input/Bindings'
import { Vector3 as V } from 'three'
import { get } from '../ui/HUD'
import type { CombatManager } from './CombatManager'
import { balance as cfg, type Skill } from './CombatBalanceConfig'
import { impactGrade, type DamageEvent } from './DamageSystem'
import { recipes } from './ComboTracker'
import './mastery.css'
const labels: Record<Skill, string> = {
  shift: '1–6 / Q 전환',
  dash: 'Shift 대시',
  push: '좌클릭 밀기',
  pull: '우클릭 당기기',
  throw: '좌클릭 투척',
  wave: '길게 충격파',
  zero: 'Z 무중력',
  local: 'E 국소장',
  crush: 'E 길게 압축',
  hole: 'F 블랙홀',
  shield: 'C 방어막',
  orbit: '방어막 유지',
  volley: 'C 길게 일제 발사',
}
function el(id: string, parent = document.querySelector('main')!) {
  const e = document.createElement('div')
  e.id = id
  parent.append(e)
  return e
}
export class CombatHUD {
  private style = el('style-rank')
  private alert = el('master-alert')
  private panel = el('master-panel')
  private end = el('master-actions')
  private debugText = el('master-debug')
  private meter = el('meter-lab')
  private pool = Array.from({ length: 22 }, (_, i) => ({ el: el('damage-' + i), point: new V(), until: 0 }))

  private noticeUntil = 0
  private priority = 0
  private cursor = 0
  private tick = 0
  private detail = false
  constructor(
    private c: CombatManager,
    signal: AbortSignal,
  ) {
    document.body.classList.add('master')
    this.end.innerHTML =
      '<button>R 재도전</button><button>경기장 · 난이도</button><button>상세 통계</button><a href="?map=chamber">메인 실험실</a>'
    this.end.querySelectorAll('button').forEach((b, i) =>
      b.addEventListener(
        'click',
        () => {
          if (i === 0) c.g.reset()
          if (i === 1) c.g.pause(true, true)
          if (i === 2) this.detail = !this.detail
        },
        { signal },
      ),
    )
    for (const [title, fn] of [
      ['피해량 숫자', (v: boolean) => (c.numbers = v)],
      ['슬로모션', (v: boolean) => (c.noSlow = !v)],
    ] as const) {
      const label = document.createElement('label'),
        input = document.createElement('input')
      input.type = 'checkbox'
      input.checked = true
      input.onchange = () => fn(input.checked)
      label.textContent = title
      label.append(input)
      get('reduceLabel').after(label)
    }
    this.reset()
  }
  debug(v: boolean) {
    this.c.debug = v
    if (!v) {
      this.c.hitScale = 1
      this.debugText.textContent = ''
    }
  }
  action(code: string) {
    const c = this.c
    if (code === 'Tab') {
      if (c.m.done) this.detail = !this.detail
      else c.details = !c.details
      return true
    }
    if (c.debug && ['Minus', 'Equal'].includes(code) && !c.m.done) {
      c.hitScale = Math.min(3, Math.max(0.25, c.hitScale + (code === 'Minus' ? -0.25 : 0.25)))
      c.m.practice = true
      return true
    }
    return false
  }
  reset() {
    this.alert.textContent = ''
    this.panel.hidden = this.end.hidden = true
    this.tick = this.noticeUntil = this.priority = 0
    this.detail = this.c.details = false
    for (const n of this.pool) {
      n.until = 0
      n.el.hidden = true
    }
  }
  notify(text: string, priority: number) {
    if (this.noticeUntil > this.c.time && this.priority > priority) return
    this.alert.textContent = text
    this.priority = priority
    this.noticeUntil = this.c.time + 1.15
  }
  number(ev: DamageEvent, self: boolean) {
    if (!this.c.numbers) return
    const n = this.pool[this.cursor++ % this.pool.length]
    n.point.copy(ev.point)
    n.until = this.c.time + 0.68
    n.el.textContent = (ev.critical ? '✦ ' : '') + '−' + ev.final
    n.el.style.color = self ? '#ff8166' : ev.critical ? '#ffdf5d' : '#fff'
  }
  update(dt: number) {
    const c = this.c,
      { m, time, energy: e, combo: q, g, advanced: a } = c
    for (const n of this.pool) {
      const age = n.until - time
      if (age <= 0 || m.done || !c.numbers) {
        if (!n.el.hidden) n.el.hidden = true
        continue
      }
      const p = n.point.clone().project(g.view.camera)
      n.el.hidden = Math.abs(p.z) > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1
      if (!n.el.hidden) {
        n.el.style.transform =
          'translate(' +
          ((p.x + 1) * innerWidth) / 2 +
          'px,' +
          (((1 - p.y) * innerHeight) / 2 - 74 + age * 80) +
          'px)'
        n.el.style.opacity = String(Math.min(1, age * 3))
      }
    }
    if (m.done) {
      this.results()
      return
    }
    if ((this.tick -= dt) > 0 && dt) return
    this.tick = 0.045
    if (time > this.noticeUntil) this.alert.textContent = ''
    const rank = q.grade,
      progress =
        (q.style - cfg.thresholds[rank]) / ((cfg.thresholds[rank + 1] ?? 9000) - cfg.thresholds[rank])
    this.style.classList.toggle('god', rank === 6 && !g.combat!.fx.reduced)
    this.style.innerHTML =
      '<b>' +
      cfg.ranks[rank] +
      '</b><strong>' +
      cfg.titles[rank] +
      '</strong>　' +
      Math.floor(q.style) +
      '<div><i style="width:' +
      Math.max(2, progress * 100) +
      '%"></i></div>' +
      q.count +
      ' ' +
      q.category +
      ' COMBO　×' +
      q.multiplier.toFixed(1) +
      '　BEST ' +
      q.max +
      '<br>' +
      (c.timed
        ? q.goal
          ? '◆ SSS 목표 달성'
          : 'SSS 유지 ' + q.hold.toFixed(1) + ' / 10s'
        : 'TAB · 기술 및 콤보') +
      (q.count ? '　' + Math.max(0, q.until - time).toFixed(1) + 's' : '')
    const value = document.querySelector('#vitals .energy b')!,
      bar = document.querySelector('#vitals .energy .bar') as HTMLElement
    value.textContent = Math.floor(e.value) + ' / ' + g.upgrades.energy
    bar.style.clipPath = 'inset(0 ' + (100 - (100 * e.value) / g.upgrades.energy) + '% 0 0)'
    bar.style.color = e.value <= 20 ? '#ff9d49' : ''
    const state = [
      c.status,
      c.armorUntil > time ? 'ARMOR ' + Math.ceil(c.armorUntil - time) : '',
      e.boost ? 'OVERCHARGE ' + Math.ceil(e.boost) : '',
      g.controller.zero ? 'ZERO G' : '',
      e.emergency ? '비상 전환 ' + e.emergency.toFixed(1) : '',
    ]
      .filter(Boolean)
      .join(' · ')
    document.querySelector('#vitals .note')!.textContent =
      (e.warning
        ? '에너지 부족'
        : e.delay
          ? '회복 대기 ' + e.delay.toFixed(1)
          : '+' + e.rate.toFixed(1) + '/s') +
      '　' +
      state
    const target = g.combat!.abilities.target.target,
      unit = target && m.units.get(target.body)
    if (unit && get('intel').textContent) {
      const flags = unit.effects.names(unit, time)
      if (flags.length)
        get('intel').textContent = get('intel').textContent!.split('\n')[0] + '\n' + flags.join(' · ')
    }
    const last = c.damage.recent[0]
    if (c.mastery && g.city!.zone === 0)
      this.meter.textContent = last
        ? last.ability.toUpperCase() +
          ' · ' +
          last.final +
          ' DMG　' +
          (last.motion ? impactGrade(last.final) + ' · ' + last.motion.speed.toFixed(1) + 'm/s' : '')
        : '충돌 계측 준비 · 12 / 55 / 140 kg'
    else if (c.mastery && g.city!.zone === 2)
      this.meter.textContent =
        '복합 콤보 ' + recipes.filter((r) => q.unique.has(r.name)).length + ' / 10　Tab으로 조건 확인'
    else this.meter.textContent = ''
    const rows = Object.keys(labels) as Skill[]
    const amount = (k: Skill) =>
      e.price(k, k === 'wave' ? g.combat!.abilities.charge : k === 'crush' ? g.fields!.power : 0)
    const blocked = rows.filter(
      (k) =>
        (amount(k) > e.value && !['shift', 'pull', 'orbit'].includes(k)) || (k === 'pull' && e.value <= 0),
    )
    const warning = blocked.length
      ? '부족 · ' + blocked.map((k) => labels[k].split(' ').at(-1)).join(' ')
      : ' '
    if (blocked.length)
      this.meter.textContent = (e.value <= 20 ? '⚠ 에너지 ' + Math.ceil(e.value) + '　' : '') + warning
    this.panel.hidden = !c.details
    if (c.details) {
      const progress = q.progress,
        cd = g.combat!.abilities.cooldown,
        f = g.fields!
      const timers: Partial<Record<Skill, number>> = {
        ...cd,
        ...f.cooldown,
        local: f.charges ? 0 : f.cooldown.local,
        hole: a.hole.cooldown,
        shield: a.shield.cooldown,
        dash: g.controller.charges ? 0 : g.controller.recharge,
        shift: g.controller.shiftDelay,
      }
      const costs = rows
        .map((k) => {
          const extra =
            k === 'wave' || k === 'crush' ? '–' + e.price(k, 1) : k === 'orbit' || k === 'pull' ? '/s' : ''
          return (
            '<div class="' +
            (blocked.includes(k) ? 'short' : '') +
            '"><b>' +
            e.price(k) +
            extra +
            '</b>' +
            hints(k === 'wave' ? '좌클릭 길게 충격파' : k === 'throw' ? '잡고 좌클릭 투척' : labels[k]) +
            ((timers[k] ?? 0) > 0 ? ' · ' + timers[k]!.toFixed(1) + 's' : '') +
            '</div>'
          )
        })
        .join('')
      this.panel.innerHTML =
        '<section><h3>ENERGY　' +
        Math.floor(e.value) +
        ' / ' +
        g.upgrades.energy +
        '</h3>' +
        costs +
        '<div>' +
        keyName('KeyX') +
        ' 궁극기　' +
        a.gauge.value +
        '%　' +
        a.collapse.cooldown.toFixed(1) +
        's</div></section><section><h3>COMBO LOG　' +
        q.awards.length +
        '</h3>' +
        recipes
          .map(
            (r, i) =>
              '<div><b>' +
              (q.unique.has(r.name) ? '✓' : progress[i] + '/' + r.steps.length) +
              '</b>' +
              r.name +
              '<small>' +
              hints(r.hint) +
              ' · ' +
              r.points +
              '</small></div>',
          )
          .join('') +
        '</section>'
    }
    if (c.debug) {
      this.debugText.textContent =
        'DMG ' +
        c.damage.ms.toFixed(3) +
        'ms　중복 ' +
        c.damage.duplicates +
        '　− / + 배율 ' +
        c.hitScale +
        '\n' +
        (last
          ? last.id +
            ' ' +
            last.ability +
            ' #' +
            (last.source?.id ?? 0) +
            ' → ' +
            last.target +
            '\nBASE ' +
            last.raw.toFixed(1) +
            ' M ' +
            (last.motion?.mass ?? 0).toFixed(1) +
            ' Vn ' +
            (last.motion?.speed ?? 0).toFixed(1) +
            ' Vr ' +
            (last.motion?.relative ?? 0).toFixed(1) +
            ' KE ' +
            last.joules.toFixed(1) +
            '\nARM ×' +
            last.armorFactor.toFixed(2) +
            ' G ' +
            last.gravity.toFixed(2) +
            ' IMP ' +
            last.impact.toFixed(2) +
            ' WEAK ×' +
            last.weak +
            ' CRIT ×' +
            last.precision +
            ' = ' +
            last.final +
            '\n'
          : '') +
        'EN ' +
        e.spent.toFixed(1) +
        ' / +' +
        e.recovered.toFixed(1) +
        ' ' +
        e.reason +
        '　유지 ' +
        ((a.shield.active ? 2 : 0) + (g.combat!.abilities.held ? 3 : 0)) +
        '/s\nULT ' +
        c.lastCharge +
        '　종류 ' +
        q.diversity +
        '　상태 ' +
        [...m.units.values()].reduce((n, u) => n + u.effects.names(u, time).length, 0)
    }
  }
  private results() {
    const c = this.c,
      { m, stats: s, energy: e, combo: q } = c
    this.end.hidden = false
    this.panel.hidden = true
    get('phase').textContent = ''
    this.alert.textContent = ''
    const el = get('summary')
    el.hidden = false
    const rows = this.detail
      ? [
          '총 피해 ' + s.dealt + '　피격 ' + m.damage.taken,
          '최대 충돌 ' + s.impact + '　최대 연쇄 ' + s.peakChain,
          '구조물 ' + s.broken + '　복합 콤보 ' + q.awards.length,
          '에너지 소비 ' + e.spent.toFixed(1) + '　회복 ' + e.recovered.toFixed(1),
          '기술 ' + s.diversity.size + '종　무피해 웨이브 ' + s.clean,
        ]
      : [
          '시간 ' + c.time.toFixed(1) + 's　처치 ' + m.kills + '　최대 콤보 ' + q.max,
          '최고 스타일 ' + cfg.ranks[q.best] + '　궁극기 ' + c.advanced.gauge.uses,
          '완벽 방어 ' + s.blocks + '　완벽 회피 ' + s.dodges,
          '최고 ' + m.waves.best + (s.record ? ' · NEW RECORD' : '') + '　+' + s.points + ' GP',
          m.practice || c.advanced.gauge.debug
            ? '연습 · 기록 제외'
            : q.goal
              ? 'SSS 특별 목표 달성'
              : 'Tab · 상세 통계',
        ]
    el.innerHTML =
      m.done + '　' + m.level.name + '<h2>' + s.grade + '　' + m.score + ' PTS</h2>' + rows.join('<br>')
  }
}
