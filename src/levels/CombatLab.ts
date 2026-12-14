import * as T from 'three'
import * as C from 'cannon-es'
import { batch, box, cyan, dark, ice, mesh, steel, texture, violet } from '../utils/mesh'
import { tiles } from './Materials'
import { crate, drum, sphere } from './Cargo'
import { TrainingDummy, type UnitType } from '../combat/TrainingDummy'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { PhysicsObject } from '../objects/PhysicsObject'

export const zones = [
  ['A', 'PUSH', 0, 12],
  ['B', 'PULL', -20, 18],
  ['C', 'THROW', 20, 18],
  ['D', 'SHOCKWAVE', -18, -9],
  ['E', 'INVERT', 20, -9],
  ['F', 'CHALLENGE', 0, -9],
] as const
export class CombatLab {
  readonly units = new Map<PhysicsObject, TrainingDummy>()
  constructor(scene: T.Scene, physics: PhysicsWorld) {
    const g = new T.Group()
    const floor = tiles(64, 64, true),
      wall = tiles(64, 32)
    const block = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: T.Material = steel,
    ) => {
      physics.fixed(new T.Vector3(x, y, z), new T.Vector3(w, h, d))
      box(g, mat, x, y, z, w, h, d)
    }
    for (const s of [-1, 1]) {
      block(s * 32.5, 16, 0, 1, 32, 64, wall)
      block(0, 16, s * 32.5, 64, 32, 1, wall)
      block(0, s === 1 ? 32.5 : -0.5, 0, 64, 1, 64, floor)
      for (let x = -30; x <= 30; x += 5) {
        box(g, dark, x, 16, s * 31.92, 0.78, 32, 0.14)
        box(g, cyan, x, 16, s * 31.82, 0.09, 31, 0.08)
        box(g, cyan, s * 31.92, 16, x, 0.14, 31, 0.13)
        box(g, ice, x, 31.97, s * 16, 0.38, 0.04, 24)
      }
      for (const h of [0.5, 9, 19, 31]) {
        box(g, ice, 0, h, s * 31.81, 64, 0.056, 0.04)
        box(g, cyan, s * 31.8, h, 0, 0.05, 0.087, 64)
      }
    }
    for (const [id, title, x, z] of zones) {
      const map = texture(1024, 256, (c) => {
        c.font = 'bold 136px Arial'
        c.textAlign = 'center'
        c.fillStyle = '#adffff'
        c.fillText(id + '  /  ' + title, 512, 179, 976)
      })
      const plate = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
      mesh(g, new T.PlaneGeometry(10, 2.5), plate, x, 6, z - 13)
      mesh(g, new T.PlaneGeometry(8, 2), plate, x, 0.025, z - 1).rotation.x = -Math.PI / 2
      for (const s of [-1, 1]) {
        box(g, id === 'D' ? violet : cyan, x + s * 6, 0.013, z - 7, 0.067, 0.015, 19)
        box(g, cyan, x + s * 5, 6, z - 13, 0.06, 2.4, 0.05)
      }
    }
    for (const x of [-20, 0, 20]) {
      const lamp = new T.PointLight(x < 0 ? 0xb052ff : 0x27dfff, 240, 19)
      lamp.position.set(x, 6, 1)
      scene.add(lamp)
    }
    const models = [crate(), sphere(), drum()]
    const cargo = (x: number, z: number, mass: number, kind = 0, size = 1.3) => {
      const model = models[kind].clone()
      const r = size / 2
      model.scale.multiplyScalar(size)
      model.position.set(x, (kind === 2 ? 1.4 : 1) * r + 0.03, z)
      scene.add(model)
      physics.dynamic(
        model,
        kind === 0
          ? new C.Box(new C.Vec3(r, r, r))
          : kind === 1
            ? new C.Sphere(r)
            : new C.Cylinder(r, r, size * 1.4, 16),
        mass,
      )
    }
    const unit = (type: UnitType, x: number, z: number, y?: number) => {
      const robot = new TrainingDummy(type)
      const [, mass, , h] = robot.specs
      robot.model.position.set(x, y ?? h / 2 + 0.01, z)
      scene.add(robot.model)
      const obj = physics.dynamic(robot.model, new C.Box(new C.Vec3(h * 0.28, h / 2, h * 0.16)), mass)
      this.units.set(obj, robot)
    }
    // A: varying masses and a graduated impact wall.
    cargo(0.83, 6, 15, 0, 1.7)
    cargo(-2.4, 4, 32, 1)
    cargo(3.5, 3, 75, 0, 1.6)
    unit('A', 0.83, 1)
    unit('B', -3, -1)
    unit('D', 3, -3)
    block(0, 2, -4.5, 12, 4, 0.55, dark)
    for (let i = 0; i < 8; i++) box(g, i % 2 ? cyan : violet, 0, 0.35 + i * 0.47, -4.21, 11.2, 0.042, 0.04)
    // B: range rings, heavy load and hidden cargo.
    for (const r of [5, 10, 15, 20]) {
      const ring = mesh(
        g,
        new T.RingGeometry(r - 0.047, r, 56, 1, 0.3, Math.PI - 0.6),
        violet,
        -20,
        0.024,
        18,
      )
      ring.rotation.x = -Math.PI / 2
    }
    cargo(-19.17, 11, 35, 2, 1.4)
    cargo(-24, 5, 170, 0, 1.8)
    cargo(-16, 1, 55, 1)
    block(-16, 1.8, 5, 3.5, 3.6, 1)
    unit('B', -21, 2)
    // C: throw lanes and distant targets.
    cargo(20.83, 12, 12, 1, 1.9)
    cargo(17, 11, 88, 2)
    cargo(24, 12, 115)
    unit('C', 20.83, 4)
    unit('B', 17, 0)
    unit('A', 24, -3)
    // D: one shockwave can reach 30 of the clustered bodies.
    for (let i = 0; i < 36; i++)
      cargo(-24 + (i % 6) * 2.3, -12 - Math.floor(i / 6) * 2.3, 8 + ((i * 7) % 38), i % 3, 1.15)
    unit('A', -18, -26)
    unit('B', -21, -26)
    unit('C', -15, -26)
    // E: different surfaces and floating dash platforms.
    for (let i = 0; i < 4; i++) {
      block(15 + i * 4, 5 + i * 5, -19, 3.5, 0.8, 7)
      box(g, cyan, 15 + i * 4, 5.2 + i * 5, -19, 3.55, 0.06, 7.05)
    }
    unit('D', 31.35, -17, 12)
    unit('D', 21, -18, 30.9)
    unit('B', 20, -15)
    cargo(20.83, -12.5, 22, 0, 1.65)
    // F: challenge supply lane.
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 3 + 0.83
      cargo(x, -14, 12 + j * 7, j, 1.65)
      cargo(x, -18, 15 + j * 4, 1)
      unit('B', x, -22)
      unit('A', x, -26)
    }
    scene.add(batch(g))
  }
  update(_dt: number) {}
}
