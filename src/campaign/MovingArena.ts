import * as C from 'cannon-es'
import * as T from 'three'
import { mesh, box, light, steel } from '../utils/mesh'
import type { DestructionCity } from '../levels/DestructionCity'
import type { Game } from '../core/Game'
import type { StageLoader } from './StageLoader'
import type { DestructibleObject } from '../destruction/DestructibleObject'
import { config } from '../config/GameConfig'

export class MovingArena {
  deck = new T.Group()
  body?: C.Body
  private bounds?: T.Box3
  private bridge?: ReturnType<DestructionCity['physics']['fixed']>
  private plate = new T.Group()
  private partition?: DestructibleObject
  private size = new T.Vector3(8, 0.6, 8)
  phase = 0
  next = 7
  contact = false
  ridden = 0
  warning = ''
  constructor(
    private s: StageLoader,
    private city: DestructionCity,
  ) {
    const { scene, physics } = city,
      z = s.zone
    if (z.moving) {
      mesh(this.deck, new T.CylinderGeometry(4, 4, 0.6, 40), steel)
      mesh(this.deck, new T.TorusGeometry(3.7, 0.08, 5, 40), light(0x50ffba), 0, 0.31, 0).rotation.x =
        Math.PI / 2
      for (let i = 0; i < 4; i++)
        box(this.deck, light(0x70f5ff), 0, 0.31, 0, 7, 0.02, 0.12).rotation.y = (i * Math.PI) / 4
      this.deck.position.set(0, 1, 9)
      this.body = new C.Body({
        type: C.Body.KINEMATIC,
        shape: new C.Cylinder(4, 4, 0.6, 40),
        position: new C.Vec3(0, 1, 9),
        material: new C.Material({ friction: 0.8, restitution: 0 }),
      })
      physics.world.addBody(this.body)
      this.bounds = physics.collisions.add(this.deck.position, this.size)
      scene.add(this.deck)
    }
    if (z.rebuild) {
      this.partition = city.node('분리벽', 'lightMetal', 'wall', [-11, 3, -3], [6, 6, 0.5], 8)
      box(this.plate, steel, 0, 0, 0, 9, 0.6, 6)
      box(this.plate, light(0x65ffbc), 0, 0.24, 0, 9.04, 0.07, 6.04)
      this.plate.visible = false
      scene.add(this.plate)
    }
  }
  get dock() {
    return this.deck.position.y > 4
  }
  get link() {
    return this.plate.position.clone().add(new T.Vector3(0, 1.3, 0))
  }
  rebuild(g: Game, time: number) {
    const { physics } = this.city
    // Keep a second route if debris has settled across the original landing.
    const fallback = time > this.next + 3
    const newPos = new T.Vector3(this.phase % 2 ? -10 : 10, fallback ? 9 : 4, fallback ? -12 : -3)
    const size = new T.Vector3(9, 0.6, 6)
    const box = new T.Box3().setFromCenterAndSize(newPos, size)
    if (
      physics.world.bodies.some(
        (b) => b.mass > 0 && box.distanceToPoint(new T.Vector3().copy(b.position)) < b.boundingRadius + 0.2,
      )
    ) {
      this.warning = '⚠ 회랑 대기 · 착지 구역 비우기'
      return false
    }
    if (this.bridge) {
      physics.world.removeBody(this.bridge.body)
      physics.collisions.remove(this.bridge.box)
    }
    this.bridge = physics.fixed(newPos, size)
    this.plate.visible = true
    this.plate.position.copy(newPos)
    if (this.partition && !this.partition.removed)
      g.destruction!.hit(this.partition, {
        amount: 1000,
        id: 'rift',
        point: this.partition.center,
        direction: new T.Vector3(0, 1, 0),
        depth: 0,
      })
    this.phase++
    this.next = time + 17
    g.enemies!.graph.invalidate()
    for (const e of g.enemies!.units.values()) {
      e.path = []
      e.pathAt = 0
    }
    g.sound.tone(300, 50, 0.12, 0.75)
    g.advanced!.effects.flash(newPos, 0x57ffbd, 5)
    return true
  }
  before(g: Game, time: number) {
    const b = this.body
    this.warning = ''
    if (this.s.zone.rebuild && !this.s.zone.elite) {
      if (time >= this.next) this.rebuild(g, time)
      else if (time > this.next - 2.5)
        this.warning =
          '⚠ ' + (this.phase % 2 ? '왼쪽' : '오른쪽') + ' 회랑 재배치 ' + Math.ceil(this.next - time) + '초'
    }
    if (!b) return
    const t = time * 0.75
    b.velocity.set(1.9 * Math.cos(t), 1.5 * Math.sin(t), 0)
    b.angularVelocity.set(0, 0.48, 0)
  }
  carry(g: Game) {
    if (
      !this.contact ||
      !this.body ||
      !g.player.grounded ||
      g.controller.remaining ||
      ['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((k) => g.input.keys.has(k))
    )
      return
    const p = g.player.body,
      vel = this.body.getVelocityAtWorldPoint(p.position, new C.Vec3())
    p.velocity.x = vel.x
    p.velocity.z = vel.z
  }
  after(g: Game) {
    const b = this.body
    if (!b) return
    this.deck.position.copy(b.position)
    this.deck.quaternion.copy(b.quaternion)
    this.city.physics.collisions.updateBox(this.bounds!, this.deck.position, this.size)
    const p = g.player.body
    this.contact =
      g.player.grounded &&
      g.physics.world.contacts.some(
        (c) => c.enabled && ((c.bi === b && c.bj === p) || (c.bj === b && c.bi === p)),
      )
    if (this.contact) this.ridden += config.step
  }
}
