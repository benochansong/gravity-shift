import * as T from 'three'
import { get } from './HUD'
import { config, directions } from '../config/GameConfig'
import type { Game } from '../core/Game'

export class MovementHUD {
  private pos = new T.Vector3()
  private vel = new T.Vector3()
  private time = 0
  private ray = new T.Ray()
  private point = new T.Vector3()
  private prediction = new T.Vector3()
  private lines = true
  constructor(g: Game, signal: AbortSignal) {
    const view = g.view
    const options = get('options')
    options.replaceChildren()
    const sliders = [
      ['마우스 감도', 'sensitivity', 0.0006, 0.006, 0.0001],
      ['회전 속도', 'rotationSpeed', 3, 18, 1],
      ['거리', 'baseDistance', 2.7, 7, 0.1],
      ['기본 시야각', 'fov', 48, 90, 1],
      ['화면 진동 강도', 'intensity', 0, 1.5, 0.1],
      ['자동 정렬 강도', 'alignment', 0.5, 1.5, 0.1],
    ] as const
    for (const [name, key, min, max, step] of sliders) {
      const label = document.createElement('label')
      const control = document.createElement('input')
      const value = document.createElement('span')
      label.append(value, control)
      control.type = 'range'
      control.id = key
      Object.assign(control, { min, max, step, value: view[key] })
      const change = () => {
        view[key] = control.valueAsNumber
        value.textContent = name + '  ' + control.value
      }
      control.addEventListener('input', change, { signal })
      change()
      options.append(label)
    }
    get('lines').addEventListener('change', () => (this.lines = (get('lines') as HTMLInputElement).checked), {
      signal,
    })
    get('wide').addEventListener('change', () => (view.dashFov = (get('wide') as HTMLInputElement).checked), {
      signal,
    })
    if (g.lab) {
      document.querySelector('header small')!.textContent = 'GRAVITY PARKOUR LAB'
      get('race').hidden = false
    }
  }
  update(g: Game, dt: number) {
    const { controller: c, player: p, view, lab } = g
    get('speedlines').style.opacity = this.lines ? String(c.remaining ? 0.85 : c.surf ? 0.56 : 0) : '0'
    this.time -= dt
    if (this.time > 0) return
    this.time = 0.055
    get('motion').innerHTML =
      `<b>${c.speed.toFixed(1)}</b> m/s　${p.grounded ? '접지' : c.surf ? '서핑' : '공중'} · ${['일반', '근접', '와이드'][view.mode]}<br>대시 ${'◆'.repeat(c.charges)}${'◇'.repeat(Math.max(0, c.mods.charges - c.charges))} ${c.recharge ? c.recharge.toFixed(1) + 's' : ''}　추가 점프 ${c.extra ? '◆'.repeat(c.extra) : '◇'}`
    if (c.zero)
      get('motion').innerHTML =
        `<b>${c.speed.toFixed(1)}</b> m/s　무중력<br>대시 ${c.charges}/${c.mods.charges} · Space ↑ Ctrl ↓`
    const marker = get('landing')
    marker.hidden = true
    if (g.target >= 0) {
      const same = g.target === g.physics.gravity.index
      get('target').textContent =
        `Q · ${directions[g.target].name}${same ? ' · 현재' : c.shiftDelay ? ' · 대기' : ''}`
      if (!same && !c.shiftDelay && !g.fields?.localPlayer && !g.fields?.preview) this.predict(g)
    }
    if (lab) {
      let next = ''
      if (!lab.done) {
        const point = this.pos.copy(lab.points[lab.index]).project(view.camera)
        next =
          point.z > 1
            ? '뒤쪽'
            : point.x > 1
              ? '▶'
              : point.x < -1
                ? '◀'
                : point.y > 1
                  ? '▲'
                  : point.y < -1
                    ? '▼'
                    : ''
      }
      get('race').innerHTML =
        `<b>${lab.time.toFixed(2)}s</b>　${lab.index}/${lab.points.length}　최고 ${lab.best ? lab.best.toFixed(2) + 's' : '—'}<br>${next} ${lab.hint}`
    }
  }
  private predict(g: Game) {
    const down = this.point.fromArray(directions[g.target].vector)
    const pos = this.pos.copy(g.player.body.position)
    const vel = this.vel.copy(g.player.body.velocity)
    const step = 0.08
    for (let i = 0; i < 60; i++) {
      vel.addScaledVector(down, step * g.physics.gravity.strength).clampLength(0, config.maxSpeed)
      this.ray.origin.copy(pos)
      this.ray.direction.copy(vel).normalize()
      pos.addScaledVector(vel, step)
      let d = Infinity
      for (const b of g.physics.collisions.solids) {
        const hit = this.ray.intersectBox(b, this.prediction)
        if (hit) d = Math.min(d, hit.distanceTo(this.ray.origin))
      }
      if (d <= vel.length() * step) {
        const hit = this.ray.at(d, this.prediction).project(g.view.camera)
        if (
          Math.abs(hit.x) < 0.94 &&
          Math.abs(hit.y) < 0.85 &&
          Math.abs(hit.z) < 1 &&
          Math.hypot(hit.x, hit.y) > 0.1
        ) {
          const marker = get('landing')
          marker.hidden = false
          marker.style.left = 50 + hit.x * 50 + '%'
          marker.style.top = 50 - hit.y * 50 + '%'
        }
        return
      }
    }
  }
}
