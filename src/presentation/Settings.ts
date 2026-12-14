import type { Game } from '../core/Game'
export const channels = ['music', 'fx', 'ambient', 'radio', 'ui'] as const
export type Channel = (typeof channels)[number]
const defaults = {
  quality: 2,
  scale: 100,
  dpr: 160,
  shadow: 2,
  detail: 2,
  texture: 2,
  particles: 2,
  bloom: 40,
  fog: 100,
  spatial: true,
  range: 65,
  master: 75,
  music: 48,
  ambient: 38,
  fx: 80,
  radio: 65,
  ui: 48,
  lens: true,
  aa: true,
  ao: true,
  blur: false,
  flash: true,
  auto: false,
  slow: true,
  hitstop: true,
  limit: 0,
  access: false,
  effects: true,
}
type Settings = typeof defaults
const storage = 'gravity-shift.presentation.v1'
export const prefs = { ...defaults }
try {
  const d = JSON.parse(localStorage.getItem(storage) || '{}')
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const v = d[k]
    if (
      typeof v === typeof defaults[k] &&
      (typeof v === 'boolean' ||
        (Number.isInteger(v) &&
          v >=
            (k === 'limit' && v !== 0
              ? 30
              : k === 'scale'
                ? 60
                : k === 'dpr'
                  ? 75
                  : k === 'range'
                    ? 10
                    : 0) &&
          v <=
            (['quality', 'texture', 'detail', 'shadow', 'particles'].includes(k)
              ? 2
              : k === 'dpr'
                ? 200
                : k === 'scale'
                  ? 125
                  : k === 'limit'
                    ? 144
                    : 100)))
    )
      Object.assign(prefs, { [k]: v })
  }
} catch {
  /* Initial settings remain usable without local storage. */
}
const quality = () => document.getElementById('quality') as HTMLSelectElement
export function restoreQuality() {
  quality().selectedIndex = prefs.quality
}
export function bind(g: Game, signal: AbortSignal) {
  const q = quality(),
    dialog = g.hud.dialog
  const panel = document.createElement('details')
  panel.className = 'av-settings'
  dialog.querySelector('#stats')!.parentElement!.after(panel)
  const row = (k: keyof Settings, title: string, min = 0, max = 100, step = 1) => {
    const v = prefs[k],
      check = typeof v === 'boolean'
    return (
      '<label>' +
      title +
      (check ? '' : ' <output>' + v + '</output>') +
      '<input data-pref="' +
      k +
      '" ' +
      (check
        ? 'type="checkbox" ' + (v ? 'checked' : '')
        : 'type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"') +
      '></label>'
    )
  }
  panel.innerHTML =
    '<summary>GRAPHICS　/　AUDIO</summary><p>화면 효과 · F2 성능 정보</p>' +
    row('scale', '해상도 %', 60, 125, 5) +
    row('dpr', '픽셀 비율 %', 75, 200, 5) +
    row('shadow', '그림자', 0, 2) +
    row('texture', '텍스처', 0, 2) +
    row('detail', '모델 디테일', 0, 2) +
    row('particles', '입자', 0, 2) +
    row('bloom', '블룸') +
    row('fog', '안개', 0, 100, 5) +
    row('limit', '최대 FPS · 0 무제한', 0, 120, 30) +
    row('effects', '추가 시각효과') +
    row('auto', '자동 품질 조정') +
    row('lens', '공간 왜곡') +
    row('aa', '가장자리 완화') +
    row('ao', '접촉 음영') +
    row('blur', '속도 흐림') +
    row('flash', '강한 발광') +
    row('slow', '슬로모션') +
    row('hitstop', '타격 정지') +
    row('access', '표식 대비 강화') +
    '<p>오디오 믹서</p>' +
    row('master', '전체') +
    channels.map((k, j) => row(k, ['음악', '효과음', '환경', '통신', 'UI'][j])).join('') +
    row('spatial', '공간 음향') +
    row('range', '음향 범위 m', 10, 100, 5) +
    '<small></small>'
  const persist = () => {
    try {
      localStorage.setItem(storage, JSON.stringify(prefs))
    } catch {
      panel.querySelector('small')!.textContent = '저장 불가 · 이번 플레이에만 적용'
    }
    g.loop.maxFPS = prefs.limit
    document.body.classList.toggle('contrast', prefs.access)
    g.sound.mix()
  }
  const change = () => {
    prefs.quality = Math.max(0, q.selectedIndex)
    persist()
  }
  q.addEventListener('change', change, { signal })
  const label = q.closest('label')!
  panel.before(label)
  label.firstChild!.textContent = '그래픽 품질'
  panel.addEventListener(
    'input',
    (e) => {
      const el = e.target as HTMLInputElement
      if (!el.dataset.pref) return
      const v = el.type === 'checkbox' ? el.checked : el.valueAsNumber
      Object.assign(prefs, { [el.dataset.pref]: v })
      const out = el.parentNode!.querySelector('output')
      if (out) out.textContent = String(v)
      persist()
    },
    { signal },
  )
  change()
}
