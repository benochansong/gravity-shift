import * as C from 'cannon-es'
import * as T from 'three'
import type { Game } from '../core/Game'
import type { PhysicsObject } from '../objects/PhysicsObject'
import { combatConfig as cfg } from './CombatConfig'

export class TargetingSystem {
  readonly objects = new Map<C.Body, PhysicsObject>()
  readonly direction = new T.Vector3()
  private from = new C.Vec3()
  private to = new C.Vec3()
  private delta = new T.Vector3()
  surface?: C.Body
  target?: PhysicsObject
  distance = 0
  blocked = false
  constructor(private g: Game) {
    for (const o of g.physics.objects) this.objects.set(o.body, o)
  }
  resistance(o: PhysicsObject) {
    if ((this.g.fieldLab || this.g.apocalypseLab) && this.g.fields) return this.g.fields.resistanceOf(o.body)
    return this.g.combatLab?.units.get(o)?.specs[2] ?? 0
  }
  name(o: PhysicsObject) {
    const dummy = this.g.combatLab?.units.get(o)
    if (dummy) return dummy.type + ' · ' + dummy.specs[0]
    const enemy = this.g.enemies?.units.get(o.body)
    if (enemy) return enemy.spec.name
    const shape = o.body.shapes[0]
    return shape instanceof C.Sphere ? '금속 구체' : shape instanceof C.Box ? '금속 상자' : '기계 부품'
  }
  available(o: PhysicsObject) {
    return !!o.body.mass && !this.g.combatLab?.units.get(o)?.respawn
  }
  light(o: PhysicsObject) {
    return o.body.mass <= cfg.pull.mass && this.resistance(o) < 0.7 && !!o.body.mass
  }
  clear(o: PhysicsObject) {
    const from = this.g.player.body.position
    this.delta.copy(o.body.position).sub(from)
    const d = this.delta.length()
    return (
      this.g.physics.collisions.cameraLimit(this.fromVector.copy(from), this.delta.normalize(), d) >= d - 1e-4
    )
  }
  private fromVector = new T.Vector3()

  aim(ignore?: PhysicsObject) {
    const { camera } = this.g.view
    camera.getWorldDirection(this.direction)
    const p = camera.position
    this.from.set(p.x, p.y, p.z)
    this.to.set(p.x + this.direction.x * 90, p.y + this.direction.y * 90, p.z + this.direction.z * 90)
    this.surface = undefined
    this.target = undefined
    let nearest = Infinity
    this.g.physics.world.raycastAll(this.from, this.to, { skipBackfaces: true }, (hit) => {
      if (
        !hit.body ||
        hit.body.collisionFilterGroup === 2 ||
        hit.body === this.g.player.body ||
        hit.body === ignore?.body ||
        hit.distance >= nearest
      )
        return
      nearest = hit.distance
      this.surface = hit.body
      this.target = this.objects.get(hit.body)
    })
    const target = this.current()
    this.distance = target ? target.body.position.distanceTo(this.g.player.body.position) : 0
    this.blocked = !!target && (!this.clear(target) || this.distance > cfg.pull.range)
    return target
  }
  private current(): PhysicsObject | undefined {
    return this.target
  }
  hits(range: number, max: number, cone = false) {
    const p = this.g.player.body.position
    const cutoff = Math.cos((cfg.push.angle * Math.PI) / 360)
    const result = []
    for (const o of this.objects.values()) {
      if (!this.available(o) && !this.g.enemies?.units.get(o.body)?.anchored) continue
      const d = o.body.position.distanceTo(p)
      if (d > range) continue
      const dir = this.delta.copy(o.body.position).sub(p).normalize()
      if (cone && dir.dot(this.direction) < cutoff) continue
      if (this.clear(o)) result.push({ o, d })
    }
    return result.sort((a, b) => a.d - b.d).slice(0, max)
  }
}
