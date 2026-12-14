import { derive } from '../progression/Profile'
import * as T from 'three'
import type { Player } from './Player'
import { config as c } from '../config/GameConfig'
import { fieldConfig } from '../fields/GravityFieldConfig'
import { PlayerStateMachine, type ImpactEvent } from './PlayerStateMachine'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { PlayerCamera } from './PlayerCamera'

const dt = c.step
const tick = (t: number) => Math.max(0, t - dt - 1e-12)
export class PlayerController {
  airJumps = 0
  constructor(public mods = derive()) {
    this.reset()
  }
  specialKeys = false
  state = new PlayerStateMachine()
  charges = c.dash.charges
  recharge = 0
  remaining = 0
  shiftDelay = 0
  extra = c.extraJumps
  jumpBuffer = 0
  grace = 0
  surf = false
  zero = false
  speed = 0
  private v = new T.Vector3()
  private wish = new T.Vector3()
  private tangent = new T.Vector3()
  private support = new T.Vector3()
  private normal = new T.Vector3()
  private dashDir = new T.Vector3()
  onImpact?: (event: ImpactEvent) => void
  onDashEnd?: () => void

  reset() {
    this.charges = this.mods.charges
    this.extra = c.extraJumps + Number(this.mods.surf === 3)
    this.remaining = this.recharge = this.shiftDelay = this.jumpBuffer = this.grace = this.speed = 0
    this.support.setScalar(0)
    this.zero = this.surf = false
    this.state.set('IDLE')
  }
  shifted() {
    this.shiftDelay = c.shiftCooldown
    this.grace = 0
    this.support.setScalar(0)
    if (!this.remaining) this.state.set('GRAVITY_SHIFT', 0.16)
  }
  private input(keys: Set<string>, heading: T.Quaternion, up: T.Vector3) {
    const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
    return this.wish
      .set(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW'))
      .applyQuaternion(heading)
      .projectOnPlane(up)
      .normalize()
  }
  dash(view: PlayerCamera, keys: Set<string>, up: T.Vector3) {
    if (this.state.locked || this.remaining || !this.charges) return false
    this.dashDir.copy(
      this.zero ? this.flight(keys, view.camera.quaternion) : this.input(keys, view.heading, up),
    )
    if (!this.dashDir.lengthSq()) view.camera.getWorldDirection(this.dashDir)
    this.remaining = c.dash.duration
    this.charges--
    if (!this.recharge) this.recharge = c.dash.cooldown * this.mods.dash
    this.state.set('GRAVITY_DASH', this.remaining)
    return true
  }
  private flight(keys: Set<string>, frame: T.Quaternion) {
    const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
    return this.wish
      .set(axis('KeyD', 'KeyA'), axis('Space', 'ControlLeft'), axis('KeyS', 'KeyW'))
      .normalize()
      .applyQuaternion(frame)
  }
  move(
    p: Player,
    up: T.Vector3,
    heading: T.Quaternion,
    keys: Set<string>,
    jump: boolean,
    camera: T.Quaternion,
  ) {
    this.shiftDelay = tick(this.shiftDelay)
    if (this.recharge && !(this.recharge = tick(this.recharge))) {
      if (++this.charges < this.mods.charges) this.recharge = c.dash.cooldown * this.mods.dash
    }
    this.jumpBuffer = jump ? c.jumpBuffer : tick(this.jumpBuffer)
    this.grace = p.grounded ? c.coyote : tick(this.grace)
    const v = this.v.copy(p.body.velocity)
    const ground = p.grounded ? this.support : up
    const input = this.input(keys, heading, up)
    if (this.state.locked) input.setScalar(0)
    const max =
      keys.has('ControlLeft') || (!this.specialKeys && keys.has('KeyC'))
        ? c.sprint
        : keys.has(this.specialKeys ? 'KeyK' : 'KeyX')
          ? c.walk
          : c.run
    this.tangent.copy(v).projectOnPlane(ground)
    if (this.remaining) v.copy(this.dashDir).multiplyScalar(c.dash.speed)
    else if (this.zero) {
      this.jumpBuffer = this.grace = 0
      const cap = Math.max(fieldConfig.zeroSpeed, v.length())
      v.addScaledVector(this.flight(keys, camera), fieldConfig.zeroThrust * dt).clampLength(0, cap)
    } else {
      if (p.grounded) {
        input
          .projectOnPlane(ground)
          .normalize()
          .multiplyScalar(max * this.mods.speed * (this.mods.phantom > 0 ? 1.2 : 1))
        const acc = input.lengthSq() ? c.acceleration : c.brake
        v.add(
          input.sub(this.tangent).clampLength(0, acc * dt * (this.shiftDelay && this.mods.surf ? 0.6 : 1)),
        )
        if (ground.dot(up) < 0.999)
          v.addScaledVector(up, c.gravity * dt).addScaledVector(ground, -c.gravity * dt)
      } else if (input.lengthSq()) {
        // Preserve inherited surf momentum while limiting player-supplied acceleration.
        const cap = Math.max(c.airSpeed, this.tangent.length())
        this.tangent
          .addScaledVector(
            input,
            c.airAcceleration * dt * this.mods.air * (this.surf && this.mods.surf >= 2 ? 1.25 : 1),
          )
          .clampLength(0, cap)
        v.copy(this.tangent.addScaledVector(up, v.dot(up)))
      }
      if (!this.state.locked && this.jumpBuffer && (this.grace || this.extra)) {
        if (!this.grace) {
          this.extra--
          this.airJumps++
        }
        this.jumpBuffer = this.grace = 0
        v.addScaledVector(up, c.jump - v.dot(up))
        p.grounded = false
        this.state.set('JUMP', 0.15)
      }
    }
    v.clampLength(0, c.maxSpeed)
    p.body.velocity.set(v.x, v.y, v.z)
  }

  after(p: Player, physics: PhysicsWorld) {
    const up = p.up,
      b = p.body
    let ground = false,
      block = false,
      best = 0
    let event: ImpactEvent | undefined
    for (const contact of physics.world.contacts) {
      const { bi, bj, ni } = contact
      if (!contact.enabled || (bi !== b && bj !== b)) continue
      const n = this.normal.copy(ni).multiplyScalar(bi === b ? -1 : 1)
      const support = n.dot(up)
      const other = bi === b ? bj : bi
      const floor =
        !this.zero && support > 0.62 && this.v.dot(n) - (other.type === 4 ? n.dot(other.velocity) : 0) < 1
      if (floor && support > best) {
        ground = true
        best = support
        this.support.copy(n)
      }
      const blocked = this.remaining > 0 && this.dashDir.dot(n) < -0.35
      if (blocked) block = true
      const speed = -this.v.dot(n)
      if (((floor && !p.grounded && speed > 1.2) || blocked) && speed > (event?.speed ?? 0)) {
        event = {
          normal: n.clone(),
          body: bi === b ? bj : bi,
          speed,
          dash: blocked,
          point: new T.Vector3().copy(b.position).add(bi === b ? contact.ri : contact.rj),
        }
      }
    }
    if (this.remaining && (block || !(this.remaining = tick(this.remaining)))) {
      this.remaining = 0
      b.velocity.scale(block ? 0.18 : 0.58, b.velocity)
      this.onDashEnd?.()
      this.state.set('FALL')
    }
    if (this.zero) {
      this.state.set('ZERO_GRAVITY')
      this.surf = false
      this.speed = b.velocity.length()
      p.speed = 0
      p.grounded = false
      p.suit.action = this.state.state
      return
    }
    if (event) {
      const s = event.speed
      if (s >= c.stunImpact) this.state.set('STUN', 0.19)
      else if (!this.remaining) this.state.set('LAND', s >= c.recoverImpact ? 0.14 : 0.065)
      p.suit.crouch = s >= c.stunImpact ? 0.36 : s >= c.recoverImpact ? 0.26 : s > 7 ? 0.18 : 0.07
      this.onImpact?.(event)
    }
    p.grounded = ground
    if (ground) this.extra = c.extraJumps + Number(this.mods.surf === 3)
    this.speed = b.velocity.length()
    this.surf = !ground && this.speed >= c.surf && !this.remaining
    const v = this.v.copy(b.velocity)
    p.speed = this.tangent.copy(v).projectOnPlane(up).length()
    this.state.update(ground, v.dot(up), p.speed, physics.gravity.index, dt)
    p.suit.action = this.state.state
  }
}
