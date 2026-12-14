import { version } from '../../package.json'
import type { Game } from '../core/Game'
import {
  actions,
  shared,
  settings,
  binds,
  keyName,
  hints,
  assign,
  defaults,
  persist,
  tr,
  type Options,
} from '../input/Bindings'
import { selectStage } from '../campaign/CampaignSaveSystem'
import { keys } from '../campaign/StageConfig'
import { levels } from '../campaign/StageRegistry'

const modes = ['STANDARD', 'MINIMAL', 'ADVANCED', 'CINEMATIC']
function fit() {
  const fit = Math.min(
    (settings.size / 100) * Math.max(1, Math.min(1.8, innerHeight / 900)),
    innerWidth / 1230,
  )
  document.body.style.setProperty('--fit', String(fit))
}
window.addEventListener('resize', fit)
export function applyOptions() {
  fit()
  const b = document.body,
    s = settings
  b.dataset.hud = modes[s.hud]
  b.classList.toggle('comfort', s.comfort)
  b.classList.toggle('legible', s.contrast)
  b.classList.toggle('hazard', s.hazard)
  b.classList.toggle('no-sub', !s.captions)
  b.classList.toggle('sub-bg', s.captionBg)
  b.style.setProperty('--user-scale', String(s.size / 100))
  b.style.setProperty('--text-scale', String(s.type / 100))
  b.style.setProperty('--caption', s.subtitle * 0.17 + 'px')
  document.documentElement.lang = s.language ? 'en' : 'ko'
}
export function guide() {
  return (
    '<p>' +
    hints(
      tr(
        'WASD 이동 · Space 점프 · Ctrl 질주 · V 시점 · L 작동|WASD move · Space jump · Ctrl sprint · V camera · L interact',
      ),
    ) +
    '</p><p>' +
    tr(
      '클릭해 시점 고정 · 휠로 거리 조절 · H 훈련 생략 · Backspace 물체 복구|Click to capture · Wheel for distance · H skip · Backspace recover',
    ) +
    '</p><div class="manual">' +
    Object.entries(keys)
      .map(([id, title]) => '<p><b>' + id.toUpperCase() + '</b>　' + hints(title) + '</p>')
      .join('') +
    '</div>'
  )
}
export function preferences(host: HTMLElement, game?: Game) {
  const panel = document.createElement('div')
  panel.className = 'preferences'
  host.prepend(panel)
  const restore = () => {
    const s = { ...settings },
      b = { ...binds }
    return () => {
      Object.assign(settings, s)
      for (const k of Object.keys(binds)) delete binds[k]
      Object.assign(binds, b)
    }
  }
  let cancel = restore()
  const row = (k: keyof Options, title: string, min = 50, max = 150, step = 5, choices?: string[]) => {
    const v = settings[k],
      attr = ' data-option="' + k + '" '
    return (
      '<label>' +
      tr(title) +
      (choices
        ? '<select' +
          attr +
          '>' +
          choices.map((t, i) => '<option ' + (v === i ? 'selected' : '') + '>' + t + '</option>').join('') +
          '</select>'
        : typeof v === 'boolean'
          ? '<input' + attr + 'type="checkbox" ' + (v ? 'checked' : '') + '>'
          : '<output>' +
            v +
            '</output><input' +
            attr +
            'type="range" min="' +
            min +
            '" max="' +
            max +
            '" step="' +
            step +
            '" value="' +
            v +
            '">') +
      '</label>'
    )
  }
  let listening = ''
  const render = () => {
    panel.innerHTML =
      '<small>GRAVITY SHIFT　 /　 V ' +
      version +
      '</small><details open><summary>GAMEPLAY</summary>' +
      row('language', '언어 · UI|Language · partial', 0, 1, 1, ['한국어', 'English · partial']) +
      row('hud', 'HUD', 0, 3, 1, modes) +
      row('simple', '간편 안내 · 끄면 EXPERT|Simple guidance · off for Expert') +
      row('training', '초반 훈련|Tutorial') +
      row('hints', '단계별 힌트|Hints') +
      row('interval', '힌트 간격 (초)|Hint interval (s)', 8, 60, 1) +
      '</details><details><summary>CONTROLS</summary>' +
      row('horizontal', '수평 감도 %|Horizontal %', 25, 200) +
      row('vertical', '수직 감도 %|Vertical %', 25, 200) +
      row('invert', '상하 반전|Invert Y') +
      row('transition', '중력 회전 시간 %|Turn duration %', 50, 200) +
      row('toggle', '누르기 → 두 번 눌러 충전·해제|Toggle hold') +
      '<p>' +
      tr(
        '키 선택 후 새 키 또는 마우스 버튼 · Esc 취소 · ↳ 상황별 공유|Select a binding then press a key or mouse button · Esc cancels · ↳ shared',
      ) +
      '</p><div class="bind-grid">' +
      Object.keys(actions)
        .map(
          (a) =>
            '<button data-bind="' +
            a +
            '">' +
            tr(actions[a]) +
            ' <kbd>' +
            (shared[a] && !binds[a] ? '↳ ' : '') +
            keyName(a) +
            '</kbd></button>',
        )
        .join('') +
      '</div></details><details><summary>ACCESSIBILITY</summary>' +
      row('comfort', '멀미 방지|Comfort mode') +
      row('contrast', '고대비 · 색각 보조|High contrast') +
      row('hazard', '위험 테두리|Danger outlines') +
      row('type', '글자 %|Text %', 85, 130) +
      row('size', 'HUD %', 80, 125) +
      row('captions', '대화 자막|Dialogue captions') +
      row('subtitle', '자막 %|Subtitle size %', 80, 160) +
      row('captionBg', '자막 배경|Caption background') +
      '</details><div class="pref-actions"><button data-do="apply">' +
      tr('적용|Apply') +
      '</button><button data-do="cancel">' +
      tr('취소|Cancel') +
      '</button><button data-do="default">' +
      tr('기본값|Defaults') +
      '</button></div><p role="status"></p>'
  }
  const status = (s: string) => (panel.querySelector('[role=status]')!.textContent = s)
  const draw = () => {
    const list = Array.from(panel.querySelectorAll('details')).map((v) => v.open)
    render()
    panel.querySelectorAll('details').forEach((v, i) => (v.open = list[i] ?? v.open))
  }
  const refresh = () => {
    applyOptions()
    ;(game?.hud.dialog ?? host).querySelectorAll('.guide').forEach((e) => (e.innerHTML = guide()))
    if (game) {
      const footer = document.querySelector('footer')!
      footer
        .querySelectorAll('kbd')
        .forEach((v, i) => (v.textContent = hints(['WASD', 'Space', 'Q', 'Shift', 'Ctrl'][i])))
      document.querySelectorAll('#keys b').forEach((v, i) => (v.textContent = keyName('Digit' + (i + 1))))
    }
  }
  const listen = (e: KeyboardEvent | MouseEvent) => {
    if (!listening) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const code = e instanceof KeyboardEvent ? e.code : 'Mouse' + e.button
    const a = listening
    listening = ''
    const error =
      code === 'Escape'
        ? ''
        : e.altKey || e.metaKey || (e.ctrlKey && code !== 'ControlLeft')
          ? tr('조합 키는 예약되어 있습니다|Reserved shortcut')
          : assign(a, code)
    draw()
    if (error) panel.querySelector('[data-bind="' + a + '"] kbd')!.textContent = error
    else refresh()
  }
  panel.addEventListener('keydown', listen, true)
  panel.addEventListener('mousedown', listen, true)
  panel.addEventListener('focusout', () => {
    if (listening) {
      listening = ''
      draw()
    }
  })
  panel.oninput = (e) => {
    const v = e.target as HTMLInputElement | HTMLSelectElement,
      k = v.dataset.option
    if (!k) return
    const value =
      v instanceof HTMLSelectElement ? v.selectedIndex : v.type === 'checkbox' ? v.checked : v.valueAsNumber
    Object.assign(settings, { [k]: value })
    const out = v.parentNode!.querySelector('output')
    if (out) out.textContent = String(value)
    if (k === 'language') draw()
    refresh()
  }
  panel.onclick = (e) => {
    const el = (e.target as HTMLElement).closest('button')
    if (!el) return
    if (el.dataset.bind) {
      listening = el.dataset.bind
      el.focus()
      el.querySelector('kbd')!.textContent = '…'
      return
    }
    if (el.dataset.do === 'apply') {
      cancel = restore()
      draw()
      status(persist() ? tr('✓ 저장됨|Saved') : tr('저장 실패|Save failed'))
      return
    }
    if (el.dataset.do === 'cancel') cancel()
    else if (el.dataset.do === 'default') {
      Object.assign(settings, defaults)
      for (const k of Object.keys(binds)) delete binds[k]
    }
    draw()
    refresh()
  }
  render()
  refresh()
  return () => {
    listening = ''
    cancel = restore()
    draw()
  }
}

export function setup(g: Game) {
  const dialog = g.hud.dialog
  const top = document.createElement('section')
  dialog.querySelector('h2')!.after(top)
  top.append(document.getElementById('resume')!, document.getElementById('reset')!)
  const c = g.campaign
  if (c && !g.trial && g.disk) {
    const restart = document.createElement('button')
    restart.textContent = 'RESTART STAGE · 스테이지 재시작'
    restart.onclick = () => {
      if (!confirm('이 스테이지의 첫 체크포인트에서 다시 시작할까요?')) return
      const d = c.s.data,
        prior = d.cp
      if (!selectStage(d, c.s.stage.id, prior.replay || !!g.cycle)) return
      d.cp.hp = g.upgrades.hp
      d.cp.energy = g.upgrades.energy
      if (c.persist()) location.reload()
      else {
        d.cp = prior
        alert(c.warning.textContent)
      }
    }
    top.append(restart)
  }
  top.append(dialog.querySelector('.home-link')!)
  top.insertAdjacentHTML(
    'beforeend',
    '<details><summary>HOW TO PLAY</summary><section class="guide"></section></details>',
  )
  const opts = document.createElement('section')
  top.after(opts)
  const refresh = preferences(opts, g)
  const help = top.querySelector('.guide')!
  dialog.querySelectorAll(':scope > p, #apocOptions > p, #abilityOptions > p').forEach((v) => v.remove())
  help.insertAdjacentHTML(
    'afterend',
    '<p>M · 설정　 Tab · 전투 상세　 R · 재시작　 H · 튜토리얼 생략　 Esc · 일시 정지</p>',
  )
  dialog.addEventListener('toggle', () => {
    if (dialog.open) {
      dialog.scrollTop = 0
      refresh()
    }
  })
  const full = document.createElement('button')
  full.textContent = '전체화면 · 전환'
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      full.textContent = '전체화면 불가 · 브라우저 메뉴 사용'
    }
  }
  top.querySelector('a')!.before(full)
  if (c && !g.trial && g.disk) {
    const difficulty = document.createElement('select')
    for (const level of levels) difficulty.add(new Option(level, level, false, level === c.s.data.difficulty))
    difficulty.onchange = () => {
      const d = c.s.data,
        old = d.difficulty
      if (confirm('난이도를 변경하면 현재 스테이지가 처음부터 다시 시작됩니다. 계속할까요?')) {
        const cp = d.cp
        d.difficulty = difficulty.value
        selectStage(d, c.s.stage.id, cp.replay || !!g.cycle)
        d.cp.hp = g.upgrades.hp
        d.cp.energy = g.upgrades.energy
        if (c.persist()) {
          location.reload()
          return
        }
        d.cp = cp
        d.difficulty = old
        alert(c.warning.textContent)
      }
      difficulty.value = old
    }
    const label = document.createElement('label')
    label.append('난이도 · 스테이지 재시작', difficulty)
    opts.prepend(label)
  }
  dialog.addEventListener('close', () => {
    if (!persist()) alert('조작 설정을 저장하지 못했습니다.')
    refresh()
  })
}
