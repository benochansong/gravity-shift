import * as T from 'three'
import { batch, box, cyan, dark, glow, ice, metal, steel, trim } from '../utils/mesh'

const shell = metal(0x27374a, 0.28)
const black = metal(0x060d15, 0.25)

export class Suit extends T.Group {
  private limbs: T.Group[] = []
  private torso = new T.Group()
  private phase = 0

  constructor() {
    super()
    const t = this.torso
    this.add(t)
    box(t, dark, 0, 0.205, 0, 0.48, 0.57, 0.32, 0.09)
    box(t, shell, 0, 0.385, 0, 0.59, 0.35, 0.385, 0.1)
    box(t, black, 0, 0.564, 0, 0.27, 0.18, 0.25, 0.05)
    box(t, shell, 0, 0.748, -0.018, 0.39, 0.405, 0.393, 0.126)
    box(t, black, 0, 0.732, -0.052, 0.405, 0.178, 0.375, 0.07)
    box(t, steel, 0, 0.746, 0.145, 0.283, 0.155, 0.079, 0.034)
    box(t, cyan, 0, 0.74, 0.19, 0.22, 0.027, 0.012)
    box(t, cyan, 0, 0.39, -0.2, 0.135, 0.135, 0.035, 0.016).rotation.z = Math.PI / 4
    box(t, ice, 0, 0.39, -0.222, 0.075, 0.075, 0.012).rotation.z = Math.PI / 4
    box(t, dark, 0, 0.275, 0.217, 0.41, 0.51, 0.17, 0.055)
    box(t, steel, 0, 0.32, 0.29, 0.29, 0.385, 0.093, 0.037)
    box(t, black, 0, 0.317, 0.338, 0.142, 0.33, 0.04, 0.018)
    box(t, cyan, 0, 0.333, 0.36, 0.068, 0.244, 0.012)
    box(t, ice, 0, 0.333, 0.368, 0.022, 0.224, 0.01)
    for (let i = 0; i < 3; i++) box(t, trim, 0, 0.157 - i * 0.034, 0.307, 0.16, 0.013, 0.024)
    box(t, black, 0, -0.045, 0, 0.5, 0.17, 0.36, 0.05)
    for (const s of [-1, 1]) {
      box(t, steel, s * 0.199, 0.723, 0, 0.056, 0.165, 0.133, 0.027)
      box(t, cyan, s * 0.223, 0.753, 0, 0.015, 0.025, 0.093)
      box(t, shell, s * 0.189, 0.32, 0.274, 0.087, 0.415, 0.104, 0.027).rotation.z = -s * 0.12
      box(t, cyan, s * 0.182, 0.46, 0.327, 0.047, 0.066, 0.012)
      box(t, steel, s * 0.224, -0.045, 0.09, 0.117, 0.153, 0.238, 0.022)
      const arm = new T.Group(),
        leg = new T.Group()
      t.add(arm)
      this.add(leg)
      arm.position.set(s * 0.357, 0.418, 0)
      arm.rotation.z = s * 0.13
      leg.position.set(s * 0.148, -0.09, 0)
      leg.rotation.z = s * 0.07
      this.limbs.push(arm, leg)
      box(arm, dark, 0, -0.225, 0, 0.176, 0.533, 0.208, 0.064)
      box(arm, shell, 0, -0.046, 0, 0.244, 0.26, 0.303, 0.067)
      box(arm, steel, 0, -0.12, 0.148, 0.177, 0.033, 0.018)
      box(arm, cyan, 0, -0.065, 0.154, 0.133, 0.025, 0.012)
      box(arm, shell, 0, -0.452, -0.059, 0.185, 0.282, 0.225, 0.048).rotation.x = 0.32
      box(arm, black, 0, -0.647, -0.133, 0.169, 0.196, 0.189, 0.047)
      box(arm, cyan, 0, -0.556, -0.091, 0.191, 0.025, 0.23, 0.009)
      box(leg, dark, 0, -0.375, 0, 0.212, 0.73, 0.23, 0.06)
      box(leg, shell, 0, -0.164, 0, 0.236, 0.29, 0.278, 0.053)
      box(leg, steel, 0, -0.178, 0.131, 0.141, 0.173, 0.042, 0.017)
      box(leg, shell, 0, -0.554, 0.017, 0.22, 0.28, 0.254, 0.045)
      box(leg, black, 0, -0.755, -0.04, 0.239, 0.17, 0.365, 0.043)
      box(leg, trim, 0, -0.788, -0.04, 0.245, 0.035, 0.375, 0.01)
      box(leg, cyan, s * 0.098, -0.524, 0.144, 0.022, 0.16, 0.012)
      box(arm, steel, 0, -0.68, -0.07, 0.177, 0.068, 0.123, 0.018)
      box(leg, cyan, 0, -0.717, 0.145, 0.124, 0.021, 0.012)
      batch(arm)
      batch(leg)
    }
    t.remove(this.limbs[0], this.limbs[2])
    batch(t)
    t.add(this.limbs[0], this.limbs[2])
    glow(t, 0x00eaff, 0, 0.34, 0.403, 0.6, 0.64)
    glow(t, 0x00eaff, 0, 0.74, 0.21, 0.4, 0.43)
  }

  skin(index: number) {
    if (!index) return
    const core = [0x00eaff, 0xff293c, 0xe687ff, 0x95edff, 0x915dff, 0xfaffff][index]
    const plate = [0x27374a, 0x6b1828, 0x422760, 0x86a5ba, 0x201337, 0xf6ab36][index]
    this.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Sprite) || Array.isArray(o.material)) return
      const m = o.material
      if (m === cyan || m === ice || o instanceof T.Sprite || m === shell || m === steel) {
        o.material = m.clone()
        o.material.color.setHex(m === shell || m === steel ? plate : core)
        if (o.material.emissive && m === cyan) o.material.emissive.setHex(core)
      }
    })
    const ring = new T.Mesh(new T.TorusGeometry(0.23, 0.017, 6, 28), new T.MeshBasicMaterial({ color: core }))
    ring.position.set(0, 0.36, 0.4)
    this.torso.add(ring)
    if (index === 3)
      for (const side of [-1, 1]) box(this.torso, metal(plate), side * 0.37, 0.48, 0, 0.25, 0.22, 0.38, 0.06)
  }
  action = ''
  poseTime = 0
  strike = 0
  crouch = 0
  animate(dt: number, speed: number, grounded: boolean) {
    this.poseTime += dt
    this.strike = Math.max(0, this.strike - dt)
    const dash = this.action === 'GRAVITY_DASH',
      jump = this.action === 'JUMP'
    this.crouch = T.MathUtils.damp(this.crouch, 0, 8, dt)
    this.phase += dt * speed * 2.15
    const stride = Math.sin(this.phase) * Math.min(1, speed / 5)
    this.limbs.forEach((joint, i) => {
      const sign = i === 0 || i === 3 ? 1 : -1
      let angle = sign * (grounded ? stride * (speed > 7 ? 0.83 : 0.55) : jump ? 0.7 : 0.32)
      if (dash) angle = i % 2 === 0 ? -1.2 : sign * 0.34
      if (i === 2 && this.strike > 0) angle = 1.6
      joint.rotation.x = T.MathUtils.damp(joint.rotation.x, angle, 21, dt)
      if (i % 2 === 0) joint.rotation.z = (i === 0 ? -1 : 1) * (this.action === 'FALL' ? 0.84 : 0.14)
      else joint.scale.y = 1 - this.crouch
    })
    this.position.y = -0.8 * this.crouch
    this.torso.rotation.x = T.MathUtils.damp(
      this.torso.rotation.x,
      dash ? -0.85 : this.action === 'SPRINT' ? -0.27 : -this.crouch,
      14,
      dt,
    )
    this.torso.position.y = 0.036 * Math.abs(stride) + 0.009 * Math.sin(this.poseTime * 3)
  }
}
