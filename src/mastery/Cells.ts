import { Body, Sphere, Material } from 'cannon-es'
import * as T from 'three'
import { glow, light, mesh } from '../utils/mesh'
import type { CombatManager } from './CombatManager'
import type { EnemyBase } from '../enemies/EnemyBase'
export const names = [
  'HEALTH CELL',
  'LARGE HEALTH CELL',
  'GRAVITY CELL',
  'OVERCHARGE CELL',
  'ULTIMATE CORE',
  'ARMOR MODULE',
]
const colors = [0x58ff98, 0xeaffef, 0x39eeff, 0x318aff, 0xcb6aff, 0xffb434]
const gem = new T.OctahedronGeometry(0.32),
  loop = new T.TorusGeometry(0.39, 0.023, 5, 16)
const palette = colors.map(light)
export class Cells {
  pool: { body: Body; model: T.Group; kind: number; expires: number }[] = []
  constructor(private c: CombatManager) {
    this.reset()
  }
  spawn(kind: number, pos: T.Vector3) {
    const { g, time } = this.c
    let slot = this.pool.find((s) => !s.body.world)
    if (!slot) {
      if (this.pool.length >= 12) return
      const model = new T.Group()
      mesh(model, gem, palette[kind])
      mesh(model, loop, palette[kind])
      glow(model, 0xffffff, 0, 0, 0, 1.6, 0.52)
      g.renderer.scene.add(model)
      const body = new Body({
        mass: 1.2,
        shape: new Sphere(0.36),
        material: new Material({ restitution: 0.18, friction: 0.4 }),
        collisionFilterGroup: 2,
        collisionFilterMask: 1,
      })

      slot = { model, body, kind, expires: 0 }
      this.pool.push(slot)
    }
    const { body, model } = slot
    const p = pos.clone()
    for (let i = 0; i < 7 && g.physics.collisions.solids.some((box) => box.distanceToPoint(p) < 0.37); i++)
      p.addScaledVector(g.physics.gravity.up, 0.5)
    if (g.physics.collisions.solids.some((box) => box.distanceToPoint(p) < 0.37)) {
      model.visible = false
      return
    }
    slot.kind = kind
    slot.expires = time + 32
    model.visible = true
    model.position.copy(p)
    for (const o of model.children) if (o instanceof T.Mesh) o.material = palette[kind]
    body.position.set(p.x, p.y, p.z)
    body.previousPosition.copy(body.position)
    body.aabbNeedsUpdate = true
    body.velocity.setZero()
    body.force.setZero()
    body.angularVelocity.setZero()
    body.wakeUp()
    g.physics.world.addBody(body)
    g.fields!.register(body, 0)
  }
  drop(e: EnemyBase) {
    const { m, rules } = this.c
    const roll = Math.random()
    if (roll > rules.supply * (m.damage.health <= 40 ? 0.8 : 0.43)) return
    const k =
      e.kind === 'Guardian'
        ? 1
        : e.kind === 'Controller' && m.kills % 3 === 0
          ? 4
          : m.damage.health <= 55
            ? 0
            : Math.random() < 0.5
              ? 2
              : [0, 3, 5][m.kills % 3]
    this.spawn(k, e.pos)
  }
  collect(kind: number) {
    const c = this.c,
      d = c.m.damage
    if (c.g.trial?.kind === 'master' && c.g.trial.index === 7 && kind >= 2) return
    if (kind <= 1) d.health = Math.min(c.g.upgrades.hp, d.health + (kind ? 40 : 20))
    if (kind === 2 || kind === 3) c.energy.add(kind === 2 ? 20 : 40, names[kind])
    if (kind === 3) c.energy.boost = 8
    if (kind === 4) c.charge(15, names[kind])
    if (kind === 5) c.armorUntil = c.time + 10
    c.hud.notify(names[kind], 1)
    c.g.sound.tone(420, 850, 0.05, 0.2)
  }
  tick() {
    const { m, time, g } = this.c
    for (const s of this.pool) {
      if (!s.body.world) continue
      const p = s.model.position.copy(s.body.position)
      s.model.rotation.y = time * 2.8
      s.model.rotation.z = time
      const close = p.distanceTo(g.player.body.position) < 1.46 && m.perception.clear(p, m.player)
      if (
        close ||
        s.expires <= time ||
        p.y < -0.2 ||
        p.y > 27.2 ||
        Math.abs(p.x) > 30 ||
        Math.abs(p.z) > 30
      ) {
        s.model.visible = false
        g.physics.world.removeBody(s.body)
        if (close && m.damage.health > 0) this.collect(s.kind)
      }
    }
  }
  clear() {
    for (const s of this.pool) {
      if (s.body.world) this.c.g.physics.world.removeBody(s.body)
      s.model.visible = false
    }
  }
  reset() {
    this.clear()
    if (this.c.mastery) {
      const zone = this.c.g.city!.zone
      if (zone === 1) names.forEach((_, i) => this.spawn(i, new T.Vector3((i - 2.5) * 2, 1, 15)))
      else for (const s of [-1, 1]) this.spawn(s === 1 ? 2 : 0, new T.Vector3(s * 9, 1, 14))
    }
  }
}
