import * as T from 'three'
import { batch, box, dark, steel, light, trim, mesh } from '../utils/mesh'

const types = {
  A: ['LIGHT', 13, 0.04, 1.3, 0xffb547],
  B: ['STANDARD', 53, 0.22, 1.95, 0xff6447],
  C: ['HEAVY', 220, 0.74, 2.65, 0xf4365e],
  D: ['ANCHOR', 0, 1, 2.15, 0xff4278],
} as const
export type UnitType = keyof typeof types
export class TrainingDummy {
  readonly model = new T.Group()
  private bar = new T.Group()
  private accent: T.MeshBasicMaterial
  durability = 100
  respawn = 0
  private timer = 0
  readonly specs
  constructor(readonly type: UnitType) {
    this.specs = types[type]
    const [, , , height, color] = this.specs
    const paint = (this.accent = light(color))
    const robot = new T.Group()
    const armor = type === 'C' || type === 'D' ? trim : steel
    box(robot, dark, 0, 0, 0, 0.54, 1.43, 0.37, 0.085)
    box(robot, armor, 0, 0.27, 0, 0.69, 0.56, 0.47, 0.09)
    box(robot, steel, 0, 0.772, 0, 0.49, 0.423, 0.437, 0.07)
    for (const s of [-1, 1]) {
      box(robot, dark, 0, 0.76, s * 0.211, 0.44, 0.21, 0.04)
      box(robot, paint, 0, 0.76, s * 0.242, 0.32, 0.064, 0.02)
      box(robot, paint, 0, 0.265, s * 0.244, 0.215, 0.215, 0.024).rotation.z = Math.PI / 4
      box(robot, dark, s * 0.41, 0.09, 0, 0.198, 0.79, 0.28, 0.07)
      box(robot, armor, s * 0.425, 0.351, 0, 0.26, 0.32, 0.48, 0.048)
      box(robot, paint, s * 0.425, 0.277, 0, 0.28, 0.059, 0.49)
      box(robot, armor, s * 0.167, -0.65, 0, 0.272, 0.693, 0.388, 0.045)
      box(robot, dark, s * 0.167, -0.85, 0, 0.29, 0.264, 0.46, 0.04)
      box(robot, paint, s * 0.167, -0.8, 0, 0.294, 0.045, 0.47)
    }
    if (type === 'D') box(robot, paint, 0, -0.94, 0, 1.08, 0.12, 0.75)
    batch(robot)
    robot.scale.setScalar(height / 2)
    this.model.add(robot, this.bar)
    this.bar.position.y = height / 2 + 0.27
    mesh(this.bar, new T.PlaneGeometry(1.14, 0.114), light(0x0a1020))
    mesh(this.bar, new T.PlaneGeometry(1.08, 0.064), paint, 0, 0, 0.01)
  }
  hit(score: number) {
    if (this.respawn) return
    this.timer = 0.2
    this.durability = Math.max(0, this.durability - Math.min(100, score * 0.17))
    if (!this.durability) this.respawn = 2.5
  }
  update(dt: number, camera: T.Camera) {
    this.timer = Math.max(0, this.timer - dt)
    this.accent.color.setHex(this.timer ? 0xffffff : this.specs[4])
    this.bar.quaternion.copy(this.model.quaternion).invert().multiply(camera.quaternion)
    this.bar.children[1].scale.x = this.durability / 100
    this.model.children[0].position.y = Math.sin(this.timer * 68) * this.timer * 0.25
  }
  reset() {
    this.durability = 100
    this.respawn = this.timer = 0
  }
}
