import * as T from 'three'
import type { Body } from 'cannon-es'
import { mesh, light, glow } from '../utils/mesh'
import type { Game } from '../core/Game'
import type { StageLoader } from './StageLoader'
import type { DestructionCity } from '../levels/DestructionCity'
import type { EnvironmentGravity } from './EnvironmentGravity'
import type { Point } from './StageConfig'
const V = T.Vector3
const routes: [Point, Point, number][] = [
  [[-7, 2, 4], [7, 22, -16], 1],
  [[9, 25, -8], [-9, 2, -15], 0],
  [[-23, 10, 16], [20, 7, -19], 3],
]
export class GravityPortalSystem {
  gates: { ring: T.Group; dest: T.Vector3; axis: number }[] = []
  private until = new WeakMap<Body, number>()
  private phase = 0
  progress = 0
  cargo = false
  hidden = false
  closed = false
  blocked = false
  constructor(
    private s: StageLoader,
    c: DestructionCity,
    gravity: EnvironmentGravity,
  ) {
    const z = s.zone
    if (!z.goals.includes('portal') && !z.singularity && !z.goals.includes('districts')) return
    for (const [index, [p, q, axis]] of routes.entries()) {
      if (index === 2 && s.stage.id !== 9) continue
      const ring = new T.Group(),
        color = [0xbf84ff, 0x59efff, 0xffc265][index]
      ring.position.set(...p)
      if (s.zone.elite === 'GRAVITY CORE' && index === 1) ring.position.y = 38
      c.scene.add(ring)
      for (const r of [1.9, 2.16]) {
        const hoop = mesh(ring, new T.TorusGeometry(r, 0.08, 7, 36), light(color))
        hoop.rotation.z = index
      }
      mesh(
        ring,
        new T.CircleGeometry(1.86, 32),
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.28,
          side: T.DoubleSide,
          depthWrite: false,
        }),
      )
      for (let j = 0; j <= index; j++)
        mesh(ring, new T.OctahedronGeometry(0.19), light(color), 0.6 * j - 0.3 * index, 1, 0)
      glow(ring, color, 0, 0, 0, 4, 0.28)
      const dest = new V(...q)
      if (s.zone.elite === 'GRAVITY CORE' && index === 0) dest.y = 35
      this.gates.push({ ring, dest, axis })
      gravity.add(q, axis, 1, 5, 60)
      mesh(c.scene, new T.TorusGeometry(2, 0.04, 6, 24), light(color), ...q).rotation.x = Math.PI / 2
    }
    if (z.goals.includes('cargoGate')) {
      const o = s.ball(c, [-7, 0.7, 10], 22, 0x63ffb5)
      o.body.allowSleep = false
      s.cores.set('cargoGate', o)
    }
  }
  get gate() {
    return this.gates[Math.min(this.progress, 1)]?.ring.position
  }
  travel(g: Game, b: Body, i: number, time: number) {
    const a = this.gates[i]
    if (!a || this.closed || time < (this.until.get(b) ?? 0) || a.ring.position.distanceTo(b.position) > 2.15)
      return false
    const player = b === g.player.body
    const radius = player ? 1 : b.boundingRadius
    const p = a.dest.clone()
    let free = false
    for (const [dx, dy, dz] of [
      [0, 0, 0],
      [2, 0, 0],
      [-2, 0, 0],
      [0, 0, 2],
      [0, 0, -2],
      [0, i === 0 ? -2 : 2, 0],
    ]) {
      p.copy(a.dest).add(new V(dx, dy, dz))
      if (g.physics.collisions.solids.some((x) => x.distanceToPoint(p) < radius + 0.06)) continue
      if (
        g.physics.world.bodies.some(
          (x) => x !== b && x.mass && p.distanceTo(x.position) < radius + x.boundingRadius + 0.06,
        )
      )
        continue
      free = true
      break
    }
    if (!free) {
      if (player) this.blocked = true
      return false
    }
    const q = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), i === 1 ? -Math.PI / 2 : Math.PI / 2)
    const velocity = new V().copy(b.velocity).applyQuaternion(q).clampLength(0, 32)
    b.position.set(p.x, p.y, p.z)
    b.previousPosition.copy(b.position)
    b.interpolatedPosition.copy(b.position)
    const spin = new V().copy(b.angularVelocity).applyQuaternion(q)
    b.angularVelocity.set(spin.x, spin.y, spin.z)
    if (!player) {
      const orient = new T.Quaternion().copy(b.quaternion).premultiply(q)
      b.quaternion.set(orient.x, orient.y, orient.z, orient.w)
      b.previousQuaternion.copy(b.quaternion)
    }
    b.velocity.set(velocity.x, velocity.y, velocity.z)
    b.aabbNeedsUpdate = true
    b.wakeUp()
    this.until.set(b, time + 1.1)
    if (player) {
      if (i === this.progress && i < 2) this.progress++
      if (i === 2) this.hidden = true
      // Transform the heading and its up vector together. The resolver then
      // turns from the current surface to the effective exit gravity.
      g.view.heading.premultiply(q).normalize()
      const transformedUp = g.player.up.clone().applyQuaternion(q)
      if (transformedUp.dot(g.player.up) < 0.99999) g.view.turn(transformedUp, g.player.up)
      g.controller.remaining = 0
      g.controller.jumpBuffer = 0
      g.combat!.cancel()
      g.sound.tone(120, 1380, 0.095, 0.42)
    } else if (b === this.s.cores.get('cargoGate')?.body && i === 0) this.cargo = true
    g.advanced!.effects.flash(p, 0x8e7bff, 2.7)
    return true
  }
  tick(g: Game, time: number, phase: number) {
    if (!this.gates.length) return
    this.blocked = false
    if (phase !== this.phase) {
      this.phase = phase
      this.gates[0].ring.position.x = phase % 2 ? 6 : -7
    }
    this.closed =
      (!!this.s.zone.timer && time % 13 > 10) ||
      (this.s.stage.id === 8 && !g.campaign!.objective.completed.has('switch'))
    for (const [i, a] of this.gates.entries()) {
      a.ring.rotation.z = time * (i + 1)
      a.ring.scale.setScalar(this.closed ? 0.23 : 1)
      if (!this.closed) this.travel(g, g.player.body, i, time)
    }
    if (this.closed) return
    const cargo = this.s.cores.get('cargoGate')?.body
    if (cargo && g.combat!.abilities.held?.body !== cargo && !g.advanced!.owns(cargo))
      this.travel(g, cargo, 0, time)
    let count = 0
    for (const { body: b } of g.physics.objects) {
      if (count >= 12) break
      if (
        !b.mass ||
        g.enemies!.units.has(b) ||
        b.boundingRadius > 1.6 ||
        g.advanced!.owns(b) ||
        g.combat!.abilities.held?.body === b
      )
        continue
      count++
      for (let i = 0; i < this.gates.length; i++) if (this.travel(g, b, i, time)) break
    }
  }
}
