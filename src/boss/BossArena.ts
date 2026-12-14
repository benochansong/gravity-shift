import * as T from 'three'
import type { BossManager } from './BossManager'
import { config, directions } from '../config/GameConfig'
import { GravityField } from '../fields/GravityField'
import { light, mesh } from '../utils/mesh'
import { DestructibleObject } from '../destruction/DestructibleObject'
const V = T.Vector3
export class BossArena {
  fields = new Map<GravityField, { ring: T.Group; end: number; spin: boolean }>()
  private serial = -2000
  private initial = -1
  private revert = 0
  private when = 0
  private supply = 0
  counters = 0
  private next = 15
  private singularity = new T.IcosahedronGeometry(1, 2)
  private black = light(0x100627)
  private rings = new T.TorusGeometry(1, 0.013, 5, 48)
  private hazard = light(0xff366c)
  private passive = light(0xffc664)
  private pool: T.Group[] = []
  show = true
  changes = 0
  constructor(private b: BossManager) {}
  enter() {
    const { g, spec } = this.b
    const late = g.stage!.late
    if (late) {
      late.art.aura.visible = false
      if (spec.stage === 10) late.art.rotor.visible = false
    }
    for (let i = 0; i < this.b.rules.cells; i++)
      g.battle!.cells.spawn(i % 2 ? 2 : 0, new V(i % 2 ? -9 : 9, 1, 15 - i * 6))
  }
  get scaled() {
    return 1 - 0.1 * Math.min(4, this.b.broken)
  }
  field(pos: T.Vector3, r: number, axis: number, seconds: number, power = 1, spin = false, ambient = false) {
    if (this.fields.size >= 9) return
    const kind = axis === -1 ? 'zero' : axis === -2 ? 'crush' : 'local'
    const dir = axis < 0 ? new V() : new V(...directions[axis].vector)
    const f = new GravityField(this.serial--, kind, pos, dir, -2, 1, true, r, seconds, {
      strength: 9.81 * power * (ambient ? 1 : this.scaled),
      priority: ambient ? 36 : spin ? 86 : 85,
    })
    const ring = this.pool.pop() ?? new T.Group()
    if (!ring.children.length)
      for (let i = 0; i < 3; i++)
        mesh(ring, this.rings, this.hazard).rotation.set(
          i === 1 ? Math.PI / 2 : 0,
          i === 2 ? Math.PI / 2 : 0,
          0,
        )
    if (ring.children.length === 3) {
      const core = mesh(ring, this.singularity, this.black)
      core.scale.setScalar(0.14)
      mesh(ring, this.rings, light(0xab72ff)).scale.setScalar(0.19)
    }
    ring.children.forEach((m, i) => {
      if (i < 3) (m as T.Mesh).material = ambient ? this.passive : this.hazard
      else m.visible = axis === -2
    })
    ring.scale.setScalar(r)
    ring.position.copy(pos)
    this.b.g.renderer.scene.add(ring)
    this.b.g.stage!.ambient.push(f)
    this.fields.set(f, { ring, end: this.b.time + seconds, spin })
    return f
  }
  shift(axis: number) {
    const b = this.b,
      g = b.g
    if (this.initial < 0 || g.campaign!.lastShift >= this.when) this.initial = g.physics.gravity.index
    this.when = g.campaign!.time
    this.revert = b.time + 3.6 * this.scaled
    this.apply(axis)
  }
  private apply(axis: number) {
    const g = this.b.g,
      gravity = g.physics.gravity
    if (!gravity.set(axis)) return
    if (!g.fields!.localPlayer) {
      g.view.turn(g.player.up, gravity.up)
      g.player.align()
      g.controller.shifted()
    }
    g.hud.direction()
    g.sound.tone(250, 38, 0.12, 0.6)
  }
  private restore() {
    if (this.initial < 0) return
    if (this.b.g.campaign!.lastShift < this.when) this.apply(this.initial)
    this.initial = -1
  }
  private remove(f: GravityField) {
    const { ring } = this.fields.get(f)!
    this.fields.delete(f)
    f.end()
    ring.removeFromParent()
    this.pool.push(ring)
    const list = this.b.g.stage!.ambient,
      i = list.indexOf(f)
    if (i >= 0) list.splice(i, 1)
  }
  clear(all = true) {
    for (const f of this.fields.keys()) if (all || f.priority > 40) this.remove(f)
    this.restore()
  }
  tick() {
    const b = this.b
    if (b.time >= this.revert) this.restore()
    for (const [f, o] of this.fields) {
      o.ring.visible = this.show || !b.lab
      if (b.time >= o.end) {
        this.remove(f)
        continue
      }
      if (o.spin) {
        o.ring.rotation.y += config.step * 3
        f.direction.set(Math.cos(b.time * 2), 0, Math.sin(b.time * 2)).normalize()
      }
    }
    if (b.live && b.time > this.next) {
      this.next = b.time + 20
      if (
        this.supply < 4 &&
        b.g.physics.objects.filter(
          (o) =>
            o.body.mass > 8 &&
            o.body.mass <= 150 &&
            o.body.position.distanceTo(b.g.player.body.position) < 21,
        ).length < 3
      )
        this.scrap()
    }
  }
  scrap() {
    const b = this.b,
      g = b.g
    this.supply++
    const p = b.player.clone().addScaledVector(g.player.up, 3)
    const node = new DestructibleObject(
      -3000 - this.supply,
      '전투 보급',
      'lightMetal',
      'machine',
      p,
      new V(2, 1.7, 2),
      5,
      'boss',
      [],
    )
    node.prior = {
      id: 'supply' + this.supply,
      point: p,
      amount: 200,
      direction: g.player.up.clone(),
      depth: 0,
    }
    g.destruction!.debris.fracture.fracture(node)
  }
  collapse(n = 1) {
    const { g } = this.b
    for (const o of g.stage!.supports.filter((o) => !o.removed).slice(0, n)) {
      g.destruction!.hit(o, {
        id: 'boss' + o.id,
        amount: 1e4,
        direction: g.physics.gravity.up.clone().negate(),
        point: o.center,
        depth: 0,
      })
    }
    this.changes++
  }
  reshape() {
    const b = this.b
    b.hud.say('DIMENSION COLLAPSE', 1.8)
    if (b.g.stage!.zone.rebuild) b.event?.reshape()
    else this.collapse()
    this.changes++
  }
  phase() {
    const b = this.b,
      id = b.spec.stage
    this.clear()
    if (id === 3 || id === 4) this.collapse(b.index)
    if (id === 6) this.field(new V(0, 5, 0), 7, b.index % 2 ? 0 : -1, 18, 1.65, false, true)
    if (id >= 9) {
      if (id === 9 || b.index === 3) this.reshape()
      if (b.index >= 1) {
        this.field(new V(-15, 4, 11), 7, 0, 999, 2, false, true)
        this.field(new V(14, 4, -13), 7, -1, 999, 0, false, true)
        this.field(new V(14, 4, 10), 7, 0, 999, 0.4, false, true)
      }
      if (b.index >= 3) this.collapse(2)
    }
    if (b.index <= b.rules.cells) {
      const g = b.g
      g.battle!.cells.spawn(0, b.player.clone().addScaledVector(g.player.up, 1))
      g.battle!.energy.add(18, '페이즈')
    }
  }
  dispose() {
    this.clear()
    this.rings.dispose()
    this.singularity.dispose()
    this.black.dispose()
    for (const group of this.pool) ((group.children[4] as T.Mesh).material as T.Material).dispose()
    this.hazard.dispose()
    this.passive.dispose()
    this.pool.length = 0
  }
}
