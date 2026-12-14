import { keyName } from '../input/Bindings'
import type { Game } from '../core/Game'
import type { GravityFieldManager } from './GravityFieldManager'
import { get } from '../ui/HUD'
import { directions } from '../config/GameConfig'
import { fieldConfig, level, levels, radiusFor } from './GravityFieldConfig'
import { Vector3 } from 'three'
import './fields.css'

const names = { zero: 'ZERO', local: 'FIELD', crush: 'CRUSH' }
export class FieldHUD {
  private panel = get('spatial')
  private notice = get('spatialNotice')
  private timer = 0
  private vector = new Vector3()
  reduced = false
  constructor(
    private g: Game,
    private m: GravityFieldManager,
    signal: AbortSignal,
  ) {
    const select = get('modifier') as HTMLSelectElement
    const reduce = get('reduce') as HTMLInputElement
    const change = () => {
      this.reduced = reduce.checked
      this.g.input.modifier = select.value
      try {
        localStorage.setItem('gravity-shift.modifier', select.value)
      } catch {}
    }
    try {
      const stored = localStorage.getItem('gravity-shift.modifier')
      if (stored && ['KeyB', 'KeyH', 'KeyY'].includes(stored)) select.value = stored
    } catch {}
    select.addEventListener('change', change, { signal })
    reduce.addEventListener('change', change, { signal })
    change()
    get('abilityOptions').hidden = false
    get('reduceLabel').hidden = false
    if (g.apocalypseLab) this.show()
    if (g.fieldLab) {
      this.show()
      if (g.fieldLab.zone === 4) {
        const puzzles = get('puzzles')
        puzzles.hidden = false
        for (let i = 1; i <= 5; i++) {
          const el = document.createElement('button')
          el.textContent = '퍼즐 ' + i
          el.addEventListener('click', () => g.fieldLab!.select(4, i), { signal })
          puzzles.append(el)
        }
      }
    }
  }
  show() {
    this.panel.hidden = false
    document.body.classList.add('spatial-mode')
    document.querySelector('#field small')!.textContent = 'GLOBAL'
    this.timer = 0
  }
  reset() {
    this.notice.textContent = ''
    this.timer = 0
    if (!this.g.fieldLab && !this.g.apocalypseLab) {
      this.panel.hidden = true
      document.body.classList.remove('spatial-mode')
      document.querySelector('#field small')!.textContent = 'GRAVITY'
    }
  }
  update(dt: number) {
    this.timer -= dt
    if (this.panel.hidden || this.timer > 0) return
    this.timer = 0.05
    const { g, m } = this
    const { gravity, world } = g.physics
    const f = gravity.resolver.field(g.player.body)
    const acceleration = this.vector.copy(gravity.resolver.effective(g.player.body, world.gravity))
    const magnitude = acceleration.length()
    this.vector.normalize()
    const axis = directions.find(
      (d) => this.vector.dot({ x: d.vector[0], y: d.vector[1], z: d.vector[2] }) > 0.999,
    )
    const status =
      f?.kind === 'zero'
        ? 'ZERO GRAVITY'
        : f?.kind === 'crush'
          ? 'GRAVITY CRUSH'
          : f
            ? 'LOCAL GRAVITY'
            : 'GLOBAL GRAVITY'
    const t = (n: number) => (n > 0 ? n.toFixed(1) + 's' : '준비')
    const active = m.fields
      .map(
        (field) =>
          `<span class="${field.kind}">${field.hostile ? '⚠ 적 중력장' : names[field.kind]} ${Math.max(0, field.remaining).toFixed(1)}s</span>`,
      )
      .join('')
    if (!g.battle)
      this.panel.innerHTML = `<div class="source ${f?.kind ?? ''}">${status}　${axis?.name ?? (magnitude ? '중심' : '')} ${magnitude.toFixed(1)} m/s²</div>
    <div class="field-row zero"><kbd>${keyName('KeyZ')}</kbd> 무중력 <b>${t(m.cooldown.zero)}</b></div>
    <div class="field-row local"><kbd>${keyName('KeyE')}</kbd> ${directions[m.selected].name} ${directions[m.selected].axis} <b>${m.charges}/${fieldConfig.local.limit} ${m.cooldown.local ? t(m.cooldown.local) : ''}</b></div>
    <div class="field-row crush"><kbd>${keyName('Crush')} hold</kbd> 압축 <b>${t(m.cooldown.crush)}</b></div>
    <div class="field-hint">Alt / ${g.input.modifier.at(-1)} + 1–6　·　활성 ${m.fields.length}</div>
    <div class="durations">${active}</div>`
    const lab = g.fieldLab,
      combo = m.combos
    const mode = m.preview
    this.notice.classList.toggle('invalid', !!mode && (!m.available(mode) || !m.targeting.valid))
    let hint = g.controller.zero
      ? 'Space 상승　Ctrl 하강　Shift 대시'
      : lab?.zone === 0
        ? 'Z로 무중력 생성 · 휠로 거리 조절'
        : ''
    if (lab?.zone === 2) hint = '최대 압축 ' + lab.peak.toFixed(1) + ' m/s²'
    if (m.targeting.depth) hint = '공중 ' + m.targeting.depth + ' m · T 자동 조준'
    if (lab?.zone === 4) hint = 'E-' + lab.puzzle + '　' + lab.goal
    if (combo && combo.until > combo.time) hint = combo.last + '　+500'
    if (combo && combo.bonus && g.combat?.zone === 5 && combo.until <= combo.time)
      hint = '콤보 보너스 +' + combo.bonus
    if (mode) {
      const label =
        mode === 'crush' ? levels[level(m.power)] + ' ' + Math.round(m.power * 100) + '%' : names[mode]
      const valid = !m.available(mode)
        ? '재사용 대기'
        : !m.targeting.valid
          ? '위치 불가'
          : m.targeting.surface
            ? '표면'
            : '공중'
      hint = label + '　' + radiusFor(mode, m.power).toFixed(1) + ' m　' + valid
    }
    this.notice.textContent = hint
  }
}
