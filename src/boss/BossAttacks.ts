import * as T from 'three'
import { config, directions } from '../config/GameConfig'
import type { BossManager } from './BossManager'
import { type Attack, warn } from './BossConfig'
import { mesh, light } from '../utils/mesh'
const V = T.Vector3,
  dt = config.step
const worldUp = new V(0, 1, 0)
class Marker extends T.Group {
  danger = new T.MeshBasicMaterial({
    color: 0xff5b31,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    opacity: 0.25,
  })
  sphere = mesh(this, new T.SphereGeometry(1, 12, 7), this.danger)
  ring = mesh(this, new T.TorusGeometry(1, 0.016, 5, 48), light(0xffb042))
  line = mesh(
    this,
    new T.CylinderGeometry(1, 1, 1, 12),
    new T.MeshBasicMaterial({ color: 0xff5934, transparent: true, opacity: 0.32, depthWrite: false }),
  )
  show(
    origin: T.Vector3,
    point: T.Vector3,
    up: T.Vector3,
    beam: boolean,
    r: number,
    fire: boolean,
    ground: boolean,
  ) {
    this.visible = true
    this.line.visible = beam
    this.ring.visible = !beam
    this.sphere.visible = !beam
    this.line.material.opacity = fire ? 0.83 : 0.27
    this.danger.opacity = fire ? 0.58 : 0.18
    this.ring.material.color.setHex(fire ? 0xff4163 : 0xffaf36)
    if (beam) {
      const d = point.clone().sub(origin)
      this.position.copy(origin).lerp(point, 0.5)
      this.line.scale.set(r, d.length(), r)
      this.line.quaternion.setFromUnitVectors(worldUp, d.normalize())
    } else {
      this.position.copy(point)
      this.sphere.scale.set(r, ground ? 2.6 : r, r)
      this.ring.scale.setScalar(r)
      this.ring.rotation.x = Math.PI / 2
      this.quaternion.setFromUnitVectors(worldUp, up)
    }
  }
}
export class BossAttacks {
  next = new Map<string, number>()
  recent: string[] = []
  current?: Attack
  marks = [new Marker(), new Marker(), new Marker()]
  shots: { model: T.Mesh; velocity: T.Vector3; ttl: number; damage: number; gravity: boolean }[] = []
  targets: T.Vector3[] = []
  origin = new V()
  aim = new V()
  up = new V()
  private orbiting: import('cannon-es').Body[] = []
  private shotGeo = new T.IcosahedronGeometry(0.48, 1)
  private shotMat = light(0xff6f38)
  private echo = new T.Group()
  private spent = new Set<number>()
  private counter = 0
  private start = 0
  private nextShift = 0
  private launched = false
  private delay = 0
  private axis = 0
  private lastPick = 0
  private path = new T.Line3()
  private near = new V()
  warning = ''
  constructor(private b: BossManager) {
    const g = b.g
    g.renderer.scene.add(...this.marks, this.echo)
    this.echo.visible = false
    this.marks.forEach((m) => (m.visible = false))
    mesh(
      this.echo,
      new T.IcosahedronGeometry(3, 2),
      new T.MeshBasicMaterial({ color: 0xbc92ff, transparent: true, opacity: 0.35, wireframe: true }),
    )
  }
  get active() {
    return this.shots.filter((s) => s.ttl > 0).length
  }
  choose() {
    const b = this.b,
      dist = b.model.pos.distanceTo(b.player),
      g = b.g
    const pool = b.phase.attacks.filter(
      (a) => (this.next.get(a.name) ?? 0) <= b.time && a.name !== this.recent.at(-1),
    )
    const rate = (a: Attack) => {
      let w = 0
      const close = dist < b.model.altitude + 6
      if (a.mode === 'slam' || a.mode === 'melee') w += close ? 3 : -8
      if (a.mode === 'slam' && (!g.player.grounded || Math.abs(b.model.up.dot(g.player.up)) < 0.6)) w -= 6
      if (a.mode === 'beam' || a.mode === 'bolt') w += close ? 0 : 2
      if (a.mode === 'shield' && b.hp < b.max * 0.3) w--
      if (a.mode === 'break' && !g.stage!.supports.some((o) => !o.removed)) w -= 4
      if (a.mode === 'shift' && g.physics.gravity.index !== 0) w--
      if (
        b.rules.tier > 1 &&
        this.recent.at(-1)?.includes('GRAVITY') &&
        ['beam', 'bolt', 'dash'].includes(a.mode)
      )
        w += 2
      if (a.mode === 'overload') w += 3
      if (this.recent.includes(a.name)) w -= 7
      return w + Math.sin(this.lastPick + a.name.length * 8) * 0.49
    }
    this.lastPick++
    return pool.sort((a, c) => rate(c) - rate(a))[0]
  }
  begin(a: Attack) {
    const b = this.b,
      id = b.spec.stage
    this.current = a
    this.spent.clear()
    this.counter = 0
    this.launched = false
    const { mode: m, effect: e } = a
    this.recent.push(a.name)
    if (this.recent.length > 3) this.recent.shift()
    this.next.set(a.name, b.time + a.cooldown * b.rules.delay * (m === 'shift' ? 1 / b.arena.scaled : 1))
    this.origin.copy(b.model.core.sphere.center)
    this.up.copy(b.model.up)
    const gate = b.g.stage!.late?.portals.gates[0]?.ring.position
    if (e === 'rift' && gate) this.origin.copy(gate)
    if (m === 'clone') {
      this.echo.position.copy(this.origin)
      this.echo.position.x = this.origin.x > 0 ? -11 : 11
      this.echo.visible = true
      this.origin.copy(this.echo.position)
    }
    this.aim.copy(b.player)
    const center = this.aim.clone()
    if (m === 'slam') center.copy(b.model.pos).addScaledVector(this.up, 0.14 - b.model.altitude)
    if (e === 'rift' && m === 'pulse') center.copy(this.origin)
    if (e === 'self' || e === 'mega' || e === 'final' || m === 'shield') center.copy(b.model.pos)
    if (m === 'warp') {
      const exit = b.g.stage!.late?.portals.gates[1]?.dest
      center.copy(exit ?? this.aim)
      center.y = 10
    }
    if (m === 'beam' && e === 'sweep') {
      const d = this.aim.clone().sub(this.origin).applyAxisAngle(this.up, -0.18)
      center.copy(this.origin).add(d)
    }
    if (m === 'dash') {
      const d = this.aim.clone().sub(this.origin).normalize()
      this.aim.addScaledVector(d, e === 'flight' ? 12 : 3)
      if (id === 3 || id === 6)
        this.aim.addScaledVector(this.up, this.origin.clone().sub(this.aim).dot(this.up))
      center.copy(this.aim)
    }
    if (m === 'melee') {
      center.copy(b.model.pos).add(
        this.aim
          .clone()
          .sub(b.model.pos)
          .clampLength(0, id === 6 ? 7 : 5),
      )
    }
    if ((m === 'debris' && (e === 'orbit' || e === 'radial')) || (m === 'shield' && e === 'orbit')) {
      const g = b.g
      this.orbiting = g.physics.objects
        .map((o) => o.body)
        .filter(
          (o) =>
            o.mass > 3 &&
            o.mass <= 150 &&
            !g.advanced!.owns(o) &&
            !g.enemies!.units.has(o) &&
            g.combat!.abilities.held?.body !== o,
        )
        .sort((x, y) => this.origin.distanceTo(x.position) - this.origin.distanceTo(y.position))
        .slice(0, m === 'shield' ? 5 : a.count)
    }
    this.targets = [center]
    if (['field', 'pulse', 'pull', 'break'].includes(m)) {
      const n = Math.min(3, a.count + (b.rules.tier >= 2 && m === 'field' ? 1 : 0))
      for (let i = 1; i < n; i++)
        this.targets.push(
          center
            .clone()
            .add(new V(i === 1 ? 11 : -11, 0, -4))
            .clamp(new V(-23, 1, -23), new V(23, 24, 23)),
        )
    }
    if (m === 'break') {
      const list = b.g.stage!.supports.filter((o) => !o.removed).slice(0, a.count)
      if (list.length) this.targets = list.map((o) => o.center.clone())
    }
    const axis = b.g.physics.gravity.index
    this.axis =
      e === 'cycle'
        ? (axis + 1) % 6
        : e === 'reverse'
          ? axis ^ 1
          : e === 'side'
            ? axis === 2
              ? 3
              : 2
            : (axis + 1 + (this.lastPick % 5)) % 6
    this.delay = warn(a, b.rules) * (id === 4 && b.final ? 1.22 : 1)
    this.warning =
      a.name + ' · ' + (m === 'shift' ? 'GRAVITY OVERRIDE → ' + directions[this.axis].name : a.hint)
    b.enter('ATTACK_WINDUP', this.delay)
    b.g.sound.tone(
      b.spec.tone * 2,
      620,
      0.058,
      Math.min(1.25, this.delay),
      'triangle',
      Math.sign(center.x - b.player.x) * 0.6,
      true,
    )
    this.paint(false)
  }
  private paint(fire: boolean) {
    const a = this.current!,
      m = a.mode
    if (m === 'shift' || m === 'drone') return
    const line = ['beam', 'dash', 'bolt', 'debris', 'clone'].includes(m)
    this.targets.forEach((t, i) =>
      this.marks[i].show(
        this.origin,
        t,
        this.up,
        line,
        line && m !== 'dash' && m !== 'beam' ? 0.22 : a.radius,
        fire,
        m === 'slam',
      ),
    )
  }
  private harm(x: number, block: boolean, id: string) {
    const b = this.b,
      g = b.g,
      s = g.advanced!.shield
    if (block && s.active && s.slots.size) {
      s.blocks++
      g.battle!.defense(true)
      g.advanced!.effects.flash(b.player, 0x58e6ff, 2)
      return
    }
    const power = x * b.rules.damage * (1 + b.index * 0.05)
    g.battle!.receive(power, block ? 'energy' : 'gravity', undefined, !block, undefined, id)
  }
  private field(t: T.Vector3, i: number) {
    const b = this.b,
      a = this.current!,
      e = a.effect
    const axis =
      a.mode === 'pull' ? -2 : e === 'crush' ? -2 : e === 'high' ? 0 : e === 'zero' ? -1 : i % 2 ? 3 : 2
    const scale = axis === -2 ? 2.55 : e === 'high' ? 2 : 1.45
    if (e === 'expand') b.arena.field(t, a.radius * 0.52, axis, a.duration * 0.42, scale)
    else b.arena.field(t, a.radius, axis, a.duration, scale)
    if (e === 'spin') b.arena.field(t, a.radius * 0.68, 3, a.duration, 1.7, true)
  }
  execute() {
    const a = this.current!,
      b = this.b,
      { mode: m, effect: e } = a
    this.start = b.time
    this.nextShift = 0
    b.enter(m === 'shield' ? 'DEFENDING' : m === 'overload' ? 'OVERLOAD' : 'ATTACK_EXECUTE', a.duration)
    this.warning = a.name + ' · ' + a.hint
    b.g.sound.tone(170, 32, 0.11, 0.46, 'sawtooth')
    if (!b.g.combat!.fx.reduced) b.g.view.hit(0.32)
    this.paint(true)
    if (m === 'dash') {
      b.destination = this.aim.clone()
      if (e === 'vortex') b.arena.field(this.aim, 7, -2, 2.6, 1.8)
    }
    if (
      m === 'warp' &&
      this.targets[0].distanceTo(b.g.player.body.position) > 8 &&
      !b.g.physics.collisions.solids.some((box) => box.distanceToPoint(this.targets[0]) < 5)
    ) {
      b.model.pos.copy(this.targets[0])
      b.model.sync()
    }
    if (m === 'pull') b.g.sound.tone(125, 32, 0.075, a.duration, 'sine')
    if (m === 'field' || m === 'pull') this.targets.forEach((p, i) => this.field(p, i))
    if (m === 'shield' && e === 'orbit') b.arena.field(b.model.pos, 12, -2, 3, 1.6, true)
    if (m === 'reshape') b.arena.reshape()
    if (m === 'break') b.arena.collapse(a.count)
    if (m === 'drone' && b.g.enemies!.waves.left + b.g.enemies!.units.size === 0)
      b.g.enemies!.waves.spawn.queue.push('Drone', 'Drone')
    if (m === 'bolt' || m === 'debris' || m === 'clone') this.volley()
    if (m === 'overload') {
      if (e === 'final' && b.arena.counters < 2) b.arena.scrap()
      b.g.advanced!.effects.flash(this.targets[0], b.spec.color, 12)
    }
  }
  private volley() {
    const a = this.current!,
      b = this.b,
      g = b.g
    const dir = this.aim.clone().sub(this.origin).normalize()
    let count = 0
    if (a.mode === 'debris') {
      const projectiles = g.physics.objects.filter(
        ({ body: p }) =>
          p.mass > 3 &&
          p.mass <= 180 &&
          !g.advanced!.owns(p) &&
          g.combat!.abilities.held?.body !== p &&
          !g.enemies!.units.has(p),
      )
      projectiles.sort(
        (x, y) =>
          Number(this.orbiting.includes(y.body)) - Number(this.orbiting.includes(x.body)) ||
          this.origin.distanceTo(x.body.position) - this.origin.distanceTo(y.body.position),
      )
      for (const { body: p } of projectiles.slice(0, a.count)) {
        const v = (
          a.effect === 'radial' ? new V().copy(p.position).sub(this.origin) : this.aim.clone().sub(p.position)
        )
          .normalize()
          .multiplyScalar(a.effect === 'heavy' ? 22 : 26)
        p.velocity.set(v.x, v.y, v.z)
        p.wakeUp()
        g.enemies!.combat.thrown.set(p, g.enemies!.time + 2)
        g.combat!.abilities.impact.sources.delete(p)
        count++
      }
      if (count) return
    }
    for (let i = 0; i < a.count; i++) {
      let s = this.shots.find((s) => s.ttl <= 0)
      if (!s) {
        if (this.shots.length >= 16) break
        const model = mesh(g.renderer.scene, this.shotGeo, this.shotMat)
        s = { model, velocity: new V(), ttl: 0, damage: 0, gravity: false }
        this.shots.push(s)
      }
      s.model.visible = true
      s.model.position.copy(this.origin)
      s.velocity
        .copy(dir)
        .applyAxisAngle(this.up, (i - (a.count - 1) * 0.5) * 0.14)
        .multiplyScalar(21)
      s.damage = a.damage
      s.ttl = 3.5
      s.gravity = a.effect === 'gravity'
    }
  }
  update() {
    const b = this.b
    if ((b.state === 'ATTACK_WINDUP' || b.state === 'DEFENDING') && this.orbiting.length) {
      const g = b.g
      this.orbiting = this.orbiting.filter(
        (o) =>
          o.world &&
          !g.advanced!.owns(o) &&
          !g.physics.gravity.resolver.field(o) &&
          g.combat!.abilities.held?.body !== o,
      )
      this.orbiting.forEach((o, i) => {
        const angle = b.time * 2 + (i * Math.PI * 2) / this.orbiting.length,
          r = b.spec.stage === 10 ? 11 : 8
        const v = this.near
          .set(Math.cos(angle) * r, Math.sin(angle * 2) * 2, Math.sin(angle) * r)
          .applyQuaternion(b.model.root.quaternion)
        v.add(b.model.pos).sub(o.position).multiplyScalar(4).clampLength(0, 20)
        o.wakeUp()
        o.velocity.set(v.x, v.y, v.z)
      })
    }
    for (const [i, s] of this.shots.entries()) {
      if (s.ttl <= 0) continue
      const p = s.model.position
      p.addScaledVector(s.velocity, dt)
      s.ttl -= dt
      const hit = b.player.distanceTo(p) < 1.46
      if (hit || s.ttl <= 0 || b.g.physics.collisions.solids.some((box) => box.distanceToPoint(p) < 0.44)) {
        if (hit) this.harm(s.damage, true, 'orb' + i + '-' + this.start)
        if (s.gravity) b.arena.field(p, 3, 1, 1.3)
        b.g.advanced!.effects.flash(p, 0xff7654, 1.2)
        s.ttl = 0
        s.model.visible = false
      } else b.g.battle!.dodge((x) => x.distanceTo(p) < 1.46)
    }
  }
  resolve() {
    const b = this.b,
      a = this.current!,
      m = a.mode,
      t = b.time - this.start
    if (m === 'shift') {
      if (!this.counter) {
        b.arena.shift(this.axis)
        this.counter++
      }
      if (a.effect === 'storm' && !this.nextShift) {
        this.nextShift = 1
        b.arena.field(b.player, 8, 4, 3, 1.5)
        b.arena.field(new V(-b.player.x, b.player.y, -b.player.z), 8, 5, 3)
      }
      return
    }
    if (['drone', 'bolt', 'shield', 'debris', 'clone'].includes(m)) return
    if (m === 'melee' && t < a.duration * 0.38) return
    if (m === 'beam' && a.effect === 'sweep') {
      this.targets[0]
        .copy(this.aim)
        .sub(this.origin)
        .applyAxisAngle(this.up, t * 0.45 - 0.18)
        .add(this.origin)
      this.paint(true)
    }
    if (m === 'pull' || m === 'field') {
      if (a.effect === 'expand' && !this.counter && t >= a.duration * 0.42) {
        this.counter++
        b.arena.field(this.targets[0], a.radius, -2, a.duration - t, 2.55)
      }
      if (t < a.duration * 0.82 || a.effect === 'zero') return
    }
    for (const [i, p] of this.targets.entries()) {
      const key = i + (m === 'slam' && a.count === 2 && t > 0.55 ? 10 : 0)
      if (this.spent.has(key)) continue
      const near = (v: T.Vector3) => {
        if (m === 'beam' || m === 'dash') {
          const end = m === 'dash' ? b.model.pos : p
          this.path.set(this.origin, end).closestPointToPoint(v, true, this.near)
          return this.near.distanceTo(v) < a.radius + 0.65
        }
        if (m === 'slam' && Math.abs(v.clone().sub(p).dot(this.up)) > 2.6) return false
        return v.distanceTo(p) < (m === 'pull' || m === 'field' ? a.radius * 0.42 : a.radius)
      }
      if (near(b.player)) {
        this.spent.add(key)
        this.harm(a.damage, a.block, 'boss' + this.start + '/' + key)
      } else b.g.battle!.dodge(near)
    }
    if (!this.launched && ['pulse', 'slam', 'overload'].includes(m)) {
      this.launched = true
      const p = this.targets[0]
      for (const { body: o } of b.g.physics.objects) {
        if (!o.mass || b.g.advanced!.owns(o) || p.distanceTo(o.position) > a.radius) continue
        const v = new V().copy(o.position).sub(p).normalize().multiplyScalar(9)
        o.wakeUp()
        o.velocity.x += v.x
        o.velocity.y += v.y
        o.velocity.z += v.z
      }
    }
  }
  finish() {
    const b = this.b,
      a = this.current!
    this.stop()
    if (a.count > 1 && ['shift', 'dash'].includes(a.mode)) {
      this.begin({ ...a, count: a.count - 1 })
      return
    }
    if (a.mode === 'overload' || a.mode === 'pull') {
      const final = a.effect === 'final'
      b.expose(final ? 7 : 3, final)
      if (final && b.arena.counters++ < 2) {
        b.g.battle!.cells.spawn(0, b.player.clone().addScaledVector(b.g.player.up, 1))
        b.g.battle!.energy.add(20, '반격')
      }
    } else b.enter('ATTACK_RECOVERY', a.recovery * b.rules.delay)
  }
  stop() {
    this.orbiting = []
    this.current = undefined
    this.warning = ''
    this.marks.forEach((m) => (m.visible = false))
    this.echo.visible = false
    this.b.destination = undefined
  }
  clear() {
    this.stop()
    for (const s of this.shots) {
      s.ttl = 0
      s.model.visible = false
    }
  }
  dispose() {
    this.clear()
    for (const root of [...this.marks, this.echo, ...this.shots.map((s) => s.model)]) {
      root.removeFromParent()
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
    }
    this.shotGeo.dispose()
    this.shotMat.dispose()
  }
}
