import * as T from 'three'
import * as C from 'cannon-es'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { PhysicsObject } from '../objects/PhysicsObject'
import type { Game } from '../core/Game'
import { TrainingDummy, type UnitType } from '../combat/TrainingDummy'
import { batch, box, cyan, dark, glow, ice, light, mesh, steel, texture, trim } from '../utils/mesh'
import { tiles, spill } from './Materials'
import { crate, drum, sphere } from './Cargo'

export const fieldZones = ['ZERO', 'DIRECTION', 'CRUSH', 'COMBO', 'PUZZLE', 'CHAOS']
const letters = 'ABCDEF'
const url = new URLSearchParams(location.search)
export class FieldLab {
  readonly units = new Map<PhysicsObject, TrainingDummy>()
  readonly zone = Math.max(0, letters.indexOf((url.get('zone') || 'A').slice(0, 1).toUpperCase()))
  readonly puzzle = Math.max(1, Math.min(5, Math.trunc(Number(url.get('puzzle')) || 1)))
  private structure = new T.Group()
  private models = [crate(), sphere(), drum()]
  private beacon = light(0xffc04d)
  private spinner = new T.Group()
  load?: PhysicsObject
  passed = false
  corner = false
  peak = 0
  constructor(
    private scene: T.Scene,
    private physics: PhysicsWorld,
  ) {
    this.room()
    if (this.zone === 4) this.buildPuzzle()
    else this.populate()
    scene.add(batch(this.structure))
  }
  select(zone: number, puzzle = 1) {
    location.assign('?map=field&zone=' + letters[zone] + (zone === 4 ? '&puzzle=' + puzzle : ''))
  }
  private block(x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material = steel) {
    this.physics.fixed(new T.Vector3(x, y, z), new T.Vector3(w, h, d))
    box(this.structure, mat, x, y, z, w, h, d)
    box(this.structure, cyan, x, y + h * 0.5 - 0.08, z, w + 0.024, 0.04, d + 0.024)
  }
  private cargo(x: number, z: number, kind: number, size: number, mass: number, y = 0) {
    const model = this.models[kind].clone(),
      r = size / 2
    model.scale.multiplyScalar(size)
    model.position.set(x, y + (kind === 2 ? 1.4 : 1) * r + 0.012, z)
    this.scene.add(model)
    return this.physics.dynamic(
      model,
      kind === 0
        ? new C.Box(new C.Vec3(r, r, r))
        : kind === 1
          ? new C.Sphere(r)
          : new C.Cylinder(r, r, size * 1.4, 16),
      mass,
    )
  }
  private robot(type: UnitType, x: number, z: number, y?: number) {
    const robot = new TrainingDummy(type)
    const [, mass, , h] = robot.specs
    robot.model.position.set(x, y ?? h / 2 + 0.012, z)
    this.scene.add(robot.model)
    this.units.set(
      this.physics.dynamic(robot.model, new C.Box(new C.Vec3(h * 0.28, h / 2, h * 0.16)), mass),
      robot,
    )
  }
  private room() {
    const g = this.structure
    const floor = tiles(40, 40, true),
      wall = tiles(40, 24)
    const accent = [0x429eff, 0x24ffe6, 0xff427d, 0xc771ff, 0xffbf54, 0xff6970][this.zone]
    const led = light(accent)
    this.block(0, -0.5, 0, 40, 1, 40, floor)
    this.block(0, 24.5, 0, 40, 1, 40, floor)
    for (const s of [-1, 1]) {
      this.block(20.5 * s, 12, 0, 1, 24, 40, wall)
      this.block(0, 12, 20.5 * s, 40, 24, 1, wall)
      for (let i = -18; i < 20; i += 6) {
        box(g, dark, i, 12, s * 19.94, 0.62, 24, 0.1)
        box(g, ice, i, 12, s * 19.86, 0.068, 22, 0.065)
        box(g, steel, 19.9 * s, 12, i, 0.19, 24, 0.56)
        box(g, led, 19.76 * s, 12, i, 0.09, 21, 0.135)
        box(g, ice, 11 * s, 23.96, i, 1.2, 0.05, 4.6)
      }
      for (const h of [0.4, 4, 14, 23.45]) {
        box(g, steel, 19.86 * s, h, 0, 0.24, 0.4, 40)
        box(g, cyan, 19.72 * s, h, 0, 0.045, 0.058, 40)
        box(g, led, 0, h, 19.78 * s, 40, 0.058, 0.075)
      }
      for (const x of [3.1, 9, 16.5]) {
        box(g, dark, x * s, 0.006, 0, 0.29, 0.01, 39.8)
        box(g, led, x * s, 0.014, 0, 0.075, 0.008, 39.8)
        for (let i = -18; i <= 18; i += 2) box(g, trim, x * s, 0.025, i, 0.36, 0.01, 0.039)
      }
      for (const x of [-13, 13]) {
        this.block(x, 5, s * 7, 3.8, 0.65, 5.6, dark)
        this.block(x, 12, s * 3, 3.8, 0.65, 5.6, dark)
      }
      const lamp = new T.PointLight(accent, 240, 17)
      lamp.position.set(7 * s, 5, 1)
      this.scene.add(lamp)
    }
    const logo = texture(1024, 768, (c) => {
      c.fillStyle = '#e4faff'
      c.textAlign = 'center'
      c.font = 'bold 390px Arial'
      c.fillText(letters[this.zone], 512, 445)
      c.font = 'bold 88px Arial'
      c.fillText(fieldZones[this.zone], 512, 575, 910)
      c.font = 'bold 35px Arial'
      c.fillStyle = '#87ddff'
      c.fillText('G R A V I T Y    /    0 4', 512, 647)
    })
    mesh(
      g,
      new T.PlaneGeometry(9, 6.75),
      new T.MeshBasicMaterial({ map: logo, transparent: true }),
      0,
      8,
      -19.56,
    )
    this.spinner.position.set(0, 8, -19.48)
    for (let i = 0; i < 8; i++) {
      const arc = mesh(this.spinner, new T.TorusGeometry(5.1, 0.085, 6, 22, 0.59), i % 2 ? led : ice)
      arc.rotation.z = (i * Math.PI) / 4
    }
    mesh(g, new T.TorusGeometry(5.45, 0.039, 6, 84), led, 0, 8, -19.54)
    this.scene.add(batch(this.spinner))
    glow(this.scene, accent, 0, 8, -19.2, 24, 0.53)
    mesh(this.scene, new T.PlaneGeometry(15, 28), spill(accent), 0, 0.016, -7).rotation.x = -Math.PI / 2
    for (const r of [5.95, 6, 8, 10])
      mesh(g, new T.RingGeometry(r, r + 0.035, 92), r === 8 ? led : cyan, 0, 0.025, 5).rotation.x =
        -Math.PI / 2
  }
  private populate() {
    const { zone } = this
    const count = [34, 12, 27, 25, 0, 55][zone]
    this.cargo(0.83, 6, 1, 1.65, 16)
    const slots = []
    for (let j = 0; j < 8; j++)
      for (let i = -4; i <= 4; i++) {
        const x = i * 2.45,
          z = 8.6 - j * 2.48
        if (Math.abs(x) < 1 && z > 3) continue
        slots.push({ x, z })
      }
    slots.sort((a, b) => a.x * a.x + (a.z - 3) ** 2 - (b.x * b.x + (b.z - 3) ** 2))
    for (let i = 0; i < count - 1; i++) {
      const { x, z } = slots[i]
      this.cargo(x, z, i % 3, 0.95 + (i % 5) * 0.145, 9 + ((i * 19) % 99))
    }
    for (const [i, type] of (['A', 'B', 'C', 'D'] as const).entries()) this.robot(type, -6 + i * 4, -11)
    if (zone === 1) {
      this.robot('D', 19.38, 0, 7)
      this.robot('D', 0, 2, 22.9)
      for (let i = 0; i < 6; i++) {
        const arrow = new T.ArrowHelper(
          new T.Vector3().fromArray(
            [
              [0, -1, 0],
              [0, 1, 0],
              [-1, 0, 0],
              [1, 0, 0],
              [0, 0, -1],
              [0, 0, 1],
            ][i],
          ),
          new T.Vector3(-10 + 4 * i, 5, -7),
          2,
          0x59ffdd,
          0.7,
          0.5,
        )
        this.scene.add(arrow)
      }
    }
    if (zone === 3 || zone === 5) {
      this.robot('A', -1.1, 8.55)
      this.robot('B', -0.8, 5.7)
    }
    if (zone === 2 || zone === 3 || zone === 5) {
      this.robot('C', -4.8, -8.45)
      this.robot('B', 0, -8.45)
      this.robot('A', 4.8, -8.45)
      if (zone === 2) for (const s of [-1, 1]) this.block(8 * s, 1.3, 1, 1, 2.6, 12, dark)
    }
  }
  private plate(x: number, z: number) {
    box(this.structure, dark, x, 0.026, z, 3, 0.05, 3)
    for (const s of [-1, 1]) {
      box(this.structure, this.beacon, x + s * 1.4, 0.057, z, 0.12, 0.03, 2.9)
      box(this.structure, this.beacon, x, 0.057, z + s * 1.4, 2.9, 0.03, 0.12)
    }
    mesh(this.structure, new T.RingGeometry(0.8, 0.9, 48), this.beacon, x, 0.061, z).rotation.x = -Math.PI / 2
  }
  private buildPuzzle() {
    if (this.puzzle === 1 || this.puzzle === 4) {
      this.load = this.cargo(-4, 0, 0, 1.32, 184)
      // The puzzle cargo rides a guide rail. Only rotation is constrained.
      const b = this.load.body
      b.fixedRotation = true
      b.updateMassProperties()
      b.material!.friction = 0
      b.material!.restitution = 0.04
      // The observation lane at z=12 stays just outside a 10 m field aimed at the front rail.
      this.block(3.65, 1.5, -3, 0.6, 3, 10, dark)
      this.block(-1, 1, 1.55, 9, 2, 0.45)
      this.block(-2, 1, -1.55, 5.9, 2, 0.45)
      this.plate(2.5, this.puzzle === 1 ? 0 : -6)
      if (this.puzzle === 4) {
        this.block(2, 1, -7.25, 3.3, 2, 0.5)
        this.block(0.74, 1, -4, 0.45, 2, 5)
        this.plate(2.5, 0)
      }
    } else if (this.puzzle === 2) {
      this.block(0, 5.6, 7.6, 7, 0.8, 4)
      this.block(-3.6, 2.8, 7.6, 0.3, 5.6, 4)
      this.block(3.6, 2.8, 7.6, 0.3, 5.6, 4)
      mesh(this.structure, new T.TorusGeometry(1.85, 0.09, 6, 60), this.beacon, 0, 7.6, 9.65)
    } else if (this.puzzle === 3) {
      this.block(0, 1.35, 6, 18, 2.7, 1)
      this.block(0, 10, 6, 18, 7, 1)
      for (const s of [-1, 1]) this.block(5.5 * s, 4.6, 6, 7, 3.8, 1)
      mesh(this.structure, new T.TorusGeometry(1.88, 0.07, 6, 60), this.beacon, 0, 4.6, 6.57)
    } else {
      this.load = this.cargo(0.83, 6, 2, 1.55, 118)
      this.plate(0.83, 6)
      for (const s of [-1, 1]) this.block(0.83 + s * 1.7, 1.5, 6, 0.4, 3, 0.7)
    }
  }
  get goal() {
    if (this.passed) return '통과! · N 다음 퍼즐'
    return [
      '오른쪽 장으로 상자를 압력판에 올리세요',
      '상향 장으로 올라가 공중 발판에 착지하세요',
      '무중력으로 중앙 구멍을 통과하세요',
      this.corner ? '전방 장으로 끝 압력판까지 운반하세요' : '오른쪽 장으로 상자를 모서리까지 옮기세요',
      '바닥을 조준해 장치를 아래로 압축하세요',
    ][this.puzzle - 1]
  }
  private reached = false
  step(g: Game) {
    const r = g.physics.gravity.resolver
    const body = g.player.body,
      player = r.field(body),
      p = body.position
    const load = this.load?.body,
      f = load ? r.field(load) : undefined
    if (this.zone === 2) {
      for (const field of g.fields!.fields)
        if (field.kind === 'crush') this.peak = Math.max(this.peak, field.strength)
    }
    if (this.zone !== 4 || this.passed) return
    if (load && f) {
      const { x, y, z } = load.position
      if (
        f.kind === 'local' &&
        f.direction.x > 0.99 &&
        Math.abs(x - 2.5) < 1.1 &&
        Math.abs(z) < 1.25 &&
        y < 0.85
      )
        this.corner = true
      if (this.puzzle === 1) this.passed = this.corner
      if (this.puzzle === 4)
        this.passed =
          this.corner &&
          f.kind === 'local' &&
          f.direction.z < -0.99 &&
          Math.abs(x - 2.5) < 1.2 &&
          Math.abs(z + 6) < 1.2 &&
          y < 0.85
      if (this.puzzle === 5)
        this.passed =
          f.kind === 'crush' &&
          f.direction.y < -0.99 &&
          r.effective(load, g.physics.world.gravity).y < -30 &&
          Math.hypot(x - 0.83, z - 6) < 1.4 &&
          y < 1.23
    }
    if (this.puzzle === 2) {
      if (player?.kind === 'local' && player.direction.y > 0.99 && p.y > 6) this.reached = true
      this.passed =
        this.reached &&
        Math.abs(p.x) < 3.4 &&
        Math.abs(p.z - 7.6) < 2 &&
        p.y > 6.7 &&
        p.y < 7.2 &&
        g.player.grounded
    }
    if (this.puzzle === 3) {
      if (
        player?.kind === 'zero' &&
        Math.abs(p.x) < 1.55 &&
        Math.abs(p.z - 6) < 0.7 &&
        p.y > 3.5 &&
        p.y < 5.65
      )
        this.reached = true
      this.passed = this.reached && p.z < 4.7 && player?.kind === 'zero'
    }
    if (this.passed) {
      this.beacon.color.setHex(0x54ffac)
      g.sound.tone(440, 880, 0.12, 0.47)
    }
  }
  reset() {
    this.corner = this.passed = this.reached = false
    this.beacon.color.setHex(0xffc04d)
    this.peak = 0
  }
  update(dt: number) {
    this.spinner.rotation.z += dt * 0.085
  }
}
