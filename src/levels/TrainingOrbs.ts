import * as T from 'three'
import * as C from 'cannon-es'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { Game } from '../core/Game'
import { config } from '../config/GameConfig'
import { glow, light, mesh } from '../utils/mesh'
export class TrainingOrbs {
  readonly orbs: PhysicsObject[] = []
  readonly incoming = new Set<C.Body>()
  private timeout = 1
  private flight = new Map<C.Body, number>()
  forget(b: C.Body) {
    this.incoming.delete(b)
    this.flight.delete(b)
  }
  shots = 0
  protected stations(scene: T.Scene, physics: PhysicsWorld) {
    const mat = light(0xff7447)
    for (const [x, z] of [
      [-14, 12],
      [14, 12],
      [0, 26],
      [-10, 22],
      [10, 22],
    ]) {
      const model = new T.Group()
      model.position.set(x, 1.24, z)
      mesh(model, new T.SphereGeometry(0.46, 16, 12), mat)
      glow(model, 0xff7420, 0, 0, 0, 2, 0.68)
      scene.add(model)
      this.orbs.push(physics.dynamic(model, new C.Sphere(0.46), 14))
      mesh(scene, new T.TorusGeometry(0.83, 0.055, 6, 32), mat, x, 1.24, z).lookAt(0, 1.24, 12)
    }
  }
  reset() {
    this.timeout = 1
    this.shots = 0
    this.incoming.clear()
    this.flight.clear()
  }
  tick(g: Game) {
    if (!this.orbs.length || (g.combat!.challenge && !g.combat!.active)) return
    for (const [b, life] of this.flight) {
      if (life <= 0) {
        this.flight.delete(b)
        this.incoming.delete(b)
      } else this.flight.set(b, life - config.step)
    }
    this.timeout -= config.step
    if (this.timeout > 0) return
    this.timeout = 1.15
    const o = this.orbs[this.shots++ % this.orbs.length],
      b = o.body
    if (
      !b.world ||
      g.advanced!.owns(b) ||
      g.combat!.abilities.held === o ||
      o.spawn.distanceTo(g.player.body.position) < 2
    )
      return
    g.advanced!.forget(b)
    g.physics.gravity.resolver.unregister(b)
    o.reset()
    const time = Math.max(0.4, b.position.distanceTo(g.player.body.position) / 19)
    g.player.body.position.vsub(b.position, b.velocity)
    b.velocity.scale(1 / time, b.velocity)
    b.velocity.addScaledVector(-0.5 * time, g.physics.world.gravity, b.velocity)
    this.incoming.add(b)
    this.flight.set(b, time + 0.12)
  }
}
