import { checkpoint, fresh } from '../campaign/CampaignSaveSystem'
import { levels, stages, unlocked } from '../campaign/StageRegistry'
import { bosses } from './BossConfig'
import type { BossManager } from './BossManager'
const query = new URLSearchParams(location.search)
const value = (k: string, def: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, parseInt(query.get(k) ?? '') || (query.get(k) === '0' ? 0 : def)))
export function labProgress() {
  const d = fresh(),
    id = bosses.find((s) => s.stage === value('stage', 3))?.stage ?? 3
  d.open = id
  const c = checkpoint(
    id,
    stages[id - 1].zones.findIndex((z) => z.elite),
  )
  d.cp = c
  d.difficulty = levels.find((l) => l === query.get('difficulty')) ?? 'NORMAL'
  c.hp = value('hp', 100, 1)
  c.energy = value('energy', 100)
  c.gauge = value('gauge', 0)
  if (query.has('free')) c.powers = unlocked(10, 0)
  return d
}
export function mountLab(b: BossManager) {
  const { g, spec: s } = b,
    d = g.progress!,
    c = d.cp
  b.index = value('phase', 1, 1, s.phases.length) - 1
  b.hp = Math.round(b.max * (s.phases[b.index - 1]?.floor ?? 1))
  b.ai = !query.has('stop')
  g.enemies!.god = query.has('god')
  const form = document.createElement('form')
  form.id = 'boss-lab'
  form.autocomplete = 'off'
  const patterns = s.phases.flatMap((p) => p.attacks)
  const box = (k: string, label: string, checked: boolean) =>
    '<label><input type=checkbox name=' + k + (checked ? ' checked' : '') + '>' + label + '</label>'
  form.innerHTML = `<strong>GRAVITY BOSS LAB　 /　 기록 비저장</strong><input type=hidden name=map value=boss>
 <select name=stage>${bosses.map((x) => '<option value="' + x.stage + '" ' + (x === s ? 'selected' : '') + '>' + x.id + '</option>').join('')}</select>
 <select name=difficulty>${levels.map((x) => '<option ' + (x === d.difficulty ? 'selected' : '') + '>' + x + '</option>').join('')}</select>
 <select name=phase></select>
 <label>HP <input type=number name=hp min=1 max=100 value=${c.hp}></label><label>에너지 <input type=number name=energy min=0 max=100 value=${c.energy}></label>
 <label>게이지 <input type=number name=gauge min=0 max=100 value=${c.gauge}></label>
 ${box('free', '모든 능력', query.has('free'))}${box('stop', 'AI 정지', !b.ai)}${box('god', '무적', g.enemies!.god)}${box('hide', '약점 숨김', query.has('hide'))}${box('colliders', '충돌체', query.has('colliders'))}${box('rings', '중력장 숨김', query.has('rings'))}
 <button>적용 · 재시작</button>
 <select id=boss-pattern>${patterns.map((a) => '<option>' + a.name + '</option>').join('')}</select>
 <button type=button id=force-pattern>패턴 실행</button><button type=button id=reshape>경기장 변화</button>
 <button type=button id=charge>궁극기 충전</button><button type=button id=lab-resume>계속</button>`
  g.hud.dialog.prepend(form)
  const sel = (k: string) => form.querySelector<HTMLSelectElement>(k)!
  const phases = () => {
    sel('[name=phase]').innerHTML = bosses[sel('[name=stage]').selectedIndex].phases
      .map((p, i) => '<option value="' + (i + 1) + '">' + (i + 1) + ' ' + p.name + '</option>')
      .join('')
  }
  phases()
  sel('[name=phase]').selectedIndex = b.index
  sel('[name=stage]').onchange = phases
  const check = (k: string) => form.querySelector<HTMLInputElement>('[name=' + k + ']')!.checked
  const update = () => {
    b.ai = !check('stop')
    g.enemies!.god = check('god')
    b.hud.weak = !check('hide')
    b.hud.debug = check('colliders')
    b.arena.show = !check('rings')
  }
  form.onchange = update
  update()
  sel('#force-pattern').onclick = () => {
    if (!b.live || b.transitioning) return
    b.attacks.clear()
    b.arena.clear(false)
    b.attacks.begin(patterns[sel('#boss-pattern').selectedIndex])
    g.pause(false)
  }
  sel('#reshape').onclick = () => {
    b.arena.reshape()
    g.pause(false)
  }
  sel('#charge').onclick = () => {
    if (g.campaign!.has('collapse')) g.advanced!.gauge.value = 100
    else {
      sel('#charge').textContent = '모든 능력 적용 필요'
    }
  }
  sel('#lab-resume').onclick = () => g.pause(false)
}
