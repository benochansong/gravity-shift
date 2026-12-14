import type { Game } from '../core/Game'
import { config } from '../config/GameConfig'
import { get } from '../ui/HUD'
import { cfg } from './DestructionConfig'
const key = 'gravity-shift.escape.best'
export class DestructionEscape {
  time = 0
  index = 0
  best = 0
  active = false
  done = false
  private next = 0
  private announced = -1
  constructor(private g: Game) {
    try {
      this.best = Number(localStorage.getItem(key)) || 0
    } catch {}
  }
  get enabled() {
    return !this.g.city!.war && this.g.city!.zone === 4
  }
  reset() {
    this.time = this.index = this.next = 0
    this.announced = -1
    this.active = this.done = false
  }
  recover() {
    if (!this.enabled || this.done || !this.index) return
    this.g.player.body.position.set(0, this.index === 1 ? 1.06 : 7, this.index === 1 ? 5 : -7)
    this.g.player.body.previousPosition.copy(this.g.player.body.position)
  }
  step() {
    if (!this.enabled || this.done) return
    const g = this.g,
      d = g.destruction!,
      p = g.player.body.position
    if (!this.active) {
      const moving = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft'].some((key) =>
        g.input.keys.has(key),
      )
      if (
        !moving &&
        !d.combat.destroyed &&
        !g.combat!.abilities.charging &&
        g.physics.gravity.index === 0 &&
        !g.advanced!.volume &&
        !g.fields!.fields.length
      )
        return
      this.active = true
    }
    this.time = Math.min(cfg.escape, this.time + config.step + 1e-12)
    if (this.time >= cfg.escape) {
      this.done = true
      this.active = false
      return
    }
    const gate = g.city!.gates[this.index]
    if (
      Math.abs(p.x) < 3 &&
      (this.index === 2 ? p.z < gate.position.z + 1.5 : Math.abs(p.z - gate.position.z) < 1.5) &&
      (this.index === 1 ? p.y > 4 && p.y < 16 : p.y < 4)
    ) {
      this.index++
      if (this.index === 3) {
        this.active = false
        this.done = true
        if (!g.advanced!.gauge.debug && (!this.best || this.best > this.time)) {
          this.best = this.time
          try {
            localStorage.setItem(key, String(this.best))
          } catch {}
        }
      }
    }
    if (this.next < 3 && this.announced !== this.next && this.time > 0.25 + this.next * 1.55) {
      this.announced = this.next
      d.hazard.warn('회랑 붕괴 · 중앙으로 이동')
    }
    if (this.next < 3 && this.time > 0.9 + this.next * 1.55) {
      const name = 'escape' + this.next++
      for (const n of g.city!.nodes)
        if (n.role === 'connector' && n.building.startsWith(name)) {
          d.hit(n, {
            id: 'escape-' + name,
            point: n.center,
            direction: g.player.up.clone().negate(),
            amount: 2000,
            depth: 0,
          })
        }
    }
  }
  draw() {
    const el = get('race')
    const text = this.done
      ? this.index === 3
        ? '탈출 성공 · R 재도전'
        : '시간 초과 · R 재도전'
      : ['충격파로 문 개방 · 첫 링', '2로 상승 · 파란 링', '1로 하강 · 출구'][this.index]
    el.innerHTML =
      'E / ESCAPE　<b>' +
      (cfg.escape - this.time).toFixed(1) +
      's</b>　' +
      this.index +
      '/3<br>' +
      text +
      '　최단 ' +
      (this.best ? this.best.toFixed(2) + 's' : '—')
    this.g.city!.gates.forEach((m, i) =>
      m.material.color.setHex(i < this.index ? 0x45597a : i === this.index ? 0x47ffee : 0x9796ff),
    )
  }
}
