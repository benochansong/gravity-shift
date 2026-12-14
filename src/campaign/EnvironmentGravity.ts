import * as T from 'three'
import { directions } from '../config/GameConfig'
import { GravityField } from '../fields/GravityField'
import type { Game } from '../core/Game'
import type { StageLoader } from './StageLoader'
import type { Point } from './StageConfig'
import { light, mesh } from '../utils/mesh'
export const chambers: Point[] = [
  [-12, 2, 10],
  [13, 2, 9],
  [-13, 3, -10],
  [13, 3, -11],
  [0, 6, 0],
]
const names = ['REVERSE', 'CHAOS', 'OVERLOAD', 'ZERO', 'COLLAPSE']
export class EnvironmentGravity {
  private serial = -100
  private next = 14
  private end = 0
  private turn = 0
  private announced = false
  private transient: GravityField[] = []
  private rings = new Map<GravityField, T.Group>()
  private zones: GravityField[] = []
  private prior = -1
  private rift?: GravityField
  warning = ''
  active = ''
  exposures = 0
  constructor(
    private s: StageLoader,
    private scene: T.Scene,
  ) {
    const { stage, zone: z } = s
    this.next = this.period()
    if (z.goals.includes('districts'))
      [0, 1, 2, 3, -1].forEach((d, i) => this.zones.push(this.add(chambers[i], d, 1, 6, 31)))
    else if (z.goals.includes('network') || z.goals.includes('tune') || (stage.id === 6 && z.elite)) {
      this.add(chambers[0], 0, 2, 6)
      this.add(chambers[1], 0, 0.4, 6)
      if (z.goals.includes('network')) {
        this.add(chambers[2], -1, 0, 6)
        this.add(chambers[3], 2, 1, 5)
        this.add([18, 7, -11], 1, 1, 4)
      }
    } else if (stage.id >= 9) {
      this.add([-22, 9, 0], 2, 0.5, 6)
      this.add([22, 9, 0], 3, 1.6, 6)
    }
    if (z.singularity && !z.elite) this.rift = this.add([0, 10, -6], -2, 2.2, 8, 40)
    if (z.falling) {
      this.add([0, 0, 7], 1, 2.3, 14, 38)
    }
  }
  private period() {
    const base = [15, 14, 18, 12, 16][this.turn % 5] - (this.s.stage.id === 10 ? 1 : 0)
    return Math.max(
      12,
      Math.min(18, base + ({ EASY: 2, HARD: -1, NIGHTMARE: -2 }[this.s.data.difficulty] ?? 0)),
    )
  }
  add(point: Point, axis: number, scale: number, r: number, priority = 25) {
    const kind = axis === -1 ? 'zero' : axis === -2 ? 'crush' : 'local'
    const field = new GravityField(
      this.serial--,
      kind,
      new T.Vector3(...point),
      axis < 0 ? new T.Vector3() : new T.Vector3(...directions[axis].vector),
      -1,
      1,
      true,
      r,
      Infinity,
      { priority, strength: kind === 'zero' ? 0 : 9.81 * scale },
    )
    this.s.ambient.push(field)
    if (r < 40) {
      const group = new T.Group()
      const mat = light(axis === -2 ? 0xff4273 : axis === -1 ? 0x479aff : scale > 1 ? 0xff954c : 0x8aeaff)
      for (let i = 0; i < 3; i++) {
        const ring = mesh(group, new T.TorusGeometry(r, 0.034, 5, 52), mat)
        ring.rotation.set(i === 1 ? Math.PI / 2 : 0, i === 2 ? Math.PI / 2 : 0, 0)
      }
      if (axis >= 0)
        group.add(new T.ArrowHelper(field.direction, new T.Vector3(), r * 0.6, mat.color.getHex(), 0.9, 0.7))
      group.position.copy(field.center)
      this.scene.add(group)
      this.rings.set(field, group)
    }
    return field
  }
  get count() {
    return this.turn
  }
  visit(g: Game) {
    const f = g.physics.gravity.resolver.field(g.player.body)
    return this.zones.findIndex((x) => f === x)
  }
  private resetStorm(g: Game, last: number) {
    for (const f of this.transient) {
      f.end()
      this.s.ambient.splice(this.s.ambient.indexOf(f), 1)
      const group = this.rings.get(f)
      if (group) {
        group.removeFromParent()
        group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose()
            o.material.dispose()
          } else if (o instanceof T.ArrowHelper) o.dispose()
        })
        this.rings.delete(f)
      }
    }
    if (this.prior >= 0 && last < this.end - 5) this.setGlobal(g, this.prior)
    this.prior = -1
    this.transient = []
    this.active = ''
  }
  private setGlobal(g: Game, axis: number) {
    const gravity = g.physics.gravity
    if (!gravity.set(axis)) return
    if (!g.fields!.localPlayer) {
      g.view.turn(g.player.up, gravity.up)
      g.player.align()
      g.controller.shifted()
    }
    g.hud.direction()
  }
  tick(g: Game, time: number, last: number) {
    const { zone: z } = this.s
    this.warning = ''
    if (this.rift) {
      this.rift.active = time % 12 >= 4
      if (time % 12 > 2 && !this.rift.active) this.warning = '⚠ 중앙 특이점 · 곧 흡인'
      if (this.rift.active && this.rift.center.distanceTo(g.player.body.position) < 2.2)
        g.battle!.receive(7, 'environment')
    }
    for (const [f, group] of this.rings) group.visible = f.active
    if (!z.storm) return
    if (this.active && time >= this.end) this.resetStorm(g, last)
    const index = this.turn % 5,
      delta = this.next - time
    if (delta <= 2 && delta > 0) {
      if (!this.announced) {
        g.sound.tone(240, 980, 0.12, 0.65)
        this.announced = true
      }
      const zone = [
        directions[g.physics.gravity.index ^ 1].name + ' · 전역',
        '좌우 측면 ↔',
        '중앙 ↓',
        '전역 0G',
        '중앙 ◎',
      ][index]
      this.warning = '⚠ ' + names[index] + ' · ' + zone + ' · ' + delta.toFixed(1) + 's'
    }
    if (delta <= 0) {
      this.active = names[index]
      this.end = time + 5
      this.announced = false
      this.turn++
      this.next = time + this.period()
      const scale = { EASY: 1.5, HARD: 2.3, NIGHTMARE: 2.5 }[this.s.data.difficulty] ?? 2
      const pulse = (p: Point, axis: number, n: number, r: number) =>
        this.transient.push(this.add(p, axis, n, r, 45))
      switch (index) {
        case 0:
          if (time - last > 1.2) {
            this.prior = g.physics.gravity.index
            this.setGlobal(g, this.prior ^ 1)
          }
          break
        case 1:
          pulse([-13, 6, 0], this.turn % 2 ? 4 : 3, 1, 11)
          pulse([13, 6, 0], this.turn % 2 ? 5 : 2, 1, 11)
          break
        case 2:
          pulse([0, 6, 0], 0, scale, 17)
          break
        case 3:
          pulse([0, 0, 0], -1, 0, 85)
          break
        case 4:
          pulse([0, 9, 0], -2, scale, 17)
          break
      }
      g.sound.tone(145, 38, 0.1, 1)
    }
    if (this.active) this.exposures++
    if (this.scene.fog instanceof T.FogExp2)
      this.scene.fog.density = this.active
        ? 0.016
        : this.warning
          ? 0.014
          : this.s.stage.id >= 9
            ? 0.006
            : 0.011
  }
  readout(g: Game, time: number) {
    const p = g.player.body,
      gravity = g.physics.gravity,
      f = gravity.resolver.field(p)
    const axis =
      f && 'direction' in f
        ? directions.find((d) => f.direction.dot(new T.Vector3(...d.vector)) > 0.99)?.name
        : undefined
    const who = f
      ? f.owner === -2
        ? '보스'
        : f.owner < 0
          ? '환경'
          : f.owner === p.id
            ? '내 기술'
            : '적'
      : '전역'
    const suffix = this.s.zone.storm
      ? '　' +
        (this.active
          ? this.active + ' ' + Math.ceil(this.end - time)
          : '폭풍 −' + Math.ceil(this.next - time)) +
        's'
      : ''
    return (
      who +
      ' ' +
      (f ? (axis ?? (f.kind === 'zero' ? '무중력' : '중심')) : directions[gravity.index].name) +
      ' ' +
      (gravity.accelerationAt(p).length() / 9.81).toFixed(1) +
      'G' +
      suffix
    )
  }
}
