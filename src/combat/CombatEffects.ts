import * as T from 'three'
import type { Game } from '../core/Game'
import { glow, mesh } from '../utils/mesh'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { AbilityManager } from './AbilityManager'
import type { Ability } from './CombatConfig'

const forward = new T.Vector3(0, 0, 1)
function flashPool(parent: T.Group) {
  const group = new T.Group()
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const ring = mesh(group, new T.TorusGeometry(1, 0.021, 5, 48), mat)
  const shell = mesh(group, new T.SphereGeometry(1, 24, 12), mat.clone())
  const geom = new T.BufferGeometry()
  const vertices = []
  for (let i = 0; i < 84; i++) {
    const v = new T.Vector3().randomDirection().multiplyScalar(0.15 + Math.random() * 0.85)
    vertices.push(v.x, v.y, v.z)
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const points = new T.Points(
    geom,
    new T.PointsMaterial({ size: 0.069, transparent: true, depthWrite: false }),
  )
  group.add(points)
  parent.add(group)
  group.visible = false
  return { group, ring, shell, points, time: 0, size: 1, travel: 0 }
}

export class CombatEffects extends T.Group {
  private pool = Array.from({ length: 16 }, () => flashPool(this))
  private cursor = 0
  private aura = glow(this, 0xab46ff, 0, 0, 0, 4)
  private charge = mesh(
    this,
    new T.TorusGeometry(1.25, 0.026, 5, 48),
    new T.MeshBasicMaterial({ color: 0xca95ff }),
  )
  private beam = mesh(
    this,
    new T.CylinderGeometry(0.021, 0.045, 1, 8),
    new T.MeshBasicMaterial({ color: 0xbe75ff }),
  )
  private orbit = new T.Group()
  private outline = new T.Box3Helper(new T.Box3(), 0xc492ff)
  private tail = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x96faff, transparent: true, opacity: 0.8 }),
  )
  private shot?: PhysicsObject
  private lift = new T.Vector3()
  private axis = new T.Vector3(0, 1, 0)
  private highlights = Array.from({ length: 12 }, () => glow(this, 0x3afaff, 0, 0, 0, 3, 0.42))
  private flash = 0
  private soundDelay = 0
  private hum = 0
  reduced = false
  constructor(
    private g: Game,
    private a: AbilityManager,
  ) {
    super()
    this.tail.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(54), 3))
    this.tail.frustumCulled = false
    this.tail.visible = false
    this.add(this.tail, this.orbit, this.outline)
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6
      glow(this.orbit, 0xd270ff, Math.sin(angle), Math.cos(angle), Math.sin(2 * angle) * 0.48, 0.4, 0.95)
    }
    this.outline.box.makeEmpty()
    this.cancel()
  }
  cancel() {
    this.shot = undefined
    this.flash = 0
    for (const sprite of this.highlights) sprite.visible = false
    this.pool.forEach((f) => {
      f.time = 0
      f.group.visible = false
    })
    this.tail.visible =
      this.charge.visible =
      this.aura.visible =
      this.orbit.visible =
      this.beam.visible =
      this.outline.visible =
        false
  }
  private burst(pos: T.Vector3, color: number, size: number, travel = 0) {
    const f = this.pool[this.cursor++ % this.pool.length]
    f.time = 0.43
    f.size = size
    f.travel = travel
    f.group.visible = true
    f.group.position.copy(pos)
    f.group.quaternion.setFromUnitVectors(forward, travel ? this.a.direction : this.g.physics.gravity.up)
    for (const part of [f.ring, f.shell, f.points]) (part.material as T.MeshBasicMaterial).color.setHex(color)
    f.points.geometry.setDrawRange(0, Math.min(84, Math.round(size * 16)))
    f.shell.scale.z = travel ? 0.23 : 1
    f.group.scale.setScalar(0.1)
  }
  hit(pos: T.Vector3, rank: number, count: number) {
    this.g.presentation?.hit(pos, rank)
    this.burst(pos, [0xffb54a, 0xf6cc7b, 0xff895a, 0xff5169, 0xdb86ff][rank], 0.68 + rank * 0.48)
    if (this.soundDelay <= 0) {
      const gain = Math.min(1, 12 / Math.max(1, pos.distanceTo(this.g.view.camera.position)))
      this.g.sound.tone(
        400 + rank * 140 + Math.min(count, 10) * 40,
        69,
        0.046 * gain,
        0.14,
        'triangle',
        0,
        rank >= 3,
      )
      this.g.sound.tone(106, 36, (0.045 + rank * 0.025) * gain, 0.24)
      this.soundDelay = 0.077
    }
    if (!this.reduced && rank > 1 && this.g.view.camera.position.distanceTo(pos) < 18)
      this.g.view.hit(rank * 0.18)
  }
  cast(type: Ability, power: number, object?: PhysicsObject) {
    const { sound, view, player } = this.g
    if (type === 'pull') return
    player.suit.strike = 0.21
    this.flash = 0.23
    const hit = [...this.a.impact.sources.entries()].filter(([, src]) => src.ability === type).slice(-12)
    this.highlights.forEach((s, i) => {
      s.visible = !!hit[i]
      if (s.visible) s.position.copy(hit[i][0].position)
    })
    const wave = type === 'wave'
    if (!this.reduced) view.hit(wave ? power + 0.4 : 0.48)
    if (type === 'throw' && object) {
      this.shot = object
      const attr = this.tail.geometry.getAttribute('position')
      const p = object.model.position
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, p.x, p.y, p.z)
    }
    this.burst(
      object?.model.position ?? player.model.position,
      wave ? 0xac73ff : 0x52faff,
      wave ? 6 + 12 * power : 4,
      wave ? 0 : 9,
    )
    sound.tone(wave ? 155 : 240, 31, wave ? 0.24 : 0.16, wave ? 0.62 : 0.29)
    sound.tone(type === 'push' ? 1300 : 620, 80, 0.052, 0.19, 'triangle')
    if (!this.reduced)
      document.getElementById('reticle')?.animate(
        [
          { scale: '1.65', filter: 'blur(2px)' },
          { scale: '1', filter: 'blur(0px)' },
        ],
        { duration: 225 },
      )
  }
  update(dt: number, color: string) {
    this.soundDelay -= dt
    this.hum -= dt
    this.flash = Math.max(0, this.flash - dt)
    for (const sprite of this.highlights)
      if (sprite.visible) {
        sprite.material.opacity = this.flash * (this.reduced ? 0.4 : 2.1)
        sprite.visible = this.flash > 0
      }
    const { held, charge, target } = this.a,
      p = this.g.player.model.position
    const focus = held ?? target.target
    this.outline.visible = !!focus
    if (focus) {
      const b = focus.body
      b.updateAABB()
      this.outline.box.min.copy(b.aabb.lowerBound)
      this.outline.box.max.copy(b.aabb.upperBound)
      ;(this.outline.material as T.LineBasicMaterial).color.set(color)
    }
    this.orbit.visible = this.beam.visible = !!held
    this.charge.visible = charge > 0
    this.aura.visible = !!held || charge > 0
    if (this.aura.visible) {
      const at = held?.model.position ?? p
      this.aura.position.copy(at)
      this.aura.material.opacity = this.reduced ? 0.16 : 0.35 + charge * 0.5
      this.charge.position.copy(p)
      this.charge.rotation.x += dt * 4
      this.charge.rotation.y += dt * 3
      this.orbit.position.copy(at)
      this.orbit.rotation.y += dt * 3
      this.orbit.rotation.z += dt * 2
      this.beam.position.lerpVectors(at, p, 0.5)
      this.beam.scale.y = at.distanceTo(p)
      this.beam.quaternion.setFromUnitVectors(this.axis, this.lift.copy(at).sub(p).normalize())
      if (this.hum <= 0) {
        const freq = held ? 130 - held.body.mass * 0.4 : 180 + 410 * charge
        this.g.sound.tone(freq, freq + 12, 0.038, 0.32)
        this.hum = 0.14
      }
    }
    this.tail.visible =
      !!this.shot && this.a.impact.sources.has(this.shot.body) && this.shot.body.velocity.length() > 5
    if (this.shot && this.tail.visible) {
      const attr = this.tail.geometry.getAttribute('position') as T.BufferAttribute
      attr.array.copyWithin(3, 0)
      const at = this.shot.model.position
      attr.setXYZ(0, at.x, at.y, at.z)
      attr.needsUpdate = true
    }
    for (const f of this.pool) {
      if (f.time <= 0) continue
      f.time -= dt
      f.group.visible = f.time > 0
      const alpha = Math.max(0, f.time / 0.43) * (this.reduced ? 0.25 : 1)
      f.group.scale.setScalar(f.size * (1 - (Math.max(0, f.time) / 0.43) ** 2))
      f.group.translateZ((f.travel * dt) / 0.43)
      f.ring.material.opacity = alpha * 0.84
      f.shell.material.opacity = alpha * 0.09
      f.points.material.opacity = alpha
    }
  }
}
