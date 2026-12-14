import * as T from 'three'
import { glow, mesh } from '../utils/mesh'

export class Motion extends T.Group {
  private aura = glow(this, 0x16eeff, 0, 0, 0, 3)
  private ghosts: T.Group[] = []
  private trail: T.Points<T.BufferGeometry, T.PointsMaterial>
  private timer = 0
  constructor(model: T.Group & { color?: number }) {
    super()
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.BufferAttribute(new Float32Array(90 * 3), 3))
    this.trail = new T.Points(
      geom,
      new T.PointsMaterial({ color: 0x5cffff, size: 0.084, transparent: true, depthWrite: false }),
    )
    this.trail.frustumCulled = false
    this.add(this.trail)
    for (let i = 0; i < 3; i++) {
      const ghost = new T.Group()
      const mat = new T.MeshBasicMaterial({
        color: model.color ?? 0x35f5ff,
        transparent: true,
        depthWrite: false,
        opacity: 0.13 - i * 0.035,
      })
      model.traverse((o) => {
        if (o instanceof T.Mesh && o.material.isMeshStandardMaterial) {
          const m = mesh(ghost, o.geometry, mat)
          m.userData.source = o
          m.matrixAutoUpdate = false
        }
      })
      this.ghosts.push(ghost)
      this.add(ghost)
    }
    this.visible = false
  }
  reset() {
    this.timer = 0
    this.visible = false
  }
  update(model: T.Object3D, dt: number, dash: boolean, surf: boolean) {
    if (dash || surf) this.timer = 0.18
    this.timer -= dt
    if (this.timer <= 0) {
      this.visible = false
      return
    }
    const attr = this.trail.geometry.getAttribute('position') as T.BufferAttribute
    const p = model.position
    attr.array.copyWithin(9, 0)
    for (let i = 0; i < (this.visible ? 3 : 90); i++)
      attr.setXYZ(
        i,
        p.x + Math.random() * 0.32 - 0.16,
        p.y + Math.random() * 0.32,
        p.z + Math.random() * 0.32 - 0.16,
      )
    attr.needsUpdate = true
    this.trail.material.opacity = this.timer * 5
    this.aura.position.copy(p)
    this.aura.material.opacity = this.timer * 2.7
    model.updateWorldMatrix(true, true)
    for (let i = 2; i >= 0; i--) {
      const ghost = this.ghosts[i]
      ghost.visible = dash
      if (!dash) continue
      ghost.children.forEach((part, j) => {
        const prev = i ? this.ghosts[i - 1] : null
        part.matrix.copy(prev?.visible ? prev.children[j].matrix : part.userData.source.matrixWorld)
        part.matrixWorldNeedsUpdate = true
      })
    }
    this.visible = true
  }
}
