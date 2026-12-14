import * as T from 'three'
import * as C from 'cannon-es'
import { TrainingDummy } from '../combat/TrainingDummy'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { config } from '../config/GameConfig'
import type { Game } from '../core/Game'
import { batch, box, dark, ice, light, mesh, steel, texture, glow } from '../utils/mesh'
import { crate, drum, sphere } from './Cargo'
import { tiles } from './Materials'

export const apocalypseZones = ['BLACK HOLE', 'SHIELD', 'COLLAPSE', 'COMBO', 'APOCALYPSE']
const letters = 'ABCDE'
export class ApocalypseLab {
  readonly zone = Math.max(
    0,
    letters.indexOf((new URLSearchParams(location.search).get('zone') || 'A')[0].toUpperCase()),
  )
  readonly units = new Map<PhysicsObject, TrainingDummy>()
  readonly orbs: PhysicsObject[] = []
  readonly incoming = new Set<C.Body>()
  private timeout = 1
  private flight = new Map<C.Body, number>()
  forget(b: C.Body) {
    this.incoming.delete(b)
    this.flight.delete(b)
  }
  shots = 0
  private batches: { items: PhysicsObject[]; parts: T.InstancedMesh[] }[] = []
  private clock = new T.Group()
  constructor(scene: T.Scene, physics: PhysicsWorld) {
    const color = [0xbf79ff, 0x26ffdf, 0x74cbff, 0xffaf48, 0xff4876][this.zone]
    const led = light(color),
      room = new T.Group()
    const block = (x: number, y: number, z: number, w: number, h: number, d: number, m: T.Material) => {
      physics.fixed(new T.Vector3(x, y, z), new T.Vector3(w, h, d))
      box(room, m, x, y, z, w, h, d)
    }
    const floor = tiles(56, 56, true),
      wall = tiles(56, 30)
    block(0, -0.5, 0, 56, 1, 56, floor)
    block(0, 30.5, 0, 56, 1, 56, floor)
    for (const s of [-1, 1]) {
      block(28.5 * s, 15, 0, 1, 30, 56, wall)
      block(0, 15, 28.5 * s, 56, 30, 1, wall)
      for (let i = -24; i <= 24; i += 6) {
        box(room, dark, i, 15, 27.89 * s, 0.68, 30, 0.22)
        box(room, ice, i, 15, 27.73 * s, 0.055, 28, 0.08)
        box(room, steel, 27.93 * s, 15, i, 0.13, 30, 0.86)
        box(room, led, 27.8 * s, 15, i, 0.15, 28, 0.13)
        box(room, ice, i, 29.91, 12 * s, 0.6, 0.12, 16)
      }
      for (let i = 0; i < 3; i++) {
        const z = 13 - i * 14,
          h = 3 + i * 5
        block(18 * s, h, z, 7, 1.1, 7, dark)
        box(room, led, 18 * s, h + 0.36, z, 7.03, 0.09, 7.03)
      }
      const lamp = new T.PointLight(color, 310, 23)
      lamp.position.set(s * 10, 6, 1)
      scene.add(lamp)
      for (const x of [6, 12, 21]) {
        box(room, dark, x * s, 0.005, 0, 0.3, 0.01, 55)
        box(room, led, x * s, 0.014, 0, 0.052, 0.008, 55)
        for (let z = -26; z < 28; z += 2) box(room, ice, x * s, 0.02, z, 0.28, 0.01, 0.032)
      }
    }
    block(0, 4, -14, 9, 8, 1, dark)
    box(room, led, 0, 7.8, -14, 9.05, 0.1, 1.05)
    const logo = texture(1536, 512, (c) => {
      c.textAlign = 'center'
      c.fillStyle = '#f6fbff'
      c.font = '900 174px Arial'
      c.fillText(apocalypseZones[this.zone], 768, 305, 1490)
      c.fillStyle = '#a7e7ff'
      c.font = 'bold 60px Arial'
      c.fillText('A P O C A L Y P S E   /   0 5    •    ' + letters[this.zone], 768, 422)
    })
    mesh(
      room,
      new T.PlaneGeometry(18, 6),
      new T.MeshBasicMaterial({ map: logo, transparent: true }),
      0,
      13,
      -27.45,
    )
    this.clock.position.set(0, 13, -27.55)
    for (let i = 0; i < 24; i++) {
      const arc = mesh(this.clock, new T.TorusGeometry(10.2, 0.093, 5, 12, 0.205), i % 3 ? led : ice)
      arc.rotation.z = (i * Math.PI) / 12
    }
    scene.add(batch(room), this.clock)
    for (const r of [3, 12, 15, 25]) {
      const ring = mesh(scene, new T.RingGeometry(r - 0.045, r, 128), led, 0, 0.022, r === 3 ? 12 : 2)
      ring.rotation.x = -Math.PI / 2
    }
    const groups: PhysicsObject[][] = [[], [], []]
    const rows = [5, 3, 7, 6, 6][this.zone]
    for (let i = 0; i < rows * 12; i++) {
      const row = Math.floor(i / 12),
        col = i % 12,
        x = (col - 5.5) * 1.85,
        z = 9 - row * 2.55
      if ((row === 2 || row === 4 || row === 6) && col % 2 === 0) {
        const robot = new TrainingDummy((['A', 'B', 'C'] as const)[(col / 2 + row) % 3])
        const [, mass, , h] = robot.specs
        robot.model.position.set(x, h / 2 + 0.015, z)
        scene.add(robot.model)
        this.units.set(
          physics.dynamic(robot.model, new C.Box(new C.Vec3(h * 0.28, h / 2, h * 0.16)), mass),
          robot,
        )
      } else {
        const k = (row + col) % 3,
          r = 0.47 + 0.04 * (i % 2)
        const o = new T.Group()
        o.scale.setScalar(r * 2)
        o.position.set(x, (k === 2 ? 1.4 : 1) * r + 0.02, z)
        const shape =
          k === 0
            ? new C.Box(new C.Vec3(r, r, r))
            : k === 1
              ? new C.Sphere(r)
              : new C.Cylinder(r, r, 2.8 * r, 12)
        groups[k].push(physics.dynamic(o, shape, [14, 26, 51, 12, 72, 92, 35][i % 7]))
      }
    }
    ;[crate(), sphere(), drum()].forEach((proto, k) => {
      const items = groups[k]
      const parts = proto.children.map((child) => {
        const m = child as T.Mesh
        const instances = new T.InstancedMesh(m.geometry, m.material, items.length)
        instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
        instances.frustumCulled = false
        scene.add(instances)
        return instances
      })
      for (const item of items) item.model.scale.multiply(proto.scale)
      this.batches.push({ items, parts })
    })
    if (this.zone === 1 || this.zone === 4) {
      const mat = light(0xff7447)
      for (const [x, z] of [
        [-14, 12],
        [14, 12],
        [0, 26],
        [-10, 22],
        [10, 22],
      ]) {
        const model = new T.Group()
        model.position.set(x, 1.24, z)
        mesh(model, new T.SphereGeometry(0.46, 16, 12), mat)
        glow(model, 0xff7420, 0, 0, 0, 2, 0.68)
        scene.add(model)
        this.orbs.push(physics.dynamic(model, new C.Sphere(0.46), 14))
        mesh(scene, new T.TorusGeometry(0.83, 0.055, 6, 32), mat, x, 1.24, z).lookAt(0, 1.24, 12)
      }
    }
  }
  select(i: number) {
    location.assign('?map=apocalypse&zone=' + letters[i])
  }
  reset() {
    this.timeout = 1
    this.shots = 0
    this.incoming.clear()
    this.flight.clear()
  }
  tick(g: Game) {
    if (!this.orbs.length || (g.combat!.challenge && !g.combat!.active)) return
    for (const [b, life] of this.flight) {
      if (life <= 0) {
        this.flight.delete(b)
        this.incoming.delete(b)
      } else this.flight.set(b, life - config.step)
    }
    this.timeout -= config.step
    if (this.timeout > 0) return
    this.timeout = 1.15
    const o = this.orbs[this.shots++ % this.orbs.length],
      b = o.body
    if (
      !b.world ||
      g.advanced!.owns(b) ||
      g.combat!.abilities.held === o ||
      o.spawn.distanceTo(g.player.body.position) < 2
    )
      return
    g.advanced!.forget(b)
    g.physics.gravity.resolver.unregister(b)
    o.reset()
    const time = Math.max(0.4, b.position.distanceTo(g.player.body.position) / 19)
    g.player.body.position.vsub(b.position, b.velocity)
    b.velocity.scale(1 / time, b.velocity)
    b.velocity.addScaledVector(-0.5 * time, g.physics.world.gravity, b.velocity)
    this.incoming.add(b)
    this.flight.set(b, time + 0.12)
  }
  update(dt: number) {
    this.clock.rotation.z += dt * 0.065
    for (const { items, parts } of this.batches) {
      items.forEach(({ model }, i) => {
        model.updateMatrix()
        for (const part of parts) part.setMatrixAt(i, model.matrix)
      })
      for (const part of parts) part.instanceMatrix.needsUpdate = true
    }
  }
}
