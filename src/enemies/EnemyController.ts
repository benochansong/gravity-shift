import { Vector3 as V, Quaternion, Matrix4 } from 'three'
import { Quaternion as CannonQuaternion } from 'cannon-es'
import type { EnemyManager } from './EnemyManager'
import type { EnemyBase } from './EnemyBase'
import { dt, skills } from './EnemyConfig'
const rotation = new CannonQuaternion()
const q = new Quaternion(),
  mat = new Matrix4(),
  origin = new V(),
  v = new V(),
  u = new V(),
  delta = new V()
export class EnemyController {
  constructor(private m: EnemyManager) {}
  think(e: EnemyBase) {
    const m = this.m,
      { time, level, g } = m
    const sees = m.perception.observe(e)
    const dist = e.last.distanceTo(e.pos)
    if (sees && time < e.alertAt) {
      e.plan = 'ALERT'
      e.goal.copy(e.pos)
    } else if (sees) {
      m.group.formation(e, dist)
      m.combat.plan(e, dist)
    } else if (time < Math.max(e.heardUntil, e.seenUntil)) {
      e.goal.copy(e.last)
      e.plan = 'INVESTIGATE'
    } else {
      e.plan = e.spec.speed ? 'PATROL' : 'IDLE'
      e.goal.copy(e.home).addScaledVector(new V().crossVectors(e.forward, e.up), Math.sin(time * 0.65) * 5)
    }
    if (
      e.kind === 'Assassin' &&
      time >= e.turnAt &&
      !e.attack &&
      e.rush <= time &&
      (!sees || dist > e.spec.range || e.shots > 0)
    ) {
      e.turnAt = time + 3.2 * level.delay
      const target = e.last.clone().sub(e.pos)
      if (e.plan === 'INVESTIGATE' || sees) {
        // Prefer an adjacent wall for the approach, then ceiling and a dive toward the last sighting.
        const axis = Math.abs(target.y) > 9 || Math.abs(e.up.x) > 0.9 ? 1 : 0
        const sign =
          axis === 1
            ? Math.abs(e.up.x) > 0.9 && e.pos.y < 12
              ? 1
              : Math.sign(target.y) || 1
            : Math.sign(target.x) || 1
        e.personal.setScalar(0).setComponent(axis, sign)
      } else e.personal.setScalar(0)
    }
    const hole = g.advanced!.hole
    const threat = m.risks.find((p) => p.distanceToSquared(e.pos) < 12)
    if (
      !e.anchored &&
      Math.random() < 0.68 / level.delay &&
      (threat || (hole.running && e.pos.distanceTo(hole.center) < hole.radius + 5))
    ) {
      e.plan = 'DODGE'
      e.goal
        .copy(e.pos)
        .sub(threat ?? hole.center)
        .projectOnPlane(e.up)
        .normalize()
        .multiplyScalar(6)
        .add(e.pos)
    }
    if (e.enhanced && e.kind === 'Drone') {
      const danger = g.fields!.fields.find((f) => !f.hostile && f.center.distanceTo(e.pos) < f.radius + 4)
      if (danger) {
        e.plan = 'DODGE'
        e.goal.copy(e.pos).sub(danger.center).normalize().multiplyScalar(7).add(e.pos)
      } else if (e.shots && time < e.recovery + 0.5) {
        e.plan = 'REPOSITION'
        e.goal.copy(e.pos).addScaledVector(new V().crossVectors(e.forward, e.up), e.shots % 2 ? 6 : -6)
      }
    }
    if (e.enhanced && e.kind === 'Reflector' && e.specialEnd > time)
      e.shield.lerp(e.forward, 0.17).normalize()
    const air = e.kind === 'Drone' || e.state === 'ZERO_GRAVITY'
    if (m.mode === 2 || e.anchored || (e.attack && e.attack !== 'charge')) {
      e.steer.setScalar(0)
      return
    }
    if (
      time >= e.pathAt &&
      (e.revision !== m.graph.revision || e.pathGoal.distanceTo(e.goal) > 3 || !e.path.length)
    ) {
      if (!air && m.searches >= 1) {
        e.nextThink = time + 0.025
        return
      }
      e.revision = m.graph.revision
      e.pathGoal.copy(e.goal)
      e.pathAt = time + 0.58
      if (air) e.path = m.graph.air(e, 'air')
      else if (e.kind === 'Assassin' && !e.grounded) e.path = m.graph.air(e, 'switch')
      else if (e.grounded) {
        e.path = m.graph.route(e, m.risks)
        m.searches++
      }
    }
    while (e.path.length && e.path[0].point.distanceTo(e.pos) < 1.52) e.path.shift()
    const node = e.path[0]
    const direction = e.steer.copy(node?.point ?? e.goal).sub(e.pos)
    if (!air) direction.projectOnPlane(e.up)
    if (direction.length() < 0.72) direction.setScalar(0)
    direction.normalize()
    if (node?.kind === 'jump' && e.grounded && time > e.jump) {
      e.jump = time + 0.8
      const b = e.body.velocity
      b.x += 7 * e.up.x
      b.y += 7 * e.up.y
      b.z += 7 * e.up.z
    }
    if (air && g.physics.collisions.cameraLimit(e.pos, direction, 4) < 3) {
      direction
        .cross(e.up)
        .normalize()
        .addScaledVector(e.up, e.pos.y > 20 ? -0.7 : 0.7)
    }
    for (const other of m.units.values()) {
      if (other === e) continue
      const d = delta.copy(e.pos).sub(other.pos)
      if (d.lengthSq() < (e.radius + other.radius + 0.6) ** 2) direction.addScaledVector(d.normalize(), 0.9)
    }
    if (!air) direction.projectOnPlane(e.up)
    direction.clampLength(0, 1)
  }
  step(e: EnemyBase) {
    const m = this.m,
      { g, time } = m,
      b = e.body
    e.pos.copy(b.position)
    const resolver = g.physics.gravity.resolver,
      field = resolver.field(b),
      kind = field?.kind
    const zero = kind === 'zero',
      flight = e.kind === 'Drone'
    const captured =
      g.combat!.abilities.held === e.object || kind === 'hole' || kind === 'collapse' || kind === 'crush'
    e.gravity.copy(resolver.effective(b, g.physics.world.gravity))
    g.battle!.field(e)
    if (e.dead) return
    if (captured || e.disable > time || e.stagger > time || m.mode === 1) {
      e.interrupt()
      e.enter(
        captured ? 'CAPTURED' : e.disable > time ? 'DISABLED' : e.stagger > time ? 'STAGGER' : 'IDLE',
        time,
      )
      return
    }
    if (!e.anchored) {
      if (!field && e.personal.lengthSq()) {
        v.copy(e.personal).multiplyScalar(15).sub(e.gravity).multiplyScalar(b.mass)
        b.force.x += v.x
        b.force.y += v.y
        b.force.z += v.z
        e.gravity.copy(e.personal).multiplyScalar(15)
      }
      if (!zero && e.gravity.lengthSq()) {
        u.copy(e.gravity).normalize().negate()
        if (e.up.dot(u) < 0.998) {
          e.up.copy(u)
          e.adapt = time + (e.enhanced && e.kind === 'Soldier' ? 0.08 : 0.28)
          e.grounded = false
          e.path = []
          e.revision = -1
          e.pathAt = 0
          e.interrupt()
        }
      }
    }
    if (time >= e.nextThink) {
      e.nextThink =
        time +
        (e.body.id % 5) * 0.003 +
        Math.min(
          0.28,
          Math.max(0.1, (e.pos.distanceToSquared(m.player) > 625 ? 0.24 : 0.134) * m.level.delay),
        )
      this.think(e)
    }
    if (e.anchored || flight || e.grounded || zero || e.kind === 'Assassin') m.combat.tick(e)
    else if (e.rush <= time) e.attack = undefined
    const facing = delta.copy(e.attack || e.rush > time ? e.aim : e.target ? e.last : e.goal).sub(e.pos)
    if (!e.anchored) facing.projectOnPlane(e.up)
    if (facing.lengthSq() > 0.001) e.forward.lerp(facing.normalize(), 0.095).normalize()
    else if (e.anchored && !e.target) e.forward.applyAxisAngle(e.up, dt * 0.75)
    if (!e.forward.lengthSq() || Math.abs(e.forward.dot(e.up)) > 0.999)
      e.forward.set(e.up.x ? 0 : 1, 0, e.up.x ? 1 : 0)
    const heading = delta.copy(e.forward).projectOnPlane(e.up).normalize()
    q.setFromRotationMatrix(mat.lookAt(heading, origin, e.up))
    rotation.set(q.x, q.y, q.z, q.w)
    b.quaternion.slerp(rotation, 0.105, b.quaternion)
    b.aabbNeedsUpdate = true
    const rushing = e.rush > time
    e.enter(
      e.attack
        ? 'ATTACK_WINDUP'
        : rushing || e.recovery > time + 0.37
          ? 'ATTACK'
          : e.recovery > time
            ? 'ATTACK_RECOVERY'
            : zero
              ? 'ZERO_GRAVITY'
              : time < e.adapt
                ? 'GRAVITY_SHIFT'
                : !flight && !e.grounded && !e.anchored
                  ? 'AIRBORNE'
                  : e.kind === 'Reflector' && e.specialEnd > time
                    ? 'DEFEND'
                    : e.plan,
      time,
    )
    if (e.anchored || m.mode === 2 || e.effects.lock > time) return
    if (rushing) {
      const speed = e.kind === 'Assassin' ? skills.dash * (e.enhanced ? 1.16 : 1) : 11
      v.copy(e.aim).sub(e.pos).normalize().multiplyScalar(speed)
      if (e.pos.distanceTo(e.aim) < 1) e.rush = 0
      b.velocity.set(v.x, v.y, v.z)
      return
    }
    if (!flight && !zero && !e.grounded) return
    v.copy(e.steer)
      .multiplyScalar(e.attack ? 0 : e.spec.speed)
      .sub(b.velocity)
    if (!flight && !zero) v.projectOnPlane(e.up)
    v.multiplyScalar(10).clampLength(0, flight ? 24 : 30)
    if (flight || zero) v.sub(e.gravity).clampLength(0, flight ? skills.flight : 14)
    b.force.x += v.x * b.mass
    b.force.y += v.y * b.mass
    b.force.z += v.z * b.mass
    if (e.kind === 'Guardian' && e.steer.lengthSq() && time > e.stepAt) {
      m.fx.sound(e, 'step')
      e.stepAt = time + 0.62
    }
  }
}
