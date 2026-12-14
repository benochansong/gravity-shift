import { hints } from '../input/Bindings'
import * as T from 'three'
import type { BossManager } from './BossManager'
import type { Part } from './BossModel'
import { directions } from '../config/GameConfig'
import './boss.css'
export class BossHUD {
  root = document.createElement('div')
  private rotation = new T.Quaternion()
  private vector = new T.Vector3()
  private next = 0
  private notice = ''
  private until = 0
  private pop = ''
  private ttl = 0
  weak = true
  debug = false
  constructor(private b: BossManager) {
    this.root.id = 'boss-hud'
    this.root.hidden = true
    document.body.append(this.root)
    document.body.classList.add('boss-fight')
    this.root.style.setProperty('--signal', '#' + b.spec.color.toString(16).padStart(6, '0'))
  }
  say(s: string, duration: number) {
    this.notice = s
    this.until = this.b.time + duration
  }
  damage(n: number, p: Part, critical: boolean) {
    this.pop =
      (critical ? '✦ ' : '') + p.name + '　−' + n + (p.hp ? '　' + Math.ceil(p.hp) + '/' + p.max : '')
    this.ttl = this.b.time + 0.8
  }
  draw() {
    const b = this.b,
      { g, model: m, spec, time: t } = b,
      cam = g.view.camera
    if (!b.event || b.state === 'CLEANUP') return
    this.root.hidden = g.campaign!.frozen
    if (b.run) {
      g.player.model.visible = false
      cam.position.set(8, 5, spec.stage === 10 ? 24 : 16).add(m.pos)
      const width = spec.stage === 10 ? 39 : 29
      cam.position.clampScalar(-width, width)
      cam.position.y = Math.max(1, Math.min(width - 3, cam.position.y))
      cam.up.set(0, 1, 0)
      cam.lookAt(m.pos)
    }
    for (const p of m.bodyMap.values()) {
      const scale = p.node.getWorldScale(this.vector).x
      p.debug.scale.setScalar(p.sphere.radius / scale)
      p.target.scale.setScalar((0.96 * p.sphere.radius) / scale)
      p.debug.visible = this.debug && !b.run
      p.target.visible =
        !b.run &&
        this.weak &&
        (p.kind === 'weak' || (p.kind === 'core' && b.exposed) || (p.kind === 'armor' && !b.exposed))
      if (p.target.visible)
        p.target.quaternion.copy(p.node.getWorldQuaternion(this.rotation).invert()).multiply(cam.quaternion)
    }
    if (t < this.next) return
    this.next = t + 0.055
    const left = Math.max(0, b.until - t),
      ph = spec.phases,
      gravity = g.physics.gravity
    const actual = gravity.accelerationAt(g.player.body),
      field = gravity.resolver.field(g.player.body)
    const axis = this.vector.copy(actual).normalize()
    const local =
      directions.find((d) => axis.x * d.vector[0] + axis.y * d.vector[1] + axis.z * d.vector[2] > 0.98)
        ?.axis ?? (actual.length() < 0.01 ? 'ZERO' : '중심')
    let note = this.until > t ? this.notice : ''
    if (b.state === 'OUTRO' && spec.stage === 10)
      note = left > 2.7 ? 'CONTROL... LOST.' : left > 1.4 ? 'GRAVITY... RESTORING.' : 'REALITY... IS YOURS.'
    const winding = b.state === 'ATTACK_WINDUP'
    const status = b.state === 'DEFENDING' ? '방어막' : b.exposed ? '핵 노출' : '핵 차폐'
    const warning = b.attacks.warning
    const angle = this.vector
      .copy(b.attacks.origin)
      .sub(cam.position)
      .applyQuaternion(this.rotation.copy(cam.quaternion).invert())
    const from =
      angle.z > 0 ? '뒤' : Math.abs(angle.x) > Math.abs(angle.z) * 0.6 ? (angle.x < 0 ? '좌' : '우') : '정면'
    this.root.innerHTML = `<section><div><strong>${spec.id}</strong><span>${b.hp.toLocaleString()} / ${b.max.toLocaleString()}</span></div>
 <div class="boss-meter">${ph
   .map((p, i) => `<i style="width:${100 * ((ph[i - 1]?.floor ?? 1) - p.floor)}%"></i>`)
   .reverse()
   .join('')}<em style="width:${(100 * b.hp) / b.max}%"></em></div>
 <div><b>${b.index + 1} / ${ph.length}　${b.phase.name}</b><span>${Math.floor(t / 60)}∶${String(Math.floor(t % 60)).padStart(2, '0')}</span></div>
 <div><span>${status} · 파괴 ${b.broken}/${b.possible}</span><span>전역 ${directions[gravity.index].axis}　${field?.owner === -2 ? '보스장' : '현재'} ${local} ${(actual.length() / 9.81).toFixed(1)}G</span></div></section>
 ${warning ? `<mark>${winding ? '⚠ ' + from + ' ' + left.toFixed(1) + 's' : '◆'}　${hints(warning)}</mark>` : note ? '<output>' + note + '</output>' : ''}
 ${t < this.ttl ? '<small>' + this.pop + '</small>' : ''}`
  }
  dispose() {
    this.root.remove()
    document.body.classList.remove('boss-fight')
  }
}
