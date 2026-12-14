import * as T from 'three'
import { fieldConfig as cfg, type FieldKind } from './GravityFieldConfig'
import type { Game } from '../core/Game'

export class GravityFieldTargeting {
  private ray = new T.Ray()
  private hit = new T.Vector3()
  private player = new T.Vector3()
  readonly point = new T.Vector3()
  readonly normal = new T.Vector3()
  depth = 0
  valid = false
  surface = false
  constructor(private game: Game) {}
  aim(kind: FieldKind, range = cfg[kind].range, defaultDepth = 0) {
    const depth = this.depth || defaultDepth
    const { view, physics, player } = this.game
    const camera = view.camera

    this.player.copy(player.body.position)
    camera.getWorldDirection(this.ray.direction)
    this.ray.origin.copy(camera.position)
    const shoulder = this.hit.copy(this.player).sub(camera.position).dot(this.ray.direction)
    let nearest = Infinity
    this.surface = false
    this.normal.setScalar(0)
    for (const b of physics.collisions.solids) {
      const p = this.ray.intersectBox(b, this.hit)
      if (!p) continue
      const d = camera.position.distanceTo(p)
      if (d >= nearest) continue
      nearest = d
      this.point.copy(p)
      this.normal.setScalar(0)
      for (let i = 0; i < 3; i++) {
        if (Math.abs(p.getComponent(i) - b.min.getComponent(i)) < 0.0001) this.normal.setComponent(i, -1)
        else if (Math.abs(p.getComponent(i) - b.max.getComponent(i)) < 0.0001) this.normal.setComponent(i, 1)
      }
    }
    this.surface =
      nearest < Infinity &&
      this.point.distanceTo(this.player) <= range &&
      (!depth || nearest <= depth + shoulder)
    if (!this.surface) {
      this.normal.setScalar(0)
      this.ray.at(shoulder + Math.min(range - 0.1, depth || cfg.airDistance), this.point)
    }
    const d = this.hit.copy(this.point).sub(this.player).length()
    this.valid = d <= range + 0.001 && d > 0.35 && nearest > shoulder - 0.4
    if (this.valid) {
      // Check the actual line of sight from the player, not just the shoulder camera.
      this.ray.set(this.player, this.hit.normalize())
      for (const b of physics.collisions.solids) {
        const hit = this.ray.intersectBox(b, this.hit)
        if (hit && this.player.distanceTo(hit) < d - 0.05) {
          this.valid = false
          break
        }
      }
    }
    return this
  }
}
