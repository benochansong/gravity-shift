import type { Body } from 'cannon-es'
import type { Vector3 } from 'three'

export type PlayerState =
  | 'IDLE'
  | 'WALK'
  | 'RUN'
  | 'SPRINT'
  | 'JUMP'
  | 'FALL'
  | 'LAND'
  | 'GRAVITY_SHIFT'
  | 'GRAVITY_DASH'
  | 'WALL_MOVE'
  | 'CEILING_MOVE'
  | 'ZERO_GRAVITY'
  | 'STUN'
  | 'RESPAWN'
export interface ImpactEvent {
  point: Vector3
  normal: Vector3
  speed: number
  body: Body
  dash: boolean
}

export class PlayerStateMachine {
  state: PlayerState = 'IDLE'
  time = 0
  get locked() {
    return this.time > 0 && (this.state === 'STUN' || this.state === 'RESPAWN')
  }
  set(state: PlayerState, time = 0) {
    this.state = state
    this.time = time
  }
  update(grounded: boolean, vertical: number, speed: number, axis: number, dt: number) {
    this.time = Math.max(0, this.time - dt)
    if (this.time > 0 || this.state === 'ZERO_GRAVITY') return
    if (!grounded) this.set(vertical > 0 ? 'JUMP' : 'FALL')
    else if (speed < 0.15) this.set('IDLE')
    else if (speed > 7) this.set('SPRINT')
    else if (axis === 1) this.set('CEILING_MOVE')
    else if (axis >= 2) this.set('WALL_MOVE')
    else this.set(speed < 3.5 ? 'WALK' : 'RUN')
  }
}
