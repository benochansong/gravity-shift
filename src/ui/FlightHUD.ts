import { Vector3, Quaternion, Ray } from 'three'
import type { Game } from '../core/Game'
import { directions } from '../config/GameConfig'
import { keys, type Power } from '../campaign/StageConfig'
import { keyName, hints, settings, binds, shared } from '../input/Bindings'
import { get } from './HUD'

const deck: [Power, string, string, string, number][] = [
  ['shift', 'KeyQ', '⇅', '전환', 8],
  ['dash', 'ShiftLeft', '»', '대시', 6],
  ['push', 'Attack', '↠', '밀기', 0],
  ['pull', 'Pull', '↤', '당김', 17],
  ['throw', 'Throw', '➤', '투척', 1],
  ['wave', 'Wave', '◉', '충격', 0],
  ['zero', 'KeyZ', '◎', '무중력', 21],
  ['local', 'KeyE', '⊹', '방향', 20],
  ['crush', 'Crush', '↦↤', '압축', 2],
  ['hole', 'KeyF', '◌', '흡수', 22],
  ['shield', 'KeyC', '⬡', '방어', 12],
  ['volley', 'Volley', '✧', '일제', 12],
  ['collapse', 'KeyX', '✦', '붕괴', 23],
]
export class FlightHUD {
  private timer = 0
  private ray = new Ray()
  private hit = new Vector3()
  private v = new Vector3()
  private q = new Quaternion()
  private cells: HTMLElement[] = []
  constructor(private g: Game) {
    get('hud').insertAdjacentHTML(
      'beforeend',
      '<div id="vector"></div><div id="forecast"></div><div id="deck"></div><div id="coach"></div>',
    )
    for (const [id] of deck) {
      const cell = document.createElement('div')
      cell.dataset.power = id
      get('deck').append(cell)
      this.cells.push(cell)
    }
  }
  update(dt: number) {
    if ((this.timer -= dt) > 0 && dt) return
    this.timer = 0.08
    const g = this.g,
      c = g.campaign,
      b = g.battle,
      a = g.advanced,
      f = g.fields,
      p = g.player
    const acc = g.physics.gravity.accelerationAt(p.body),
      mag = acc.length()
    this.q.copy(g.view.camera.quaternion).invert()
    const marker = (x: number, y: number, z: number, label: string, color: string) => {
      const dir = this.v.set(x, y, z).normalize().applyQuaternion(this.q)
      const u = dir.x * 21,
        v = -dir.y * 21
      return (
        '<path d="M32 32l' +
        u +
        ' ' +
        v +
        '" stroke="' +
        color +
        '" stroke-width="2"/><text x="' +
        (32 + u * 1.21) +
        '" y="' +
        (35 + v * 1.21) +
        '" fill="' +
        color +
        '">' +
        label +
        '</text>'
      )
    }
    const global = directions[g.physics.gravity.index]
    const axis = directions.find(
      (d) => d.vector[0] * acc.x + d.vector[1] * acc.y + d.vector[2] * acc.z > mag * 0.98,
    )
    get('vector').innerHTML =
      '<svg viewBox="0 0 64 64">' +
      marker(1, 0, 0, 'X', '#ffaaaa') +
      marker(0, 1, 0, 'Y', '#bbffdf') +
      marker(0, 0, 1, 'Z', '#b9baff') +
      (mag > 0.01 ? marker(acc.x, acc.y, acc.z, '◆', '#fff') : '') +
      '</svg><div>GLOBAL　' +
      global.axis +
      ' ' +
      global.name +
      '<br><b>' +
      (mag < 0.01
        ? 'ZERO'
        : (f?.localPlayer ? 'LOCAL ' : '') + (axis?.axis ?? '중심') + '　' + mag.toFixed(1) + ' m/s²') +
      '</b>' +
      (settings.hud === 2 && f ? '<br>FIELD　' + directions[f.selected].axis + ' · ' + f.fields.length : '') +
      '</div>'
    const t = directions[g.target],
      energy = b?.energy,
      price = energy?.price('shift') ?? 0
    let distance = Infinity
    if (t) {
      this.ray.origin.copy(p.body.position)
      this.ray.direction.fromArray(t.vector)
      for (const box of g.physics.collisions.solids)
        if (this.ray.intersectBox(box, this.hit))
          distance = Math.min(distance, this.hit.distanceTo(this.ray.origin))
    }
    const reason = !t
      ? '표면 없음'
      : t === global
        ? '현재 방향'
        : g.controller.state.locked
          ? '경직'
          : g.controller.shiftDelay
            ? '전환 대기'
            : energy && energy.value < price
              ? energy.emergency
                ? '비상 대기'
                : '비상 전환'
              : f?.localPlayer
                ? '국소장 우선'
                : price
                  ? '−' + price + ' EN'
                  : ''
    get('forecast').textContent =
      keyName('KeyQ') +
      '  ' +
      (t ? t.name + ' ' + t.axis + '  ' : '') +
      reason +
      (t && t !== global && settings.simple
        ? distance === Infinity
          ? ' · ⚠ 착지면 없음'
          : ' · 예상 ' + distance.toFixed(1) + 'm' + (distance > 35 ? ' ⚠ 낙하' : '')
        : '')
    get('forecast').classList.toggle('available', !!t && !g.controller.shiftDelay && t !== global)
    if (!b || !a || !f || !energy) return
    const ab = g.combat!.abilities,
      shield = a.shield
    const cooldown = {
      ...ab.cooldown,
      ...f.cooldown,
      local: f.charges ? 0 : f.cooldown.local,
      shift: g.controller.shiftDelay,
      dash: g.controller.charges ? 0 : g.controller.recharge,
      hole: a.hole.cooldown,
      shield: shield.cooldown,
      volley: shield.cooldown,
      collapse: a.collapse.cooldown,
    }
    deck.forEach(([id, key, icon, label, upgrade], i) => {
      const el = this.cells[i],
        lock = c && !c.has(id)
      el.hidden = !!lock && settings.hud !== 2
      if (el.hidden) return
      const charge =
        id === 'wave'
          ? ab.charge
          : id === 'crush'
            ? f.power
            : id === 'volley'
              ? shield.charge
              : id === 'collapse'
                ? a.gauge.value / 100
                : 0
      const cost = id === 'collapse' ? 0 : energy.price(id, charge)
      const short = id === 'pull' ? energy.value <= 0 : energy.value < cost
      const active =
        (id === 'shield' && shield.active) || (id === 'pull' && ab.held) || (id === 'hole' && a.hole.active)
      const missing = (id === 'throw' && !ab.held) || (id === 'volley' && !shield.active)
      const status = lock
        ? '잠김'
        : active
          ? 'ON'
          : cooldown[id] > 0
            ? cooldown[id].toFixed(1) + 's'
            : missing
              ? '—'
              : id === 'collapse'
                ? Math.floor(charge * 100) + '%'
                : short
                  ? id === 'shift' && !energy.emergency
                    ? '비상'
                    : '부족'
                  : charge > 0
                    ? Math.floor(charge * 100) + '%'
                    : cost + (id === 'pull' ? '/s' : '')
      const html =
        '<b>' +
        icon +
        ' ' +
        (shared[key] && !binds[key] && id !== 'throw' ? '↳' : '') +
        keyName(key) +
        '</b><span>' +
        label +
        (g.upgrades.r[upgrade] ? '+' : '') +
        '</span><small>' +
        status +
        '</small>'
      if (el.dataset.last !== html) {
        el.innerHTML = html
        el.dataset.last = html
      }
      el.className = active ? 'active' : lock || missing || cooldown[id] || short ? 'dim' : ''
      el.style.setProperty('--charge', Math.round(charge * 100) + '%')
      el.title = hints(keys[id]) + ' · ' + cost + ' EN'
    })
    const hint =
      energy.value < price
        ? '비상 전환 · ' + keyName('KeyQ')
        : ab.held
          ? hints('잡고 좌클릭 투척')
          : ab.charging
            ? hints('좌클릭 길게 충격파')
            : shield.active
              ? hints('C 길게 일제 발사')
              : ab.target.target && (!c || c.has('pull'))
                ? hints('우클릭 당김 → 잡고 좌클릭')
                : (c?.lesson ?? '')
    get('coach').textContent = settings.simple && settings.hud !== 1 ? c?.lesson || hint : ''
  }
}
