import * as T from 'three'
import { glow, mesh } from '../utils/mesh'

export class ShiftWave extends T.Group {
  private age = 1
  private ring = mesh(
    this,
    new T.RingGeometry(0.972, 1, 64),
    new T.MeshBasicMaterial({
      color: 0xc67aff,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  private flash = glow(this, 0xa354ff, 0, 0, 0, 5)
  private sparks: T.Points<T.BufferGeometry, T.PointsMaterial>

  constructor() {
    super()
    const geo = new T.BufferGeometry()
    const points = []
    for (let i = 0; i < 90; i++)
      points.push(Math.random() * 4 - 2, Math.random() * 3 - 1.5, Math.random() * 4 - 2)
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    this.sparks = new T.Points(
      geo,
      new T.PointsMaterial({ color: 0xd4a5ff, size: 0.043, transparent: true, depthWrite: false }),
    )
    this.add(this.sparks)
    this.ring.rotation.x = -Math.PI / 2
    this.visible = false
  }
  start(player: T.Object3D, up: T.Vector3) {
    this.age = 0
    this.position.copy(player.position)
    this.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up)
    this.visible = true
  }
  update(dt: number) {
    if (!this.visible) return
    this.age += dt * 1.6
    this.visible = this.age < 1
    this.ring.scale.setScalar(0.4 + this.age * 4.8)
    this.ring.material.opacity = 0.88 * (1 - this.age)
    this.flash.material.opacity = Math.max(0, 0.55 - this.age * 2)
    this.sparks.position.y = -this.age * 3
    this.sparks.material.opacity = 1 - this.age
  }
}
