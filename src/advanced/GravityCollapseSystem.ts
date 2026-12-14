import type { Game } from '../core/Game'
import { Vector3 } from 'three'
import { GravityVolume } from './GravityVolume'
import { advancedConfig } from './AdvancedCombatConfig'
const cfg = advancedConfig.collapse
export class GravityCollapseSystem extends GravityVolume {
  constructor(g: Game) {
    super(g, 'collapse')
  }
  cast(hole: GravityVolume) {
    this.begin()
    this.center.copy(this.g.player.body.position)
    const dir = this.g.view.camera.getWorldDirection(new Vector3()).addScaledVector(this.up, 0.42).normalize()
    const limit = this.g.physics.collisions.cameraLimit(this.center, dir, 11)
    this.focus.copy(this.center).addScaledVector(dir, Math.max(0, limit - 1))
    for (const b of hole.targets) if (this.accepts(b)) this.inherited.add(b)
    hole.stop()
  }
  advance() {
    return this.elapsed >= cfg.restore
      ? 4
      : this.elapsed >= cfg.burst
        ? 3
        : this.elapsed >= cfg.compression
          ? 2
          : this.elapsed >= cfg.lift
            ? 1
            : 0
  }
  protected release() {
    this.eject(
      [...this.targets].filter((b) => this.accepts(b)),
      1,
    )
  }
}
