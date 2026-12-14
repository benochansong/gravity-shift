import { Vector3 as V } from 'three'
import type { EnemyManager } from './EnemyManager'
import type { EnemyBase } from './EnemyBase'
export class EnemyPerception {
  constructor(private m: EnemyManager) {}
  clear(from: V, to: V) {
    const d = to.clone().sub(from),
      length = d.length()
    return this.m.g.physics.collisions.cameraLimit(from, d.normalize(), length) >= length - 0.001
  }
  hear(point: V, range: number, source?: EnemyBase) {
    for (const e of this.m.units.values()) {
      if (e === source || e.dead || e.target || e.pos.distanceTo(point) > range) continue
      e.heardUntil = this.m.time + 3
      e.last.copy(point)
    }
  }
  observe(e: EnemyBase) {
    const { time, player, g, level } = this.m
    const delta = player.clone().sub(e.pos),
      dist = delta.length()
    const sees =
      dist <= e.spec.sight &&
      (dist < 3 || delta.normalize().dot(e.forward) >= Math.cos((e.spec.fov * Math.PI) / 360)) &&
      this.clear(e.pos, player)
    if (sees) {
      if (!e.target) {
        e.alertAt = time + 0.36 * level.delay
        this.hear(player, 18, e)
      }
      e.seenUntil = time + 3.6
      e.last.copy(player)
      e.target = g.player.body
    } else e.target = undefined
    return sees
  }
}
