import * as T from 'three'
import * as C from 'cannon-es'
import { batch, box, cyan, dark, ice, mesh, steel, texture, violet } from '../utils/mesh'
import { tiles } from './Materials'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { config } from '../config/GameConfig'

const record = 'gravity-shift.parkour.v1'
const course = [
  [0, 1.5, 34, 0],
  [0, 1.5, 24, 0],
  [-18.5, 1.5, 16, 2],
  [-18.5, 1.5, 5, 2],
  [-18.5, 38.5, -3, 1],
  [-18.5, 38.5, -12, 1],
  [0, 38.5, -12, 1],
  [0, 22, -18, 0],
  [0, 22, -30, 0],
  [0, 1.5, -38, 0],
  [0, 38.5, -38, 1],
  [0, 1.5, -47, 0],
]
const hints = [
  'W · 출발',
  'SPACE · 장애물',
  '3 · 왼쪽 벽',
  'W · 벽 달리기',
  '2 · 천장으로',
  'W · 천장 이동',
  '4 · 오른쪽 → 2',
  '1 · 공중 착지',
  'W + 점프 + Shift',
  '1 · 낙하',
  '2 · 상승',
  '1 · 결승',
]
export class ParkourLab {
  readonly points = course.map(([x, y, z]) => new T.Vector3(x, y, z))
  readonly spawn = new T.Vector3(0, 1.06, 40)
  readonly gates: T.Group[] = []
  index = 0
  time = 0
  best = 0
  private running = false
  constructor(scene: T.Scene, physics: PhysicsWorld) {
    try {
      this.best = Number(localStorage.getItem(record)) || 0
    } catch {}
    const g = new T.Group()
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
      box(g, cyan, x, y + h / 2 - 0.09, z, w + 0.016, 0.055, d + 0.016)
    }
    const floor = tiles(40, 100, true)
    block(0, -0.5, 0, 40, 1, 100, floor)
    block(0, 40.5, 0, 40, 1, 100, floor)
    for (const s of [-1, 1]) {
      block(20.5 * s, 20, 0, 1, 40, 100, tiles(100, 40))
      block(0, 20, 50.5 * s, 40, 40, 1, tiles(40, 40))
      for (let z = -48; z <= 48; z += 6) {
        box(g, cyan, 19.97 * s, 20, z, 0.04, 40, 0.09)
        box(g, ice, 12 * s, 39.95, z, 1.2, 0.05, 4.3)
        box(g, cyan, 3 * s, 0.014, z, 0.085, 0.02, 5.7)
      }
      // A · lane, hurdles, stepping platforms
      block(3.3 * s, 1.4, 30, 0.6, 2.8, 10)
      for (let i = 0; i < 4; i++) block(10 * s, (i + 1) * 0.58, 38 - i * 4, 5, (i + 1) * 1.16, 3)
      // B · side wall ledges
      for (let i = 0; i < 4; i++) block(s * 18, 6 + i * 6, 15 - i * 4, 4, 1, 3)
      // C · ceiling corridor
      block(14 * s, 36, -6, 1, 8, 9)
      // D · double jump and dash lane
      for (let i = 0; i < 3; i++) block(s * 9, 12 + i * 4, -16 - i * 7, 4, 1, 4)
      // E · open shaft
      for (const y of [5, 15, 25, 35]) box(g, violet, s * 19.93, y, -41, 0.05, 0.15, 17)
    }
    block(0, 0.53, 29, 5.9, 1.06, 0.7)
    block(0, 14, -6, 24, 28, 1, dark)
    for (const s of [-1, 1]) {
      box(g, steel, s * 9, 14, -5.4, 2, 28, 0.2)
      box(g, cyan, s * 9, 14, -5.28, 0.17, 27, 0.06)
    }
    const banner = texture(1024, 512, (c) => {
      c.textAlign = 'center'
      c.fillStyle = '#61edff'
      c.font = 'bold 70px Arial'
      c.fillText('P A R K O U R', 512, 168)
      c.font = 'bold 168px Arial'
      c.fillStyle = 'white'
      c.fillText('LAB  02', 512, 363)
    })
    mesh(
      g,
      new T.PlaneGeometry(15, 7.5),
      new T.MeshBasicMaterial({ map: banner, transparent: true }),
      0,
      8,
      -5.44,
    )
    block(0, 20.5, -18, 8, 1, 7)
    block(0, 20.5, -30, 8, 1, 6)
    // Inclined training lane with a matching rotated box collider.
    const ramp = box(g, steel, 15, 1.16, 32, 4, 0.6, 9)
    ramp.rotation.x = 0.34
    const body = new C.Body({
      shape: new C.Box(new C.Vec3(2, 0.3, 4.5)),
      position: new C.Vec3(15, 1.16, 32),
      material: new C.Material({ friction: 0.65, restitution: 0.42 }),
    })
    body.quaternion.setFromAxisAngle(new C.Vec3(1, 0, 0), 0.34)
    physics.world.addBody(body)
    physics.collisions.addRamp(ramp)
    const labels = ['A   RUN', 'B   WALL', 'C   INVERT', 'D   DASH', 'E   SURF', 'F   TIME ATTACK']
    for (const [i, z] of [32, 12, -5, -23, -42, 43].entries()) {
      const map = texture(1024, 256, (c) => {
        c.fillStyle = '#92ecff'
        c.font = 'bold 105px Arial'
        c.textAlign = 'center'
        c.fillText(labels[i], 512, 164)
      })
      for (const s of [-1, 1]) {
        const m = mesh(
          g,
          new T.PlaneGeometry(13, 3.25),
          new T.MeshBasicMaterial({ map, transparent: true }),
          s * 19.9,
          10,
          z,
        )
        m.rotation.y = (-s * Math.PI) / 2
      }
    }
    scene.add(batch(g))
    scene.fog = new T.FogExp2(0x152737, 0.014)
    this.points.forEach((p, i) => {
      const gate = new T.Group()
      gate.position.copy(p)
      const ring = mesh(gate, new T.TorusGeometry(1.49, 0.062, 8, 56), cyan)
      if (i === 4 || i === 10) ring.rotation.x = Math.PI / 2
      if (i === 6) ring.rotation.y = Math.PI / 2
      const map = texture(128, 128, (c) => {
        c.font = 'bold 76px Arial'
        c.textAlign = 'center'
        c.fillStyle = 'white'
        c.fillText(String(i + 1).padStart(2, '0'), 64, 93)
      })
      const number = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
      number.scale.setScalar(1.5)
      gate.add(number)
      this.gates.push(gate)
      scene.add(gate)
    })
    this.reset()
  }
  get done() {
    return this.index === course.length
  }
  get checkpoint() {
    return this.points[this.index - 1] ?? this.spawn
  }
  get gravity() {
    return course[this.index - 1]?.[3] ?? 0
  }
  get hint() {
    return this.done ? '완주 · R 재도전' : hints[this.index]
  }
  private refresh() {
    this.gates.forEach((g, i) => {
      g.visible = i >= this.index
      ;(g.children[0] as T.Mesh).material = i === this.index ? cyan : violet
    })
  }
  reset() {
    this.time = this.index = 0
    this.running = false
    this.refresh()
  }
  step(pos: T.Vector3, moving: boolean) {
    if (this.done) return false
    if (moving || pos.distanceToSquared(this.spawn) > 1) this.running = true
    if (!this.running) return false
    this.time += config.step
    if (pos.distanceTo(this.points[this.index]) < 2.28) {
      this.index++
      this.refresh()
      if (this.done && (!this.best || this.time < this.best)) {
        this.best = this.time
        try {
          localStorage.setItem(record, String(this.best))
        } catch {}
      }
    }
    return pos.y < 2 && pos.z < -15 && pos.z > -33 && this.index >= 7 && this.index < 9
  }
  update(dt: number) {
    if (!this.done) this.gates[this.index].children[0].rotateZ(dt)
  }
}
