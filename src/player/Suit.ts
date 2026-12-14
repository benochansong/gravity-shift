import * as T from 'three'
import { batch, box, glow, light, metal, mesh, dark, trim } from '../utils/mesh'
import { shell, vent } from '../presentation/Armor'

export const suitColors = [0x35fffb, 0xff343f, 0xda79ff, 0x9edfff, 0xa45eff, 0xe8ffff]
const plates = [0x27374b, 0x64151e, 0x201d37, 0x8495a9, 0x170f2d, 0xd59a39]
const soft = metal(0x070c16, 0.6)
const visor = new T.MeshPhysicalMaterial({
  color: 0x030b15,
  metalness: 0.65,
  roughness: 0.17,
  clearcoat: 0.95,
})
export class Suit extends T.Group {
  private torso = new T.Group()
  private pack = new T.Group()
  private joints: { arm: T.Group; elbow: T.Group; hip: T.Group; knee: T.Group; s: number }[] = []
  private head = new T.Group()
  private phase = 0
  private speedWas = 0
  private stop = 0
  private gesture = ''
  private duration = 0
  action = ''
  poseTime = 0
  strike = 0
  crouch = 0
  holding = false
  charging = false
  orbit = false
  lean = 0
  color
  private pulse
  constructor(public variant = 0) {
    super()
    const id = variant,
      t = this.torso,
      h = this.head,
      plate = metal(plates[id], 0.29),
      edge = id === 5 ? metal(0xffe499, 0.22) : trim
    this.color = suitColors[id]
    const neon = light(this.color)
    this.pulse = neon
    const bulk = [1, 1.1, 0.81, 1.28, 0.93, 1.05][id]
    shell(t, soft, [
      [-0.23, 0.16, 0.105],
      [-0.13, 0.215, 0.15],
      [0.12, 0.175, 0.119],
      [0.37, 0.256, 0.157],
      [0.49, 0.224, 0.145],
      [0.54, 0.09, 0.09],
    ])
    for (let i = 0; i < 4; i++) {
      const y = -0.09 + i * 0.074
      shell(t, i === 0 ? plate : dark, [
        [y, 0.17, 0.128],
        [y + 0.019, 0.2, 0.147],
        [y + 0.062, 0.194, 0.145],
      ])
    }
    shell(t, plate, [
      [0.145, 0.151, 0.14],
      [0.255, 0.248, 0.194],
      [0.42, 0.292, 0.184],
      [0.49, 0.224, 0.148],
      [0.538, 0.135, 0.117],
    ])
    mesh(t, new T.CylinderGeometry(0.143, 0.149, 0.06, 16), soft, 0, 0.54)
    // Dual power rails, collar and sternum
    for (const s of [-1, 1]) {
      const cheek = shell(
        t,
        edge,
        [
          [0.235, 0.055, 0.022],
          [0.36, 0.105, 0.048],
          [0.438, 0.079, 0.044],
          [0.472, 0.04, 0.023],
        ],
        s * 0.187,
        -0.164,
      )
      cheek.rotation.z = s * 0.14
      box(t, neon, s * 0.16, 0.288, -0.211, 0.137, 0.018, 0.016).rotation.z = s * 0.63
      box(t, plate, s * 0.188, -0.113, 0, 0.084, 0.139, 0.237, 0.024)
      box(t, edge, s * 0.203, -0.093, 0.097, 0.053, 0.03, 0.081)
      box(t, soft, s * 0.142, 0.34, 0.178, 0.13, 0.344, 0.118, 0.036).rotation.z = -s * 0.16
      for (let i = 0; i < 4; i++)
        box(t, i === 1 ? neon : edge, s * 0.16, 0.25 + 0.046 * i, 0.24, 0.07, 0.016, 0.018).rotation.z =
          s * 0.23
      box(t, neon, s * 0.066, 0.085, 0.155, 0.021, 0.18, 0.023)
    }
    for (const s of [-1, 1]) {
      const z = s * 0.211
      mesh(t, new T.CylinderGeometry(0.11, 0.124, 0.066, 10), soft, 0, 0.344, z).rotation.x = 1.571
      mesh(t, new T.TorusGeometry(0.097, 0.013, 6, 16), edge, 0, 0.344, z + s * 0.036)
      mesh(t, new T.TorusGeometry(0.078, 0.008, 6, 20), neon, 0, 0.344, z + s * 0.039)
      mesh(t, new T.IcosahedronGeometry(0.055, 1), neon, 0, 0.344, z + s * 0.045)
    }
    batch(t)
    this.add(t)
    const pack = this.pack
    vent(pack, plate, 0, 0, 0, 0.136, id === 5 ? 18 : 10)
    for (let i = 0; i < 3; i++)
      mesh(pack, new T.TorusGeometry(0.125, 0.009, 5, 14, 1.43), neon).rotation.z = i * 2.094
    if (id === 4 || id === 5)
      for (const r of [0.19, 0.226])
        mesh(pack, new T.TorusGeometry(r, 0.006, 5, 32, 5.1), neon, 0, 0, 0.03).rotation.z = r * 120
    batch(pack)
    pack.position.set(0, 0.344, 0.258)
    t.add(pack)
    glow(t, this.color, 0, 0.345, 0.3, 0.65, id === 5 ? 0.9 : 0.54)
    // Helmet with recessed faceplate, swept visor and temple actuators
    h.position.y = 0.55
    shell(h, plate, [
      [0, 0.075, 0.093, -0.02],
      [0.038, 0.128, 0.134, -0.009],
      [0.155, 0.161, 0.167, 0],
      [0.237, 0.15, 0.151, 0.02],
      [0.288, 0.105, 0.114, 0.015],
      [0.303, 0.064, 0.07],
    ])
    shell(h, visor, [
      [0.044, 0.069, 0.055, -0.11],
      [0.102, 0.135, 0.066, -0.113],
      [0.188, 0.155, 0.061, -0.115],
      [0.209, 0.121, 0.056, -0.111],
    ])
    box(h, neon, 0, 0.154, -0.179, 0.182, 0.022, 0.012, 0.004)
    box(h, neon, 0, 0.156, 0.167, 0.113, 0.014, 0.012)
    for (const s of [-1, 1]) {
      box(h, neon, s * 0.118, 0.167, -0.159, 0.08, 0.019, 0.011).rotation.y = s * 0.49
      mesh(h, new T.CylinderGeometry(0.057, 0.064, 0.035, 10), edge, s * 0.151, 0.129, 0.011).rotation.z =
        1.571
      box(h, soft, s * 0.09, 0.241, 0.086, 0.036, 0.09, 0.103, 0.008).rotation.x = -0.36
      box(h, edge, s * 0.101, 0.05, -0.121, 0.032, 0.105, 0.044, 0.009).rotation.z = -s * 0.46
      if (id === 1 || id === 5) box(h, plate, s * 0.14, 0.233, 0.052, 0.032, 0.178, 0.058).rotation.x = 0.62
    }
    t.add(batch(h))
    glow(h, this.color, 0, 0.16, -0.183, 0.39, 0.33)
    for (const s of [-1, 1]) {
      const arm = new T.Group(),
        elbow = new T.Group(),
        hip = new T.Group(),
        knee = new T.Group()
      arm.position.set(s * 0.29, 0.415, 0)
      hip.position.set(s * 0.115, -0.16, 0)
      elbow.position.y = -0.306
      knee.position.y = -0.341
      shell(arm, soft, [
        [-0.32, 0.064, 0.062],
        [-0.145, 0.085, 0.083],
        [0, 0.095, 0.103],
      ])
      const pauldron = shell(
        arm,
        plate,
        [
          [-0.129, 0.094, 0.106],
          [-0.045, 0.122, 0.14],
          [0.063, 0.118, 0.128],
          [id === 1 ? 0.178 : 0.106, 0.056, 0.083],
        ],
        s * 0.024,
      )
      pauldron.scale.x = bulk
      pauldron.rotation.z = -s * 0.26
      box(arm, neon, s * 0.048, -0.051, 0.141, 0.129, 0.024, 0.012).rotation.z = s * 0.22
      if (id === 2 || id === 4)
        box(arm, plate, s * 0.044, 0.017, 0.139, 0.069, 0.081, 0.27, 0.019).rotation.x = -0.44
      if (id === 3) box(arm, edge, s * 0.124, -0.017, 0, 0.08, 0.216, 0.26, 0.039)
      mesh(elbow, new T.SphereGeometry(0.074, 8, 6), soft)
      shell(elbow, plate, [
        [-0.279, 0.068, 0.066],
        [-0.192, 0.082, 0.077],
        [-0.091, 0.096, 0.102],
        [-0.043, 0.068, 0.073],
      ])
      mesh(elbow, new T.TorusGeometry(0.08, 0.009, 5, 12), neon, 0, -0.226, 0).rotation.x = 1.57
      box(elbow, neon, s * 0.077, -0.15, 0, 0.022, 0.081, 0.038)
      box(elbow, soft, 0, -0.32, -0.012, 0.128, 0.12, 0.141, 0.035)
      for (let f = 0; f < 3; f++)
        box(elbow, edge, s * 0.06, -0.306 - f * 0.026, -0.024, 0.023, 0.021, 0.079, 0.005)
      shell(hip, soft, [
        [-0.342, 0.073, 0.085],
        [-0.19, 0.102, 0.105],
        [0.03, 0.104, 0.127],
      ])
      shell(hip, plate, [
        [-0.284, 0.088, 0.094],
        [-0.127, 0.102, 0.13],
        [-0.062, 0.103, 0.119],
      ])
      box(hip, edge, s * 0.081, -0.164, -0.04, 0.035, 0.143, 0.094, 0.015)
      mesh(knee, new T.SphereGeometry(0.087, 10, 7), dark)
      shell(knee, plate, [
        [-0.326, 0.068, 0.078],
        [-0.194, 0.091, 0.107, 0.024],
        [-0.084, 0.103, 0.103],
        [-0.042, 0.089, 0.088],
      ])
      box(knee, edge, 0, -0.025, -0.082, 0.149, 0.137, 0.084, 0.036)
      box(knee, neon, 0, -0.164, 0.123, 0.039, 0.107, 0.018)
      shell(knee, soft, [
        [-0.41, 0.096, 0.158, -0.05],
        [-0.38, 0.103, 0.17, -0.05],
        [-0.336, 0.093, 0.154, -0.052],
        [-0.293, 0.082, 0.093],
      ])
      box(knee, neon, 0, -0.374, 0.116, 0.14, 0.014, 0.021)
      if (id === 3 || id === 5) box(knee, plate, s * 0.077, -0.147, 0.013, 0.073, 0.226, 0.124, 0.032)
      batch(arm)
      batch(hip)
      arm.add(batch(elbow))
      hip.add(batch(knee))
      t.add(arm)
      this.add(hip)
      this.joints.push({ arm, elbow, knee, hip, s })
    }
  }
  cue(name: string, time = 0.36) {
    this.gesture = name
    this.duration = time
  }
  animate(dt: number, speed: number, grounded: boolean) {
    const damp = (a: number, b: number, k = 14) => T.MathUtils.damp(a, b, k, dt)
    this.poseTime += dt
    this.duration = Math.max(0, this.duration - dt)
    this.strike = Math.max(0, this.strike - dt)
    const dash = this.action === 'GRAVITY_DASH',
      jump = this.action === 'JUMP',
      float = this.action === 'ZERO_GRAVITY',
      surf = this.action === 'GRAVITY_SURF'
    this.crouch = damp(this.crouch, 0, 8)
    if (this.speedWas - speed > 2) this.stop = 0.21
    this.stop = damp(this.stop, 0, 9)
    this.speedWas = speed
    const run = Math.min(1, speed / 7),
      gesture = this.duration > 0 ? this.gesture : '',
      blast = gesture === 'collapse',
      hit = gesture === 'hurt',
      bend = gesture === 'death' ? 1 : 0
    this.phase += dt * (2 + speed * 1.89)
    const stride = Math.sin(this.phase) * run
    for (const { s, arm, elbow, hip, knee } of this.joints) {
      const leg = grounded
        ? stride * s * 0.81
        : dash
          ? s * 0.63
          : jump
            ? s * 0.79
            : float
              ? 0.31 + s * 0.34 * Math.sin(this.poseTime * 2)
              : s * 0.43
      hip.rotation.x = damp(hip.rotation.x, leg + this.crouch + 0.8 * bend, 19)
      knee.rotation.x = damp(
        knee.rotation.x,
        -(0.16 + (grounded ? Math.max(0, -s * Math.cos(this.phase)) * run : 0.48) + this.crouch * 1.6 + bend),
        20,
      )
      const ready = this.holding || this.charging || this.orbit,
        move =
          this.strike ||
          ['push', 'throw', 'wave', 'volley', 'local', 'crush', 'hole', 'zero'].includes(gesture)
      const raise = blast ? 2.62 : move && s > 0 ? 1.63 : ready ? 0.88 : dash ? -1.1 : -leg * 0.82
      arm.rotation.x = damp(arm.rotation.x, raise, 21)
      arm.rotation.z = damp(
        arm.rotation.z,
        s * (this.orbit ? 1.17 : surf || float ? 0.94 : blast ? 0.56 : 0.13 + this.stop),
      )
      elbow.rotation.x = damp(elbow.rotation.x, move ? 0.06 : ready ? 0.66 : dash ? 0.06 : 0.28 + run * 0.78)
    }
    this.position.y = damp(this.position.y, -0.5 * this.crouch - 0.41 * bend)
    this.torso.rotation.x = damp(
      this.torso.rotation.x,
      dash ? -0.88 : hit ? 0.38 : this.stop - 0.26 * run - 0.63 * this.crouch - 0.46 * bend,
    )
    this.torso.rotation.y = damp(this.torso.rotation.y, (grounded ? stride * 0.16 : 0) + this.lean * 0.21)
    this.head.rotation.x = -this.torso.rotation.x * 0.55
    this.head.rotation.y = -this.torso.rotation.y * 0.69
    this.torso.position.y = 0.031 * Math.abs(stride) + 0.006 * Math.sin(this.poseTime * 3)
    this.pack.rotation.z += dt * (blast ? 12 : this.holding ? 6 : 1.1)
    this.pulse.color
      .setHex(this.color)
      .multiplyScalar((blast || this.strike ? 2 : 1) + 0.17 * Math.sin(this.poseTime * 3))
  }
}
