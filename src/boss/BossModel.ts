import { bossArmor } from '../presentation/Armor'
import * as T from 'three'
import * as C from 'cannon-es'
import type { Game } from '../core/Game'
import { metal, light, mesh, box, glow, batch } from '../utils/mesh'
import { DestructibleObject } from '../destruction/DestructibleObject'
import type { Spec } from './BossConfig'
import type { BossManager } from './BossManager'
const V = T.Vector3
type Point = [number, number, number]
export type Region = 'body' | 'weak' | 'armor' | 'core'
export interface Part {
  owner?: Part
  name: string
  kind: Region
  hp: number
  max: number
  node: T.Group
  body: C.Body
  sphere: T.Sphere
  debug: T.Mesh
  target: T.Mesh
}
export class BossModel {
  root = new T.Group()
  parts: Part[] = []
  core!: Part
  shell = new T.Group()
  rings: T.Mesh[] = []
  limbs: T.Group[] = []
  legs: T.Group[] = []
  hull = metal(0x20263a, 0.24)
  plate = metal(0x596783, 0.3)
  edge = metal(0xc1d5e8, 0.28)
  signal = light(0xffbc44)
  ink = light(0x06020b)
  neon
  star = light(0xe9ffff)
  flare = new T.PointLight(0xffffff, 180, 17)
  bodyMap = new Map<C.Body, Part>()
  private axis = new V()
  private target = new V()
  private temp = new V()
  private last = 0
  private rotation = new T.Quaternion()
  private pose = new T.Matrix4()
  private origin = new V()
  private wire = new T.MeshBasicMaterial({
    wireframe: true,
    color: 0xff8ddd,
    transparent: true,
    opacity: 0.25,
  })
  private shape = new T.SphereGeometry(1, 12, 8)
  private reticle = new T.TorusGeometry(1, 0.028, 4, 24)
  private cursor = new T.MeshBasicMaterial({ color: 0xffed8f, depthTest: false, transparent: true })
  private suit = new T.Group()
  private geometry = new T.IcosahedronGeometry(1, 1)
  private hoop = new T.TorusGeometry(1, 0.055, 7, 50)
  private alive = true
  private lens?: T.ShaderMaterial
  private quality = document.querySelector<HTMLSelectElement>('#quality')!
  private wake: T.Mesh[] = []
  private flight = 0
  private walk = 0
  stagger = 0
  drift = new V()
  constructor(
    public g: Game,
    public spec: Spec,
  ) {
    const id = spec.stage
    this.neon = light(spec.color)
    this.flare.color.setHex(spec.color)
    this.root.add(this.suit, this.shell, this.flare)
    g.renderer.scene.add(this.root)
    if (id === 3 || id === 6) this.walker(id === 6)
    else if (id === 4) this.sky()
    else this.orb(id === 10)
    bossArmor(this, id)
    this.root.position.set(0, this.altitude, -6)
    this.sync()
  }
  get pos() {
    return this.root.position
  }
  get altitude() {
    return ({ 3: 4, 4: 10, 6: 7.5, 9: 10, 10: 16 } as Record<number, number>)[this.spec.stage]
  }
  get up() {
    return this.axis.set(0, 1, 0).applyQuaternion(this.root.quaternion)
  }
  private part(group: T.Group, name: string, kind: Region, p: Point, r: number, durability = 0) {
    const node = new T.Group()
    group.add(node)
    node.position.set(...p)
    const body = new C.Body({
      type: C.Body.KINEMATIC,
      shape: new C.Sphere(r),
      material: new C.Material({ friction: 0, restitution: 0 }),
    })
    const debug = mesh(node, this.shape, this.wire),
      target = mesh(node, this.reticle, this.cursor)
    debug.scale.setScalar(r)
    target.scale.setScalar(r * 1.1)
    target.renderOrder = 9
    target.visible = debug.visible = false
    const hp = Math.round(durability * (this.spec.stage >= 6 ? 1.4 : 1))
    const part: Part = {
      name,
      kind,
      node,
      body,
      hp,
      max: hp,
      sphere: new T.Sphere(new V(), r),
      debug,
      target,
    }
    this.parts.push(part)
    this.g.physics.world.addBody(body)
    this.bodyMap.set(body, part)
    if (kind === 'core') this.core = part
    return part
  }
  private gem(parent: T.Group, r: number, core = false) {
    const color = core ? this.neon : this.signal
    mesh(parent, this.geometry, color).scale.setScalar(r * 0.72)
    const rim = mesh(parent, this.hoop, core ? this.star : this.ink)
    rim.scale.setScalar(r * 0.91)
    glow(parent, color.color.getHex(), 0, 0, r * 0.45, r * 3, 0.42)
  }
  private walker(titan: boolean) {
    const k = titan ? 1.875 : 1,
      rig = this.suit
    rig.scale.setScalar(k)
    const chest = this.part(rig, '흉갑', 'body', [0, 0.62, 0], 1.46 * k).node
    box(chest, this.hull, 0, 0, 0, 3.4, 2.6, 2, 0.34)
    box(chest, this.plate, 0, -1.45, 0, 2, 0.78, 1.46, 0.16)
    for (const s of [-1, 1]) {
      const side = s < 0 ? '좌' : '우'
      for (let i = 0; i < 4; i++)
        box(
          chest,
          i === 1 ? this.neon : this.plate,
          s * 1.12,
          0.76 - i * 0.42,
          1.04,
          0.94,
          0.22,
          0.2,
        ).rotation.z = s * 0.32
      const pivot = new T.Group()
      pivot.position.set(s * 2.15, 1.27, 0)
      rig.add(pivot)
      this.limbs.push(pivot)
      const arm = this.part(pivot, side + (titan ? ' 제어기' : ' 어깨'), 'armor', [0, 0, 0], k * 1.04, 145)
      box(arm.node, this.plate, 0, 0, 0, 1.94, 1.84, 2, 0.26)
      for (let j = 0; j < 3; j++) box(arm.node, this.hull, s * 0.98, 0.56 - j * 0.44, 0, 0.16, 0.23, 1.7)
      box(arm.node, this.edge, 0, 0.81, 0, 1.72, 0.28, 1.92, 0.08)
      const joint = new T.Group()
      arm.node.add(joint)
      joint.position.z = 1.04
      this.gem(joint, 0.71)
      const fist = this.part(pivot, side + ' 주먹', 'body', [s * 0.35, -2.03, 0.52], 0.95 * k).node
      box(fist, this.hull, 0, 0.72, 0, 1.18, 2.4, 1.32, 0.21)
      box(fist, this.plate, 0, -0.12, 0, 1.65, 1.55, 1.92, 0.2)
      for (let i = 0; i < 4; i++)
        box(fist, i === 0 ? this.neon : this.edge, (i - 1.5) * 0.34, -0.32, 0.99, 0.24, 0.8, 0.18, 0.05)
      const leg = new T.Group()
      leg.position.set(0.84 * s, -1, 0)
      this.legs.push(leg)
      rig.add(leg)
      const shin = this.part(leg, side + ' 고정부', 'weak', [0, -1.48, 0], 0.8 * k, 110).node
      box(shin, this.hull, 0, 0.28, 0, 1.15, 2.24, 1.36, 0.23)
      box(shin, this.plate, 0, -1, 0, 1.52, 1.02, 2.1, 0.18)
      box(shin, this.neon, 0, -1.25, 1, 1.32, 0.13, 0.18)
      mesh(shin, this.geometry, this.signal, 0, 0.25, 0.7).scale.set(0.43, 0.48, 0.26)
    }
    const head = this.part(rig, '감지기', 'body', [0, 2.54, 0], 0.88 * k).node
    box(head, this.hull, 0, 0, 0, 1.48, 1.37, 1.45, 0.24)
    box(head, this.neon, 0, 0.08, 0.73, 1.3, 0.2, 0.16)
    for (const s of [-1, 1])
      box(head, this.edge, s * 0.79, 0.44, 0, 0.17, titan ? 1.82 : 1.27, 0.46).rotation.z = -s * 0.18
    this.gem(this.part(rig, '안정화 장치', 'weak', [0, 0.68, -1.38], k * 0.92, 160).node, 0.92)
    this.gem(this.part(rig, '발전 코어', 'core', [0, 0.7, 1.17], 0.89 * k).node, 0.89, true)
    if (titan) {
      for (let i = 0; i < 3; i++) this.ring(6.9 + i * 0.55, i)
      const p = this.part(this.root, '링 제어기', 'weak', [0, 5, -4], 1.3, 190)
      this.gem(p.node, 1.25)
    }
  }
  private sky() {
    const hull = this.part(this.suit, '동체', 'body', [0, 0, 0], 2.15).node
    mesh(hull, new T.OctahedronGeometry(1), this.plate).scale.set(2.9, 2.1, 8.4)
    mesh(hull, this.geometry, this.ink, 0, 0.85, 2).scale.set(1.45, 0.82, 3.3)
    box(hull, this.neon, 0, 1.52, 1, 0.24, 0.2, 4.6)
    for (const s of [-1, 1]) {
      const side = s < 0 ? '좌' : '우',
        wing = new T.Group()
      this.limbs.push(wing)
      this.suit.add(wing)
      const wingPlate = this.part(wing, side + ' 날개', 'armor', [s * 3, 0, 0], 1.64, 145)
      const joint = wingPlate.node
      const details = new T.Group()
      joint.add(details)
      for (let i = 0; i < 5; i++) {
        const blade = box(
          details,
          i % 2 ? this.edge : this.hull,
          s * (1 + i * 0.89),
          0,
          -i * 1.02,
          2.64,
          0.68,
          6 - i * 0.55,
          0.15,
        )
        blade.rotation.y = s * 0.52
        box(details, this.neon, s * (0.66 + i * 0.89), 0.36, -i * 1.02, 1.3, 0.08, 5 - i * 0.55).rotation.y =
          s * 0.52
      }
      batch(details)
      for (let i = 0; i < 2; i++)
        this.part(joint, side + ' 외익', 'body', [s * (2.3 + i * 1.9), 0, -2 - i * 1.9], 1.22).owner =
          wingPlate
      mesh(joint, this.geometry, this.signal, 0, 0, 1.42).scale.setScalar(0.65)
      const jet = this.part(wing, side + ' 추진기', 'weak', [s * 5.4, -0.5, -1.3], 1.33, 180).node
      const trail = mesh(
        jet,
        new T.ConeGeometry(0.65, 1, 10),
        new T.MeshBasicMaterial({
          color: 0x58eeff,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
        0,
        0,
        -2,
      )
      trail.rotation.x = -Math.PI / 2
      this.wake.push(trail)
      mesh(jet, new T.CylinderGeometry(1.21, 0.89, 4, 12), this.plate).rotation.x = Math.PI / 2
      for (const d of [-1, 1]) {
        mesh(jet, this.hoop, this.neon, 0, 0, d * 2).scale.setScalar(1.22)
        mesh(jet, this.geometry, this.signal, 0, 0, d * 2).scale.set(1, 1, 0.27)
        glow(jet, 0xff8c36, 0, 0, d * 2.2, 5, 0.6)
      }
    }
    const tail = this.part(this.suit, '후방 균형기', 'weak', [0, 0.4, -7.2], 1.5, 140).node
    for (const s of [-1, 1])
      box(tail, this.plate, s * 1.2, 0.62, 0, 0.4, 3.5, 4.3, 0.12).rotation.z = -s * 0.67
    this.gem(tail, 1.45)
    this.gem(this.part(this.suit, '하부 코어', 'core', [0, -1.49, 1.7], 1.42).node, 1.46, true)
    this.part(this.suit, '기수', 'body', [0, 0, 4.2], 1.52)
  }
  private ring(r: number, i: number) {
    const ring = mesh(
      this.shell,
      new T.TorusGeometry(r, 0.13 + i * 0.018, 7, 68),
      i % 2 ? this.neon : this.edge,
    )
    this.rings.push(ring)
    for (let j = 0; j < 6; j++) {
      const t = (Math.PI * j) / 3
      box(
        ring,
        j % 3 ? this.hull : this.star,
        r * Math.cos(t),
        r * Math.sin(t),
        0,
        0.62,
        1.48,
        0.55,
      ).rotation.z = t
    }
  }
  private orb(final: boolean) {
    const r = final ? 10 : 6,
      n = final ? 6 : 4
    for (let i = 0; i < n; i++) {
      this.ring(r * (0.72 + i * 0.05), i)
      const t = (i * Math.PI * 2) / n
      const part = this.part(
        this.suit,
        final ? '링 ' + (i + 1) : ['외곽 링', '차원 장치', '중력 발생기', '특이점 보호막'][i],
        i % 2 ? 'weak' : 'armor',
        [Math.cos(t) * r * 0.71, Math.sin(t) * r * 0.71, r * 0.32],
        r * 0.18,
        final ? 220 : 185,
      )
      box(part.node, this.plate, 0, 0, 0, r * 0.45, r * 0.32, r * 0.25, 0.44).rotation.z = t
      const chip = new T.Group()
      part.node.add(chip)
      chip.position.z = r * 0.14
      this.gem(chip, r * 0.16)
    }
    const core = this.part(this.root, final ? '중앙 핵' : '특이점', 'core', [0, 0, 0], r * 0.46)
    mesh(core.node, new T.SphereGeometry(r * 0.45, 40, 22), final ? this.star : this.ink)
    const shell = new T.MeshBasicMaterial({
      color: this.spec.color,
      transparent: true,
      opacity: 0.21,
      wireframe: true,
    })
    mesh(core.node, new T.DodecahedronGeometry(r * 0.54, 1), shell)
    if (!final) {
      this.lens = new T.ShaderMaterial({
        uniforms: { clock: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `varying vec2 plane;
 void main(){plane=position.xy;gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(plane,0.,0.));}`,
        fragmentShader: `varying vec2 plane;uniform float clock;
 void main(){
 float r=length(plane);
 float angle=atan(plane.y,plane.x);
 float d=r+.16*sin(angle*3.+clock*1.3)+.05*sin(9.*angle-clock*3.);
 float glow=1.-smoothstep(.0,.72,abs(d-3.15));
 float arcs=.55+.45*sin(31.*d+angle*4.-clock*4.);
 gl_FragColor=vec4(mix(vec3(.3,.06,.92),vec3(.6,.93,1.),arcs),glow*(.4+.6*arcs));}`,
      })
      mesh(core.node, new T.PlaneGeometry(9, 9), this.lens)
    }
    if (!final)
      for (let i = 0; i < 4; i++) {
        const disk = mesh(
          this.suit,
          new T.RingGeometry(3 + i * 0.41, 3.37 + i * 0.41, 70),
          new T.MeshBasicMaterial({
            color: i % 2 ? 0xff93ec : 0x7954ff,
            side: T.DoubleSide,
            transparent: true,
            opacity: 0.74,
          }),
        )
        disk.rotation.x = 1.27
      }
    glow(core.node, this.spec.color, 0, 0, r * 0.42, r * 1.75, 0.67)
  }
  sync() {
    this.root.updateMatrixWorld(true)
    for (const p of this.bodyMap.values()) {
      const c = p.sphere.center.setFromMatrixPosition(p.node.matrixWorld)
      p.body.position.set(c.x, c.y, c.z)
      p.body.previousPosition.copy(p.body.position)
      p.body.aabbNeedsUpdate = true
    }
  }
  detach(p: Part, scatter = true) {
    if (!this.bodyMap.delete(p.body)) return
    for (const proxy of this.parts) if (proxy.owner === p) this.detach(proxy, false)
    p.hp = 0
    p.node.visible = false
    this.g.physics.world.removeBody(p.body)
    const i = this.parts.indexOf(p)
    if (this.spec.stage >= 9 && this.rings[i]) this.rings[i].visible = false
    if (scatter) {
      const point = p.sphere.center
      const piece = new DestructibleObject(
        -800 - i,
        p.name,
        'lightMetal',
        'machine',
        point.clone(),
        new V(1.7, 1.3, 1.1),
        4,
        'boss',
        [],
      )
      piece.prior = {
        id: 'plate' + i,
        amount: 400,
        point: point.clone(),
        depth: 0,
        direction: point.clone().sub(this.pos).normalize(),
      }
      this.g.destruction!.debris.fracture.fracture(piece)
      this.g.advanced!.effects.flash(point, this.spec.color, 2.5)
    }
  }
  animate(b: BossManager, dt: number) {
    const { stage: id } = this.spec,
      t = b.time,
      air = id === 4,
      walker = id === 3 || id === 6
    const player = b.player,
      up = walker ? this.g.physics.gravity.up : new V(0, 1, 0)
    const free = b.tracking && b.ai
    const high = b.final || (air && this.parts.some((p) => p.name.includes('추진기') && !p.hp))
    const direction = this.temp.copy(player).sub(this.pos)
    const dist = direction.length()
    const tgt = this.target.copy(this.pos)
    if (walker) {
      const h = this.altitude
      if (free && dist > h + 3) tgt.addScaledVector(direction.projectOnPlane(up).normalize(), 5)
      const surface = up.y === 1 ? h : up.y === -1 ? 27 - h : 30 - h
      if (up.x) tgt.x = -up.x * surface
      if (up.y) tgt.y = surface
      if (up.z) tgt.z = -up.z * surface
    } else if (air) {
      this.flight += dt * (high ? 0.8 : 0.55) * (1 - b.broken * 0.105)
      const f = this.flight
      tgt.set(Math.sin(f) * 12, (high ? 6 : 10) + Math.sin(f * 1.7) * (high ? 2 : 5), Math.cos(f) * 10 - 4)
      if (dist > 22) tgt.lerp(player, 0.58)
    } else if (id === 9)
      tgt.set(6 * Math.sin(t * 0.41), 10 + Math.sin(t * 0.7) * 2, -5 + Math.sin(t * 0.45) * 5)
    else tgt.set(0, 16 + Math.sin(t * 0.55) * 1.1, -6)
    if (b.destination) tgt.copy(b.destination)
    const mobile = free || (walker && b.ai) || b.destination
    if (mobile && !b.anchored) {
      const move = tgt
        .sub(this.pos)
        .clampLength(0, (b.destination ? 29 : air ? 9 : walker ? 5 : 4) * dt * (b.slow ? 0.44 : 1))
      if (walker && !free && !b.destination) move.projectOnVector(up)
      this.pos.add(move)
      this.walk += move.length() * 0.8
    }
    this.pos.addScaledVector(this.drift, dt)
    this.drift.multiplyScalar(0.971)
    const edge = id === 10 ? 29 : air ? 19 : walker ? 30 - this.altitude : 23
    this.pos.clamp(
      new V(-edge, walker ? this.altitude : air ? 3 : 6, -edge),
      new V(edge, walker ? 27 - this.altitude : id === 10 ? 28 : 20, edge),
    )
    const face = direction.copy(b.aim ?? player).sub(this.pos)
    if (walker) face.projectOnPlane(up)
    if (face.lengthSq() > 0.01) {
      this.rotation.setFromRotationMatrix(this.pose.lookAt(face, this.origin, up))
      this.root.quaternion.rotateTowards(this.rotation, dt * (air ? 1.65 : walker ? 2.25 : 0.62))
    }
    const wind = b.wind,
      swing = b.swing
    this.limbs.forEach((o, i) => {
      if (air) o.rotation.z = (i ? 1 : -1) * (0.12 + Math.sin(t * 3) * 0.1 + wind * 0.46 - swing * 0.64)
      else o.rotation.x = -0.22 + Math.sin(this.walk + i * Math.PI) * 0.17 + wind * 0.73 - swing * 1.37
    })
    this.legs.forEach((o, i) => (o.rotation.x = 0.23 * Math.sin(this.walk + Math.PI * i)))
    if (this.lens) {
      this.lens.uniforms.clock.value = t
      this.lens.visible = this.quality.selectedIndex !== 0 && !this.g.combat!.fx.reduced
    }
    for (const trail of this.wake) {
      trail.scale.y = (b.destination ? 7 : 3) + 0.65 * Math.sin(t * 14)
      trail.position.z = -2 - trail.scale.y * 0.5
    }
    this.rings.forEach((o, i) =>
      o.rotation.set(
        0.27 + i * 0.57 + Math.sin(t * 0.73 + i) * 0.37,
        i * 0.62 + t * (0.24 + b.index * 0.062),
        t * (0.5 + i * 0.13),
      ),
    )
    if (id >= 9) this.suit.rotation.z = t * (0.2 + b.index * 0.04)
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) {
      const detailed = this.quality.selectedIndex !== 0 && this.pos.distanceToSquared(player) < 36 * 36
      for (const p of this.parts) {
        const details = p.node.getObjectByName('machining')
        if (details) details.visible = detailed
      }
      for (const ring of this.rings) for (const fin of ring.children) fin.visible = detailed
    }
    this.stagger = Math.max(0, this.stagger - dt)
    this.suit.position.z = -this.stagger * 2.4
    this.cursor.opacity = 0.61 + 0.26 * Math.sin(t * 5)
    if (air) this.suit.rotation.z = (high ? 0.25 : 0.08) * Math.sin(t * 2.5)
    this.neon.color.setHex(this.spec.color).lerp(this.star.color, Math.max(this.stagger * 3, wind * 0.68))
    if (id === 6) this.neon.color.offsetHSL(this.g.physics.gravity.index * 0.09, 0, 0)
    this.flare.intensity = this.g.combat!.fx.reduced ? 130 : 170 + wind * 400 + this.stagger * 900
    this.flare.position.set(0, 1, id >= 9 ? 6 : 3)
    if (t - this.last > 0.58 && (walker || air) && free) {
      this.g.sound.tone(this.spec.tone, 32, 0.031, 0.23)
      this.last = t
    }
    this.sync()
  }
  dispose() {
    if (!this.alive) return
    this.alive = false
    for (const p of this.parts) this.detach(p, false)
    this.root.removeFromParent()
    const geos = new Set<T.BufferGeometry>(),
      mats = new Set<T.Material>()
    this.root.traverse((o) => {
      if (o instanceof T.Mesh) geos.add(o.geometry)
      if (o instanceof T.Mesh || o instanceof T.Sprite) mats.add(o.material)
    })
    geos.forEach((g) => g.dispose())
    mats.forEach((m) => m.dispose())
  }
}
