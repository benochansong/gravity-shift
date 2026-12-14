import { Vector3 as V, Mesh, SphereGeometry, MeshBasicMaterial } from 'three'
import { Vec3, Body } from 'cannon-es'
import type { EnemyManager } from './EnemyManager'
import type { EnemyBase, Attack } from './EnemyBase'
import { dt, projectiles, skills } from './EnemyConfig'

const geo = new SphereGeometry(0.17, 8, 6),
  bolt = new MeshBasicMaterial({ color: 0xff6634 }),
  orb = new MeshBasicMaterial({ color: 0xe25aff })
class Shot {
  model = new Mesh(geo, bolt)
  owner?: EnemyBase
  velocity = new V()
  range = 0
  end = 0
  gravity = false
}
const start = new Vec3(),
  end = new Vec3()
export class EnemyCombatSystem {
  pool: Shot[] = []
  thrown = new Map<Body, number>()
  constructor(private m: EnemyManager) {}
  get count() {
    return this.pool.filter((s) => s.owner).length
  }
  release(e?: EnemyBase) {
    for (const s of this.pool)
      if (!e || s.owner === e) {
        s.owner = undefined
        s.model.visible = false
      }
    if (!e) this.thrown.clear()
  }
  free(b: Body) {
    const { g, units } = this.m
    return (
      b.world &&
      b.mass &&
      b.mass < 125 &&
      !units.has(b) &&
      !g.advanced!.owns(b) &&
      g.combat!.abilities.held?.body !== b &&
      ![...units.values()].some((e) => e.cargo === b)
    )
  }
  plan(e: EnemyBase, d: number) {
    const m = this.m,
      { time, level, g, group } = m
    if (
      e.attack ||
      e.rush > time ||
      e.recovery > time ||
      (!e.grounded && !e.anchored && !['Drone', 'Assassin'].includes(e.kind) && e.state !== 'ZERO_GRAVITY')
    )
      return
    if (time >= e.special) {
      if (e.kind === 'Reflector' && (d < 13 || group.pushed > 1) && group.reserve('pulse')) {
        e.shield.copy(e.forward)
        e.specialEnd = time + skills.reflect.duration
        e.special = time + skills.reflect.cd * level.delay
        m.fx.sound(e, 'special')
        return
      }
      if (e.kind === 'Nullifier' && d < 10 && group.reserve('pulse')) {
        e.specialEnd = time + skills.jam.duration
        e.special = time + skills.jam.cd * level.delay
        m.fx.sound(e, 'special')
        return
      }
    }
    if (e.ready > time || (e.kind === 'Reflector' && e.specialEnd > time)) return
    let attack: Attack = d < 2.9 ? 'strike' : 'bolt'
    if (e.kind === 'Guardian') attack = d < 5 ? 'slam' : 'charge'
    if (e.kind === 'Assassin') attack = 'dash'
    if (d > (attack === 'charge' ? 13 : e.spec.range)) return
    if (e.kind === 'Anchor' && e.shots % 2 === 1) attack = 'orb'
    if (e.kind === 'Controller') {
      attack = d < 5 ? 'pulse' : 'orb'
      if (time >= e.special) attack = 'field'
      else if (
        e.shots % 2 === 1 &&
        g.physics.objects.some((o) => this.free(o.body) && e.pos.distanceTo(o.body.position) < 14)
      )
        attack = 'throw'
    }
    if (!group.reserve(attack)) return
    if (attack === 'throw')
      e.cargo = g.physics.objects.find(
        (o) => this.free(o.body) && e.pos.distanceTo(o.body.position) < 14,
      )?.body
    e.attack = attack
    e.aim.copy(e.last)
    e.struck = false
    const prepare =
      attack === 'field' || attack === 'slam' || attack === 'throw' ? 1.15 : attack === 'dash' ? 0.72 : 0.52
    e.fireAt = time + Math.max(0.38, prepare * level.delay)
    m.fx.sound(e, 'warn')
  }
  tick(e: EnemyBase) {
    const m = this.m,
      { g, time, level } = m,
      attack = e.attack
    if (e.rush > time && !e.struck && e.pos.distanceTo(m.player) < 2.7) {
      if (m.perception.clear(e.pos, m.player)) g.battle!.receive(e.spec.damage, 'impact', e)
      e.struck = true
      e.rush = 0
    }
    if (e.rush > time && !e.struck)
      m.g.battle!.dodge((p) => p.distanceTo(e.pos) < 2.7 && m.perception.clear(e.pos, p))
    if (!attack) return
    const cargo = e.cargo
    if (cargo) {
      if (!cargo.world || g.advanced!.owns(cargo) || g.combat!.abilities.held?.body === cargo) {
        e.interrupt()
        return
      }
      const v = e.pos
        .clone()
        .addScaledVector(e.up, 2.5)
        .sub(cargo.position)
        .multiplyScalar(5)
        .clampLength(0, 16)
      cargo.wakeUp()
      cargo.velocity.set(v.x, v.y, v.z)
    }
    if (time < e.fireAt) return
    e.shots++
    e.ready = time + e.spec.cooldown * level.delay
    e.recovery = time + 0.51
    e.attack = undefined
    e.cargo = undefined
    const direction = e.aim.clone().sub(e.pos).normalize()
    m.perception.hear(e.pos, 14, e)
    m.fx.sound(e, 'fire')
    if (!m.perception.clear(e.pos, e.aim)) return
    switch (attack) {
      case 'field': {
        const dir = new V()
          .crossVectors(e.up, e.forward)
          .normalize()
          .multiplyScalar(e.shots % 2 ? 1 : -1)
        const i = [0, 1, 2].sort((a, b) => Math.abs(dir.getComponent(b)) - Math.abs(dir.getComponent(a)))[0]
        g.fields!.hostile(
          e.body,
          e.aim,
          new V().setComponent(i, Math.sign(dir.getComponent(i)) || 1),
          skills.field.radius,
          skills.field.duration,
        )
        if (e.enhanced) {
          const portal = g.stage?.late?.portals.gates.find((a) => a.ring.position.distanceTo(e.aim) < 12)
          const point = portal?.dest ?? e.aim.clone().addScaledVector(dir, 9)
          g.fields!.hostile(
            e.body,
            point,
            new V().setComponent(i, -Math.sign(dir.getComponent(i)) || -1),
            4,
            skills.field.duration,
          )
        }
        e.special = time + Math.max(8, skills.field.cd * level.delay)
        break
      }
      case 'throw':
        if (cargo) {
          const v = e.aim.clone().sub(cargo.position).normalize().multiplyScalar(25)
          cargo.velocity.set(v.x, v.y, v.z)
          this.thrown.set(cargo, time + 2)
        }
        break
      case 'dash':
      case 'charge':
        if (e.enhanced && attack === 'dash') {
          const spot = e.pos
            .clone()
            .addScaledVector(new V().crossVectors(e.up, direction), e.shots % 2 ? 2.8 : -2.8)
          if (
            m.perception.clear(e.pos, spot) &&
            m.perception.clear(spot, e.aim) &&
            !g.physics.collisions.solids.some((b) => b.distanceToPoint(spot) < e.radius) &&
            !g.physics.world.bodies.some(
              (b) => b.mass && b !== e.body && spot.distanceTo(b.position) < b.boundingRadius + e.radius,
            )
          ) {
            g.advanced!.effects.flash(e.pos, 0xba74ff, 1)
            e.pos.copy(spot)
            e.body.position.set(spot.x, spot.y, spot.z)
            e.body.previousPosition.copy(e.body.position)
            e.body.aabbNeedsUpdate = true
          }
        }
        e.rush = time + (attack === 'dash' ? 0.52 : 0.9)
        e.recovery = e.rush + 0.48
        break
      case 'strike':
        if (
          m.player.distanceTo(e.pos) < 3 &&
          m.player.clone().sub(e.pos).normalize().dot(direction) > 0.42 &&
          m.perception.clear(e.pos, m.player)
        )
          g.battle!.receive(e.spec.damage, 'impact', e)
        else
          g.battle!.dodge(
            (p) =>
              p.distanceTo(e.pos) < 3 &&
              p.clone().sub(e.pos).normalize().dot(direction) > 0.42 &&
              m.perception.clear(e.pos, p),
          )
        break
      case 'slam':
      case 'pulse':
        this.pulse(e, e.pos, attack === 'slam' ? (e.enhanced ? 6.5 : 5) : 6)
        break
      default:
        this.shoot(e, attack)
        if (e.enhanced && e.kind === 'Anchor') this.shoot(e, attack, e.shots % 2 ? 0.26 : -0.26)
    }
  }
  pulse(e: EnemyBase, point: V, r: number) {
    const { g, player } = this.m
    if (player.distanceTo(point) < r && this.m.perception.clear(point, player))
      g.battle!.receive(e.spec.damage, 'gravity', e, true)
    else g.battle!.dodge((p) => p.distanceTo(point) < r && this.m.perception.clear(point, p))
    for (const { body: b } of [g.player, ...g.physics.objects]) {
      if (!b.mass || b === e.body || g.advanced!.owns(b) || g.combat!.abilities.held?.body === b) continue
      const d = new V().copy(b.position).sub(point)
      if (d.length() > r) continue
      d.normalize().multiplyScalar(Math.min(12, 850 / b.mass) * (1 - g.fields!.resistanceOf(b)))
      b.wakeUp()
      b.velocity.x += d.x
      b.velocity.y += d.y
      b.velocity.z += d.z
    }
    if (e.kind === 'Guardian')
      for (const n of g.city!.nodes)
        if (!n.removed && n.fixed.box.distanceToPoint(point) < r)
          g.destruction!.hit(n, {
            id: 'slam' + e.id + '-' + e.shots,
            amount: 105,
            direction: e.forward.clone(),
            point: n.center.clone(),
            depth: 0,
          })
    g.advanced!.effects.flash(point, e.spec.color, r)
  }
  shoot(e: EnemyBase, type: 'bolt' | 'orb', offset = 0) {
    if (this.count >= this.m.limit * 2) return
    let s = this.pool.find((p) => !p.owner)
    if (!s) {
      s = new Shot()
      this.pool.push(s)
      this.m.g.renderer.scene.add(s.model)
    }
    const cfg = projectiles[type]
    s.owner = e
    s.gravity = cfg.gravity
    s.range = cfg.range
    s.end = this.m.time + 3
    s.model.visible = true
    s.model.material = s.gravity ? orb : bolt
    s.model.scale.setScalar(s.gravity ? 1.6 : 1)
    s.velocity.copy(e.aim).sub(e.pos).normalize().applyAxisAngle(e.up, offset).multiplyScalar(cfg.speed)
    if (s.gravity)
      s.velocity.addScaledVector(this.m.g.physics.world.gravity, (-e.pos.distanceTo(e.aim) * 0.1) / cfg.speed)
    s.model.position.copy(e.pos)
  }
  update() {
    const { g, time } = this.m
    for (const [b, t] of this.thrown)
      if (t < time || !b.world || g.advanced!.owns(b) || g.combat!.abilities.held?.body === b)
        this.thrown.delete(b)
    for (const s of this.pool) {
      const e = s.owner
      if (!e) continue
      const p = s.model.position
      if (s.gravity) s.velocity.addScaledVector(g.physics.world.gravity, 0.2 * dt)
      start.set(p.x, p.y, p.z)
      p.addScaledVector(s.velocity, dt)
      end.set(p.x, p.y, p.z)
      s.range -= start.distanceTo(end)
      let nearest = Infinity
      const hit: { body?: Body } = {}
      g.physics.world.raycastAll(start, end, { skipBackfaces: true }, (r) => {
        if (r.body && r.body.collisionFilterGroup !== 2 && r.body !== e.body && r.distance < nearest) {
          hit.body = r.body
          nearest = r.distance
        }
      })
      const b = hit.body
      if (b) {
        if (g.advanced!.shield.has(b)) {
          g.advanced!.shield.blocks++
          g.battle!.defense(true)
          g.advanced!.effects.flash(p, 0x44ffff, 1.6)
          g.advanced!.audio.play('block')
        } else if (s.gravity) {
          this.pulse(e, p, 2.6)
          g.fields!.hostile(e.body, p, e.up.clone(), 2.6, 0.45)
        } else if (b === g.player.body) g.battle!.receive(e.spec.damage, 'energy', e)
        g.combat!.fx.hit(p.clone(), 1, 1)
      }
      if (!b && !s.gravity) g.battle!.dodge((pos) => pos.distanceTo(p) < 0.49)
      if (b || s.range <= 0 || s.end <= time) {
        s.owner = undefined
        s.model.visible = false
      }
    }
  }
}
