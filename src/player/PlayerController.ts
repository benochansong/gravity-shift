import * as T from 'three'
import type { Player } from './Player'
import { config } from '../config/GameConfig'

export class PlayerController {
  private v = new T.Vector3()
  private wish = new T.Vector3()
  private planar = new T.Vector3()

  move(p:Player, up:T.Vector3, heading:T.Quaternion, keys:Set<string>, jump:boolean) {
    const axis = (a:string,b:string)=> Number(keys.has(a))-Number(keys.has(b))
    // The camera heading excludes pitch so even a straight-down view has a stable tangent.
    this.wish.set(axis('KeyD','KeyA'),0,axis('KeyS','KeyW')).applyQuaternion(heading)
      .projectOnPlane(up).normalize().multiplyScalar(config.walk)
    const v = this.v.copy(p.body.velocity)
    this.planar.copy(v).projectOnPlane(up)
    p.speed = this.planar.length()
    if (p.grounded || this.wish.lengthSq()>0) {
      const maxDelta = (p.grounded ? 48 : 10)*config.step
      v.add(this.wish.sub(this.planar).clampLength(0,maxDelta))
    }
    if (p.grounded && jump) {
      v.addScaledVector(up,config.jump - v.dot(up))
      p.grounded = false
    }
    p.body.velocity.set(v.x,v.y,v.z)
  }
}
