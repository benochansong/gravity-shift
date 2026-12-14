export const actions: Record<string, string> = {
  KeyW: '앞으로|Forward',
  KeyA: '왼쪽|Left',
  KeyS: '뒤로|Back',
  KeyD: '오른쪽|Right',
  Space: '점프|Jump',
  ControlLeft: '질주|Sprint',
  ShiftLeft: '대시|Dash',
  KeyQ: '조준 전환|Shift',
  Digit1: '아래|Down',
  Digit2: '위|Up',
  Digit3: '왼쪽 중력|Left gravity',
  Digit4: '오른쪽 중력|Right gravity',
  Digit5: '전방|Front',
  Digit6: '후방|Rear',
  KeyB: '국소 방향 + 숫자|Local + number',
  Attack: '밀기|Push',
  Pull: '끌어당기기|Pull',
  Throw: '투척|Throw',
  Wave: '충격파|Shockwave',
  KeyZ: '무중력|Zero',
  KeyE: '방향장|Field',
  Crush: '압축|Crush',
  KeyF: '블랙홀|Black hole',
  KeyC: '방어막|Shield',
  Volley: '일제 발사|Orbital burst',
  KeyX: '궁극기|Collapse',
  KeyL: '상호작용|Interact',
  KeyV: '시점|View',
  KeyP: '일시 정지|Pause',
  KeyO: 'HUD|HUD',
}
export const shared: Record<string, string> = {
  Throw: 'Attack',
  Wave: 'Attack',
  Crush: 'KeyE',
  Volley: 'KeyC',
}
const key = 'gravity-shift.controls.v1'
export const defaults = {
  hud: 0,
  language: 0,
  simple: true,
  comfort: false,
  contrast: false,
  hazard: true,
  captions: true,
  captionBg: true,
  subtitle: 100,
  size: 100,
  type: 100,
  hints: true,
  interval: 18,
  training: true,
  horizontal: 100,
  vertical: 100,
  invert: false,
  transition: 100,
  toggle: false,
}
export type Options = typeof defaults
export const settings = { ...defaults }
export const binds: Record<string, string> = {}
const physical = (a: string) => (a === 'Attack' ? 'Mouse0' : a === 'Pull' ? 'Mouse2' : a)
export const binding = (a: string): string => binds[a] || (shared[a] ? binding(shared[a]) : physical(a))
export const logical = (code: string) =>
  Object.keys(actions).find((a) => binding(a) === code) ?? (code in actions ? '' : code)
export const nameOf = (code: string) =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
    .replace('Left', '')
    .replace('Control', 'Ctrl')
    .replace('Mouse0', 'LMB')
    .replace('Mouse2', 'RMB')
    .replace('Mouse1', 'MMB')
export const keyName = (a: string) => nameOf(binding(a))
export const tr = (s: string) => s.split('|')[settings.language] ?? s.split('|')[0]
export function assign(a: string, code: string) {
  if (
    !(a in actions) ||
    !/^(Key[A-Z]|Digit[0-9]|Mouse[012]|ShiftLeft|ControlLeft|Space|Arrow(Up|Down|Left|Right)|Comma|Period|Slash|Semicolon|Quote)$/.test(
      code,
    ) ||
    /^Key[GHIJKMNRTUY]$/.test(code)
  )
    return tr('예약 키입니다. 다른 키를 누르세요|Reserved key. Choose another')
  if (shared[a] && binding(shared[a]) === code) {
    delete binds[a]
    return ''
  }
  const conflict = Object.keys(actions).find(
    (b) => b !== a && (shared[b] !== a || !!binds[b]) && binding(b) === code,
  )
  if (conflict)
    return (
      tr('이미 사용 중 · |Already assigned · ') +
      tr(actions[conflict]) +
      tr(' · 먼저 해당 조작을 옮기세요| · Rebind it first')
    )
  binds[a] = code
  return ''
}
export function persist() {
  try {
    localStorage.setItem(key, JSON.stringify({ settings, binds }))
    return true
  } catch {
    return false
  }
}
try {
  const d = JSON.parse(localStorage.getItem(key) || '{}')
  for (const [k, val] of Object.entries(defaults)) {
    const v = d.settings?.[k]
    if (
      typeof val === 'boolean'
        ? typeof v === 'boolean'
        : Number.isInteger(v) &&
          v >= (val === 0 ? 0 : k === 'interval' ? 8 : 25) &&
          v <= (k === 'hud' ? 3 : k === 'language' ? 1 : k === 'interval' ? 90 : 200)
    )
      Object.assign(settings, { [k]: v })
  }
  const entries = Object.entries(d.binds ?? {}) as [string, string][]
  for (const [a, c] of entries) if (Object.hasOwn(actions, a) && typeof c === 'string') binds[a] = c
  if (Object.entries(binds).some(([a, c]) => assign(a, c)))
    for (const a of Object.keys(binds)) delete binds[a]
} catch {}
export function hints(s: string) {
  const tokens: Record<string, string> = {
    좌클릭: 'Attack',
    우클릭: 'Pull',
    Shift: 'ShiftLeft',
    Ctrl: 'ControlLeft',
    Space: 'Space',
    SPACE: 'Space',
    'E 길게': 'Crush',
    'C 길게': 'Volley',
    '좌클릭 길게': 'Wave',
    '잡고 좌클릭': 'Throw',
  }
  return s.replace(
    /WASD|잡고 좌클릭|좌클릭 길게|좌클릭|우클릭|[EC] 길게|Shift|Ctrl|Space|SPACE|1[–~]6|\b[QBZXFELCVP]\b/g,
    (t) => {
      if (t === 'WASD') return [...t].map((x) => keyName('Key' + x)).join('')
      if (t.startsWith('1'))
        return [1, 2, 3, 4, 5, 6].every((i) => binding('Digit' + i) === 'Digit' + i)
          ? t
          : [1, 2, 3, 4, 5, 6].map((i) => keyName('Digit' + i)).join('/')
      const a = tokens[t] || 'Key' + t
      return (a === 'Throw' ? '잡고 ' : '') + keyName(a) + (t.endsWith('길게') ? ' 길게' : '')
    },
  )
}
