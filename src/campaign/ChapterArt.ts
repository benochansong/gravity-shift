import type { Game } from '../core/Game'
import * as T from 'three'
import { box, mesh, metal, dark, steel, light, glow, batch } from '../utils/mesh'
import type { StageLoader } from './StageLoader'
import type { DestructionCity } from '../levels/DestructionCity'
import { tiles } from '../levels/Materials'
const colors = [
  [0x21061b, 0xff424e, 0xb282ff],
  [0x361530, 0xff6543, 0x6abaff],
  [0x080f1d, 0xff3636, 0xffbe51],
  [0x07021c, 0xb552ff, 0x549cff],
  [0x020e22, 0x4effff, 0xd18aff],
]
export class ChapterArt {
  rings: T.Mesh[] = []
  rotor = new T.Group()
  fragment?: T.InstancedMesh
  aura = new T.Group()
  sunset = new T.Group()
  constructor(
    private s: StageLoader,
    c: DestructionCity,
  ) {
    const { scene } = c,
      id = s.stage.id,
      z = s.zone,
      index = s.cp.zone
    const [bg, a, b] = colors[id - 6],
      neon = light(a),
      secondary = light(b)
    const r = s.rig,
      large = z.elite === 'GRAVITY CORE',
      w = large ? 40 : 30,
      h = large ? 40 : 27
    scene.background = new T.Color(bg)
    scene.fog = new T.FogExp2(bg, id >= 9 ? 0.006 : 0.011)
    const pane = new T.MeshBasicMaterial({ color: a, transparent: true, opacity: 0.045, depthWrite: false })
    const platform = tiles(w * 2, w * 2, true)
    platform.color.setHex(id === 8 ? 0x686876 : 0xaba5bf)
    c.bounds.x = c.bounds.z = w + 4
    c.bounds.y = h + 4
    const open = (id === 7 && [0, 5].includes(index)) || (id === 9 && [0, 5].includes(index))
    if (open) {
      c.fixed([18, -0.5, 18], [6, 1, 6], steel)
      for (const [x, y, k] of [
        [0, 0, 20],
        [1, 0, 9],
        [-3, 0, -3],
        [1, 0, -11],
        [0, 0, -23],
        [-12, 3, 5],
        [12, 3, 3],
      ]) {
        c.fixed([x, y - 0.5, k], [12, 1, 10], steel)
        box(r, neon, x, y - 0.2, k, 12.06, 0.1, 10.06)
      }
    } else c.fixed([0, -0.5, 0], [2 * w, 1, 2 * w], id === 9 ? pane : platform)
    c.fixed([0, h + 0.5, 0], [2 * w, 1, 2 * w], pane)
    for (const sign of [-1, 1]) {
      c.fixed([(w + 0.5) * sign, h / 2, 0], [1, h, w * 2], pane)
      c.fixed([0, h / 2, (w + 0.5) * sign], [w * 2, h, 1], pane)
      for (let k = -w + 2; k < w; k += 4) {
        box(r, neon, (w - 0.05) * sign, h / 2, k, 0.06, h, 0.045)
        box(r, secondary, k, h - 0.07, 0, 0.04, 0.045, w * 2)
        if (!open) box(r, secondary, k, 0.01, 0, 0.04, 0.016, w * 2)
      }
      for (const zz of [-14, 12]) {
        const x = sign * (w - 7)
        c.fixed([x, 6, zz], [6, 0.6, 5], dark)
        box(r, neon, x, 6, zz, 6.05, 0.1, 5.05)
      }
      const lamp = new T.PointLight(sign < 0 ? a : b, 540, 32)
      lamp.position.set(11 * sign, 7, 4)
      scene.add(lamp)
      for (let i = 0; i < 5; i++) {
        const x = sign * (4 + i * 2),
          zz = i % 2 === 0 ? 15 : 13
        s.ball(c, [x, z.falling || id === 9 ? 3 + i : 0.7, zz], i === 4 ? 115 : 30, b)
      }
      const x = sign * (w - 10)
      let support: typeof s.supports = []
      const levels = id === 7 ? 3 : 1
      for (let i = 0; i < levels; i++) {
        const yy = i * 5,
          k = sign < 0 ? -3 : 1
        const posts = [-1, 1].map((off) =>
          c.node(
            '외곽 지지대',
            'concrete',
            'column',
            [x + 3 * off, yy + 2.3, k],
            [0.8, 4.6, 0.8],
            6,
            'frame' + sign,
            support,
          ),
        )
        const floor = c.node(
          '외곽 교량',
          'steel',
          'bridge',
          [x, yy + 4.8, k],
          [8, 0.4, 6],
          9,
          'frame' + sign,
          posts,
        )
        c.node('관측 격벽', 'glass', 'wall', [x, yy + 2.3, k + 2.8], [7, 4.6, 0.3], 5, 'frame' + sign, posts)
        s.supports.push(...posts)
        support = [floor]
      }
    }
    if (z.hazard === 'fall' || z.rebuild) {
      for (const [i, k] of [-17, -5, 6].entries()) {
        const x = z.elite ? (i % 2 ? -15 : 15) : 3
        const pin = c.node(
          '분리 장치',
          'lightMetal',
          'connector',
          [x + 3, 17, k],
          [0.8, 1.4, 1],
          4,
          'sky' + i,
        )
        c.node('추락 철골', 'steel', 'beam', [x, 16, k], [9, 0.55, 1.3], 9, 'sky' + i, [pin])
        c.node('낙하 패널', 'lightMetal', 'platform', [x + 1, 15.4, k], [6, 0.45, 4], 7, 'sky' + i, [pin])
        s.supports.unshift(pin)
      }
    }
    if (id === 6) {
      this.rotor.position.set(0, 14, -33)
      if (z.elite) {
        mesh(this.aura, new T.IcosahedronGeometry(3, 2), neon)
        glow(this.aura, b, 0, 0, 3, 9)
      }
      for (let i = 0; i < 22; i++) {
        const t = (i * Math.PI) / 11
        const fin = box(this.rotor, i % 3 ? steel : neon, Math.cos(t) * 11, Math.sin(t) * 11, 0, 11, 1.3, 2)
        fin.rotation.z = t + 0.24
      }
      mesh(this.rotor, new T.TorusGeometry(16, 0.64, 10, 64), secondary)
      mesh(this.rotor, new T.SphereGeometry(4, 24, 16), neon)
      glow(this.rotor, a, 0, 0, 4, 23, 0.84)
      for (const sign of [-1, 1])
        for (let i = 0; i < 6; i++) {
          mesh(r, new T.CylinderGeometry(2, 3, 52, 8), steel, sign * 35, 12, 20 - i * 9)
          mesh(
            r,
            new T.TorusGeometry(3, 0.28, 6, 24),
            neon,
            sign * 35,
            13 + (i % 3) * 4,
            20 - i * 9,
          ).rotation.x = Math.PI / 2
        }
    } else if (id === 7) {
      for (let i = 0; i < 28; i++) {
        const t = i * 2.4,
          x = Math.cos(t) * 57,
          k = Math.sin(t) * 57,
          y = 30 - ((index * 29 + i * 37) % 135)
        const tower = box(r, dark, x, y, k, 9, 160, 12)
        tower.rotation.z = ((i % 3) - 1) * 0.13
        for (let j = -7; j < 8; j++) {
          const panel = box(
            r,
            j % 3 ? secondary : neon,
            x - j * 10 * Math.sin(tower.rotation.z),
            y + j * 10,
            k,
            9.2,
            0.27,
            12.1,
          )
          panel.rotation.z = tower.rotation.z
        }
      }
    } else if (id === 8) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const zz = 19 - i * 9
          const x = side * 27
          c.fixed([x, 11, zz], [3, 22, 4], dark)
          box(r, neon, x - side * 1.6, 11, zz, 0.2, 19, 0.4)
        }
        c.fixed([side * 10, 3, -4], [6, 6, 0.7], dark)
        box(r, secondary, side * 10, 5.6, -3.6, 6, 0.1, 0.1)
      }
      for (let i = -5; i <= 5; i++)
        for (let j = 0; j < 6; j++) {
          const hex = mesh(
            r,
            new T.TorusGeometry(2.95, 0.105, 6, 6),
            i % 3 ? neon : secondary,
            i * 4.5,
            j * 5.2 + Math.abs(i % 2) * 2.6,
            -30.7,
          )
          hex.rotation.z = 0
        }
      mesh(r, new T.CylinderGeometry(5, 12, 76, 8), dark, 0, 13, -48)
    } else {
      const center = new T.Vector3(0, large ? 21 : 14, large ? -6 : -38)
      this.rotor.position.copy(center)
      const core = mesh(
        this.rotor,
        new T.IcosahedronGeometry(id === 9 ? 9 : 7, 3),
        light(id === 9 ? 0x01000a : 0xe4fcff),
      )
      mesh(core, new T.IcosahedronGeometry(7.2, 2), new T.MeshBasicMaterial({ wireframe: true, color: b }))
      for (let i = 0; i < 6; i++) {
        const circle = mesh(
          this.rotor,
          new T.TorusGeometry(9.5 + i * 1.15, i % 2 ? 0.12 : 0.28, 7, 88),
          i % 2 ? secondary : neon,
        )
        circle.rotation.x = i * 0.63
        circle.rotation.y = 0.25 * i
        this.rings.push(circle)
      }
      glow(this.rotor, a, 0, 0, 8, 29, id === 9 ? 0.28 : 0.9)
      if (large) {
        for (let i = 0; i < 12; i++) {
          const t = (i * Math.PI) / 6
          box(r, secondary, Math.cos(t) * 37, 20, Math.sin(t) * 37, 0.12, 38, 0.12)
        }
      }
      for (let i = 0; i < 24; i++) {
        const t = i * 2.4
        const shard = mesh(
          r,
          new T.OctahedronGeometry(1 + (i % 4)),
          i % 5 ? metal(0x3b235b) : neon,
          48 * Math.sin(t),
          -15 + ((i * 31) % 70),
          48 * Math.cos(t),
        )
        shard.scale.y = 2 + (i % 4)
        shard.rotation.x = t
      }
    }
    const n = id >= 9 ? 360 : 150
    const stars = (this.fragment = new T.InstancedMesh(new T.OctahedronGeometry(0.14), secondary, n))
    for (let i = 0; i < n; i++) {
      const m = new T.Matrix4().makeScale(0.4 + (i % 3) * 0.36, id === 7 ? 5 : 1, 0.9)
      m.setPosition(
        Math.sin(i * 3.7) * (32 + (i % 27)),
        ((i * 29) % 110) - 44,
        Math.cos(i * 3.7) * (32 + (i % 27)),
      )
      stars.setMatrixAt(i, m)
    }
    stars.frustumCulled = false
    scene.add(stars, this.rotor, this.aura)
    if (z.elite || z.singularity) {
      if (z.singularity && id === 9) {
        mesh(this.aura, new T.SphereGeometry(2, 24, 18), light(0x000001))
        glow(this.aura, 0xbf61ff, 0, 0, -2, 12)
      }
      mesh(this.aura, new T.TorusGeometry(5, 0.14, 6, 48), neon)
      mesh(this.aura, new T.TorusGeometry(5.4, 0.09, 6, 48), secondary).rotation.x = 0.7
      this.aura.position.set(0, 10, -6)
    }
    if (z.goals.includes('glass')) s.glass = c.node('중앙 격벽', 'glass', 'wall', [0, 2, -6], [10, 4, 0.4], 6)
    if (z.falling) {
      s.points.exit = [0, 2, -25]
      for (let i = 0; i < 8; i++) s.ball(c, [(i - 4) * 2.5, 20, 11], 42, b)
    }
    if (id === 10 && z.timer) this.buildDawn(scene)
  }
  tick(time: number) {
    this.rotor.rotation.z = time * 0.27
    this.aura.rotation.y = time * 0.7
    this.rings.forEach((ring, i) => {
      ring.rotation.y = i * 0.25 + Math.sin(time * 0.32 + i) * 0.63
    })
    if (this.fragment) {
      this.fragment.rotation.y = time * 0.018
      if (this.s.zone.falling) this.fragment.position.y = (time * 22) % 60
    }
  }
  private ruins = new T.Group()
  private buildDawn(scene: T.Scene) {
    for (let i = 0; i < 14; i++) {
      const part = box(
        this.ruins,
        steel,
        (i % 2 ? 1 : -1) * (4 + (i % 7)),
        18 + ((i * 13) % 20),
        -6 - i * 1.7,
        1 + (i % 4),
        0.55,
        1.7,
      )
      part.rotation.z = i
    }
    this.ruins.visible = false
    scene.add(this.ruins)
    const g = this.sunset
    box(g, steel, 0, 14.5, 0, 20, 1, 12)
    for (let i = 0; i < 55; i++) {
      const h = 3 + ((i * 13) % 28),
        x = ((i * 19) % 106) - 53,
        z = -18 - ((i * 11) % 44)
      box(g, metal(i % 2 ? 0x31416a : 0x644561), x, h / 2, z, 5, h, 6)
      for (let j = 2; j < h; j += 3) box(g, light(0xfdb977), x, j, z + 3.05, 4, 0.15, 0.1)
    }
    mesh(g, new T.SphereGeometry(8, 32, 22), light(0xffe8ac), 13, 27, -64)
    g.position.set(0, 120, 0)
    scene.add(batch(g))
    glow(g, 0xff9552, 13, 27, -56, 60, 0.9)
    g.visible = false
  }
  dawn(g: Game, progress: number) {
    this.sunset.visible = true
    this.ruins.visible = true
    this.ruins.position.y = 120 - 38 * Math.min(1, progress * 2) ** 2
    this.ruins.children.forEach((part, i) => (part.rotation.z = i * Math.max(0, 1 - progress * 3)))
    const scene = g.renderer.scene
    scene.background = new T.Color(0x362760).lerp(new T.Color(0xffbc87), progress)
    scene.fog = new T.FogExp2(0xffac7a, 0.011)
    g.player.model.position.set(-1.6, 136, 0)
    g.player.model.visible = true
    g.player.model.quaternion.identity()
    g.player.suit.quaternion.identity()
    const cam = g.view.camera
    cam.up.set(0, 1, 0)
    cam.position.set(1.2 - progress * 2, 136.8 + progress * 0.6, 6 + progress * 2)
    cam.lookAt(0, 135.8, -14)
  }
}
