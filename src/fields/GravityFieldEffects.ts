import * as T from 'three'
import type { Game } from '../core/Game'
import { mesh, glow } from '../utils/mesh'
import type { GravityField } from './GravityField'
import type { GravityFieldManager } from './GravityFieldManager'
import { fieldConfig as cfg, radiusFor, type FieldKind } from './GravityFieldConfig'
import { directions } from '../config/GameConfig'

const axis = new T.Vector3(0, 1, 0)
class Volume extends T.Group {
  private skin = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color() }, phase: { value: 0 }, alpha: { value: 1 } },
    vertexShader: `
      varying vec3 local;
      varying float facing;
      void main(){
        local=position;
        vec4 point=modelViewMatrix*vec4(position,1.);
        facing=abs(dot(normalize(normalMatrix*normal),normalize(point.xyz)));
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float phase,alpha;
      varying vec3 local;
      varying float facing;
      void main(){
        float rim=pow(clamp(1.-facing,0.,1.),2.7);
        float wave=pow(max(0.,cos(23.*local.y-phase+.4*sin(9.*local.x+phase))),80.);
        gl_FragColor=vec4(tint,alpha*(.027+rim*.58+.13*wave));
        #include <colorspace_fragment>
      }`,
  })
  private ringMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false })
  private rings: T.Mesh[] = []
  private arrow = new T.Group()
  private points: T.Points<T.BufferGeometry, T.PointsMaterial>
  private seeds = new Float32Array(96 * 3)
  field?: GravityField
  constructor() {
    super()
    this.visible = false
    mesh(this, new T.SphereGeometry(1, 44, 28), this.skin)
    for (let i = 0; i < 3; i++) {
      const ring = mesh(this, new T.TorusGeometry(1, 0.0015, 4, 84), this.ringMat)
      ring.rotation.set(i === 0 ? Math.PI / 2 : 0, i === 1 ? Math.PI / 2 : 0, 0)
      this.rings.push(ring)
    }
    for (const x of [-0.48, 0.48]) {
      mesh(this.arrow, new T.CylinderGeometry(0.008, 0.008, 0.3, 6), this.ringMat, x, 0)
      mesh(this.arrow, new T.ConeGeometry(0.044, 0.09, 8), this.ringMat, x, 0.19)
    }
    const geo = new T.BufferGeometry()
    const v = new T.Vector3()
    for (let i = 0; i < 96; i++)
      v.randomDirection()
        .multiplyScalar(Math.cbrt(Math.random()))
        .toArray(this.seeds, 3 * i)
    geo.setAttribute('position', new T.BufferAttribute(this.seeds.slice(), 3))
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 1.05)
    this.points = new T.Points(
      geo,
      new T.PointsMaterial({
        size: 0.082,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.add(this.points, this.arrow)
  }
  set(center: T.Vector3, radius: number, dir: T.Vector3, kind: FieldKind, valid = true) {
    this.visible = true
    this.position.copy(center)
    this.scale.setScalar(radius)
    this.quaternion.identity()
    if (dir.lengthSq()) this.quaternion.setFromUnitVectors(axis, dir)
    this.arrow.visible = !!dir.lengthSq()
    const color = valid ? cfg[kind].color : 0xff2222
    this.ringMat.color.setHex(color)
    this.points.material.color.setHex(color)
    this.skin.uniforms.tint.value.setHex(color)
  }
  animate(kind: FieldKind, t: number, opacity: number, preview: boolean) {
    this.skin.uniforms.phase.value = t * (kind === 'zero' ? 0.8 : kind === 'local' ? 4 : -8)
    this.skin.uniforms.alpha.value = opacity
    this.ringMat.opacity = opacity * 0.52
    this.points.visible = !preview
    this.points.material.opacity = 0.85 * opacity
    this.rings.forEach((ring, i) => {
      ring.rotation.z = t * 0.2
      ring.rotation.y = i === 1 ? 1.12 + t * 0.09 : 0.25
      ring.rotation.x = i === 0 ? 1.25 : 0.22
      ring.scale.setScalar(kind === 'crush' && !preview ? 1 - ((t * 1.7 + i / 3) % 1) : 1)
    })
    if (preview) return
    const attr = this.points.geometry.getAttribute('position') as T.BufferAttribute
    const points = attr.array
    for (let i = 0; i < points.length; i += 3) {
      const x = this.seeds[i],
        y = this.seeds[i + 1],
        z = this.seeds[i + 2]
      if (kind === 'crush') {
        const s = 1 - ((t * 1.2 + i * 0.121) % 1)
        attr.setXYZ(i / 3, x * s, y * s, z * s)
      } else {
        const max = Math.sqrt(Math.max(0.001, 1 - x * x - z * z))
        const speed = kind === 'zero' ? 0.05 : 0.56
        attr.setXYZ(i / 3, x, ((y + max + t * speed) % (2 * max)) - max, z)
      }
    }
    attr.needsUpdate = true
    this.points.rotation.y = kind === 'zero' ? t * 0.07 : 0
  }
}
export class GravityFieldEffects {
  private preview = new Volume()
  private pool = Array.from(
    { length: cfg.local.limit + cfg.crush.limit + cfg.zero.limit },
    () => new Volume(),
  )
  private lights: T.Sprite[]
  private dir = new T.Vector3()
  private right = new T.Vector3()
  private frustum = new T.Frustum()
  private sphere = new T.Sphere()
  private matrix = new T.Matrix4()
  private audioTime = 0
  private voice = 0
  constructor(private g: Game) {
    const scene = g.renderer.scene
    scene.add(this.preview, ...this.pool)
    this.lights = Array.from({ length: 12 }, () => glow(scene, 0xff2757, 0, 0, 0, 3.7, 0.26))
    this.lights.forEach((s) => (s.visible = false))
  }
  start(f: GravityField) {
    const volume = this.pool.find((v) => !v.field)!
    volume.field = f
    volume.set(f.center, f.radius, f.direction, f.kind)
    const { sound, view } = this.g
    if (f.kind === 'zero') sound.tone(195, 41, 0.11, 0.62)
    if (f.kind === 'local') sound.tone(120, 520, 0.07, 0.4, 'triangle', f.direction.x)
    if (f.kind === 'crush') {
      sound.tone(170, 27, 0.13 + f.power * 0.09, 0.64)
      sound.tone(650, 58, 0.05, 0.33, 'triangle')
      if (!this.g.combat?.fx.reduced) view.hit(0.4 + f.power * 0.8)
    }
  }
  end(f: GravityField) {
    const volume = this.pool.find((v) => v.field === f)
    if (volume) {
      volume.visible = false
      volume.field = undefined
    }
    if (f.kind === 'crush') this.lights.forEach((s) => (s.visible = false))
  }
  cancel() {
    this.preview.visible = false
  }
  update(m: GravityFieldManager, dt: number) {
    const { sound, view } = this.g
    const reduced = this.g.combat?.fx.reduced ?? m.hud.reduced
    const factor = reduced ? 0.29 : 1
    const cam = view.camera
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    )
    let count = 0
    for (const v of this.pool) {
      const f = v.field
      if (!f) continue
      v.visible = this.frustum.intersectsSphere(this.sphere.set(f.center, f.radius))
      if (!v.visible) continue
      v.animate(
        f.kind,
        f.spec.lifetime - f.remaining,
        Math.min(1, Math.max(0, f.remaining) * 4) * factor,
        false,
      )
      if (f.kind === 'crush' && !reduced) {
        for (const b of f.targets) {
          if (count >= this.lights.length) break
          const s = this.lights[count++]
          s.visible = true
          s.position.copy(b.position)
        }
      }
    }
    for (let i = count; i < this.lights.length; i++) this.lights[i].visible = false
    const kind = m.preview
    if (kind) {
      this.dir.setScalar(0)
      if (kind === 'local') this.dir.fromArray(directions[m.selected].vector)
      if (kind === 'crush' && m.targeting.surface) this.dir.copy(m.targeting.normal).negate()
      const valid = m.available(kind) && m.targeting.valid
      this.preview.set(
        m.targeting.point,
        radiusFor(kind, m.power) * (kind === 'local' ? this.g.upgrades.radius : 1),
        this.dir,
        kind,
        valid,
      )
      this.preview.animate(kind, m.chargeTime, 0.6 * factor, true)
    }
    this.audioTime -= dt
    if (this.audioTime <= 0 && dt > 0) {
      this.audioTime = 0.21
      if (kind === 'crush') sound.tone(220 + m.power * 500, 300 + m.power * 520, 0.032, 0.26)
      if (!m.fields.length) return
      const f = m.fields[this.voice++ % m.fields.length]
      const hz = f.kind === 'zero' ? 86 : f.kind === 'local' ? 148 : 54
      this.right.set(1, 0, 0).applyQuaternion(cam.quaternion)
      const pan = this.dir
        .copy(f.center)
        .sub(cam.position)
        .normalize()
        .addScaledVector(f.direction, 0.5)
        .dot(this.right)
      sound.tone(hz, hz + 8, 0.026, 0.43, 'sine', pan)
    }
  }
}
