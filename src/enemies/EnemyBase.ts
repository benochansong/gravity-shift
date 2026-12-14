import { StatusEffects } from '../mastery/StatusEffects'
import { Vector3 as V } from 'three'
import type { Body } from 'cannon-es'
import type { PhysicsObject } from '../objects/PhysicsObject'
import { types, skills, type Kind } from './EnemyConfig'
import type { Waypoint } from './GravityNavigationGraph'
export type State =
  | 'IDLE'
  | 'PATROL'
  | 'ALERT'
  | 'INVESTIGATE'
  | 'CHASE'
  | 'REPOSITION'
  | 'ATTACK_WINDUP'
  | 'ATTACK'
  | 'ATTACK_RECOVERY'
  | 'DEFEND'
  | 'DODGE'
  | 'RETREAT'
  | 'SUPPORT'
  | 'GRAVITY_SHIFT'
  | 'AIRBORNE'
  | 'ZERO_GRAVITY'
  | 'STAGGER'
  | 'CAPTURED'
  | 'DISABLED'
  | 'DEAD'
  | 'DESPAWN'
export type Attack = 'bolt' | 'strike' | 'slam' | 'dash' | 'orb' | 'field' | 'throw' | 'pulse' | 'charge'
export class EnemyStateMachine {
  state: State = 'IDLE'
  since = 0
  enter(state: State, now: number) {
    if (this.state === 'DESPAWN' || (this.state === 'DEAD' && state !== 'DESPAWN') || state === this.state)
      return
    this.state = state
    this.since = now
  }
}
const variants: Record<Kind, [string, number, number]> = {
  Soldier: ['OVERLOAD SOLDIER', 1.08, 0.78],
  Drone: ['PHANTOM DRONE', 1.24, 0.93],
  Guardian: ['TITAN GUARDIAN', 1.05, 1],
  Anchor: ['OMEGA ANCHOR', 1, 1],
  Assassin: ['VOID ASSASSIN', 1.18, 0.95],
  Reflector: ['PRISM REFLECTOR', 1.1, 1],
  Nullifier: ['CORE NULLIFIER', 1.1, 0.96],
  Controller: ['DIMENSION CONTROLLER', 1.06, 1],
}
export class EnemyBase extends EnemyStateMachine {
  readonly effects = new StatusEffects()
  readonly spec
  readonly body
  readonly max
  hp: number
  resist: number
  readonly pos = new V()
  readonly home = new V()
  readonly up = new V(0, 1, 0)
  readonly forward = new V(0, 0, 1)
  readonly gravity = new V()
  readonly last = new V()
  readonly goal = new V()
  readonly steer = new V()
  readonly aim = new V()
  readonly personal = new V()
  path: Waypoint[] = []
  pathGoal = new V(Infinity, 0, 0)
  pathAt = 0
  revision = -1
  target?: Body
  cargo?: Body
  seenUntil = 0
  heardUntil = 0
  alertAt = 0
  nextThink = 0
  ready = 0
  special = 0
  specialEnd = 0
  shield = new V()
  plan: State = 'IDLE'
  attack?: Attack
  fireAt = 0
  recovery = 0
  rush = 0
  struck = false
  stagger = 0
  disable = 0
  jump = 0
  adapt = 0
  turnAt = 0
  stepAt = 0
  blink = 0
  grounded = false
  anchored: boolean
  support?: number
  mount = skills.mount
  plates = [skills.plate, skills.plate, skills.plate, skills.plate]
  hits = new Map<string, number>()
  shots = 0
  role = ''
  lastHit = ''
  constructor(
    readonly kind: Kind,
    readonly object: PhysicsObject,
    readonly id: number,
    hpFactor: number,
    readonly enhanced = false,
  ) {
    super()
    const base = types[kind],
      [name, motion, delay] = variants[kind]
    this.spec = enhanced
      ? {
          ...base,
          name,
          speed: base.speed * motion,
          cooldown: base.cooldown * delay,
          damage: base.damage + (kind === 'Soldier' ? 2 : 0),
        }
      : base
    if (enhanced && kind === 'Anchor') this.mount *= 1.4
    if (enhanced && kind === 'Guardian') this.plates = this.plates.map((n, i) => n * (i === 0 ? 1.6 : 1.25))
    this.hp = this.max = Math.round(this.spec.hp * hpFactor)
    this.body = object.body
    this.resist = this.spec.resist
    this.home.copy(this.pos.copy(this.body.position))
    this.goal.copy(this.pos)
    this.anchored = kind === 'Anchor'
  }
  get dead() {
    return this.hp <= 0 || this.state === 'DESPAWN'
  }
  get radius() {
    return this.spec.radius
  }
  interrupt() {
    this.attack = undefined
    this.cargo = undefined
    this.rush = 0
    this.steer.setScalar(0)
  }
}
