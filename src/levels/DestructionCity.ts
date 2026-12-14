import type { StageLoader } from '../campaign/StageLoader'
import { arenas } from '../mastery/CombatBalanceConfig'
import * as T from 'three'
import { zones as warZones } from '../enemies/EnemyConfig'
import * as C from 'cannon-es'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import type { PhysicsObject } from '../objects/PhysicsObject'
import { TrainingDummy, type UnitType } from '../combat/TrainingDummy'
import { TrainingOrbs } from './TrainingOrbs'
import { DestructibleObject as Node } from '../destruction/DestructibleObject'
import { labels, materials, type Material, type Role } from '../destruction/DestructionConfig'
import { box, dark, steel, light, mesh, batch, texture, glow } from '../utils/mesh'
import { tiles } from './Materials'
import { sphere } from './Cargo'

export const cityZones = ['MATERIAL', 'STRUCTURE', 'DEBRIS', 'COLLAPSE TOWER', 'ESCAPE', 'TOTAL DESTRUCTION']
const letters = 'ABCDEF'
type V = [number, number, number]
export class DestructionCity extends TrainingOrbs {
  readonly zone =
    new URLSearchParams(location.search).get('map') === 'visual'
      ? new URLSearchParams(location.search).get('zone') === 'E'
        ? 3
        : 0
      : Math.max(
          0,
          letters.indexOf((new URLSearchParams(location.search).get('zone') || 'A')[0].toUpperCase()),
        )
  readonly bounds = { x: 34, y: 58, z: 34 }
  readonly units = new Map<PhysicsObject, TrainingDummy>()
  readonly nodes: Node[] = []
  readonly gates: T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>[] = []
  private group = new T.Group()
  private metal = sphere()
  private amber = light(0xff9f47)
  private neon = light(0x55f5ff)
  constructor(
    readonly scene: T.Scene,
    readonly physics: PhysicsWorld,
    readonly war = false,
    readonly mastery = false,
    readonly stage?: StageLoader,
  ) {
    super()
    this.physics.world.broadphase.useBoundingBoxes = true
    if (stage) {
      this.zone = 1
      this.bounds.y = 31
      ;(physics.world.solver as C.GSSolver).iterations = 9
      stage.build(this)
      scene.add(batch(this.group))
      return
    }
    this.room()
    if (war) {
      this.bounds.y = 30
      ;(physics.world.solver as C.GSSolver).iterations = 9
      this.warzone()
      scene.add(batch(this.group))
      return
    }
    if (this.zone === 0) this.lab()
    if (this.zone === 1) this.structure()
    if (this.zone === 2) this.debris()
    if (this.zone === 3) this.tower()
    if (this.zone === 4) this.escape()
    if (this.zone === 5) this.challenge()
    scene.add(batch(this.group))
  }
  select(i: number) {
    if (this.war) {
      const url = new URL(location.href)
      url.searchParams.set('zone', letters[i])
      location.assign(url)
      return
    }
    location.assign('?map=city&zone=' + letters[i])
  }
  update(_dt: number) {}
  node(
    name: string,
    m: Material,
    role: Role,
    center: V,
    size: V,
    pieces: number,
    id = '',
    parents: Node[] = [],
    scale = 1,
  ) {
    const n = new Node(
      this.nodes.length + 1,
      name,
      m,
      role,
      new T.Vector3(...center),
      new T.Vector3(...size),
      pieces,
      id,
      parents,
      scale,
    )
    n.attach(this.physics)
    this.nodes.push(n)
    return n
  }
  fixed(pos: V, size: V, mat: T.Material) {
    this.physics.fixed(new T.Vector3(...pos), new T.Vector3(...size))
    box(this.group, mat, ...pos, ...size)
  }
  label(text: string, x: number, y: number, z: number, w: number, color = '#dcfcff') {
    const map = texture(768, 128, (c) => {
      c.fillStyle = '#081629'
      c.fillRect(0, 0, 768, 128)
      c.fillStyle = color
      c.fillRect(0, 0, 14, 128)
      c.textAlign = 'center'
      c.font = '900 78px Arial'
      c.fillText(text, 384, 92, 719)
    })
    mesh(this.scene, new T.PlaneGeometry(w, w / 6), new T.MeshBasicMaterial({ map }), x, y, z)
  }
  private room() {
    const g = this.group
    this.scene.fog = new T.FogExp2(0x0b1732, 0.018)
    this.scene.background = new T.Color(0x081025)
    this.fixed([0, -0.5, 0], [60, 1, 60], tiles(60, 60, true))
    this.fixed([0, this.war ? 27.5 : 54.5, 0], [60, 1, 60], tiles(60, 60))
    const skyline = texture(1024, 1024, (c) => {
      c.fillStyle = '#0c1932'
      c.fillRect(0, 0, 1024, 1024)
      for (let i = 0; i < 18; i++) {
        const x = i * 58,
          h = 250 + ((i * 351) % 764)
        c.fillStyle = i % 2 ? '#1d2b45' : '#0c1729'
        c.fillRect(x, 1024 - h, 56, h)
        c.fillStyle = i % 3 ? '#35d5ff' : '#f48934'
        c.fillRect(x, 1024 - h, 54, 3)
        for (let j = 12; j < h; j += 14)
          for (let k = 5; k < 49; k += 12) {
            c.fillStyle = (i * 313 + j * 17 + k * 13) % 11 < 3 ? '#46aadd' : '#18263d'
            c.fillRect(x + k, 1024 - h + j, 8, 4)
          }
      }
    })
    const panorama = new T.MeshBasicMaterial({ map: skyline })
    for (const s of [-1, 1]) {
      this.fixed([30.5 * s, 27, 0], [1, 54, 60], panorama)
      this.fixed([0, 27, 30.5 * s], [60, 54, 1], panorama)
      for (let i = -28; i <= 28; i += 8) {
        box(g, steel, i, 27, 29.84 * s, 0.52, 54, 0.27)
        box(g, this.amber, i, 27, 29.65 * s, 0.045, 52, 0.06)
        box(g, dark, 29.83 * s, 27, i, 0.3, 54, 0.68)
        box(g, this.neon, 29.62 * s, 27, i, 0.07, 51, 0.085)
      }
      for (const h of [1, 9, 22, 39]) {
        box(g, dark, 0, h, s * 29.7, 60, 0.53, 0.5)
        box(g, this.neon, 0, h + 0.17, s * 29.42, 60, 0.045, 0.07)
      }
      for (const x of [3.6, 13, 23]) {
        box(g, dark, x * s, 0.006, 0, 0.27, 0.012, 59)
        box(g, this.amber, x * s, 0.017, 0, 0.06, 0.012, 59)
        for (let z = -28; z < 29; z += 2) box(g, this.neon, x * s, 0.022, z, 0.23, 0.01, 0.04)
      }
      for (const z of [-19, 1, 19]) {
        this.fixed([24 * s, 5, z], [4, 0.8, 6], dark)
        box(g, this.neon, 24 * s, 5.24, z, 4.05, 0.09, 6.05)
        const lamp = new T.PointLight(s === 1 ? 0xff8933 : 0x58eaff, 230, 22)
        lamp.position.set(10 * s, 6, z)
        this.scene.add(lamp)
        glow(this.scene, s === 1 ? 0xff8933 : 0x58eaff, 23 * s, 5.7, z, 7, 0.45)
      }
    }
    this.label(
      this.mastery
        ? '08 / ' + arenas[this.zone]
        : this.war
          ? '07 / ' + warZones[this.zone]
          : '06  /  ' + cityZones[this.zone],
      0,
      13,
      -29.23,
      21,
    )
  }
  private warzone() {
    if (this.mastery) {
      this.scene.background = new T.Color(0x100c27)
      for (const sign of [-1, 1]) {
        for (const y of [3, 7, 11, 15, 19, 23]) {
          box(this.group, this.amber, sign * 29.36, y, 0, 0.12, 0.07, 56)
          box(this.group, this.neon, sign * 16, y, -29.24, 12, 0.06, 0.09)
        }
        if (!this.zone) {
          for (let i = 0; i < 3; i++) {
            const mass = [12, 55, 140][i]
            this.ball(sign * (2.6 + i * 3), 4, mass)
            this.label(mass + ' KG', sign * (2.6 + i * 3), 1.8, 3.4, 2.3)
          }
          this.node('계측 표적', 'reinforced', 'machine', [sign * 6, 2, -2], [3, 4, 0.7], 10)
        }
        if (this.zone === 2 || this.zone === 4) {
          const support = this.node(
            '실험 기둥',
            'concrete',
            'column',
            [sign * 7, 2.5, -2],
            [1, 5, 1],
            8,
            'bay' + sign,
          )
          this.node('낙하 실험판', 'steel', 'platform', [sign * 7, 5.3, -2], [7, 0.6, 6], 10, 'bay' + sign, [
            support,
          ])
        }
      }
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) this.ball(s * (3.4 + i * 1.55), 9 - (i % 2) * 2)
      for (let i = 0; i < 3; i++) {
        const x = s * (9 + i * 5),
          y = 4 + i * 6
        if (this.zone === 1 || this.zone === 2) {
          this.fixed([x, y, -9 + i * 6], [5, 0.55, 4], steel)
          box(this.group, this.neon, x, y, -9 + i * 6, 5.04, 0.08, 4.04)
        }
      }
      this.node('외곽 패널', 'lightMetal', 'wall', [s * 13, 2, 4], [4, 4, 0.5], 9)
      if (this.zone === 3 || this.zone === 5) {
        for (const z of [-12, 3]) {
          const x = s * (z < 0 ? 8 : 18),
            id = 'sector' + x
          let supports: Node[] = []
          for (let i = 0; i < (this.zone === 3 ? 3 : 1); i++) {
            const y = i * 5
            const cols = [-1, 1].map((t) =>
              this.node('골조', 'concrete', 'column', [x + 3 * t, y + 2.25, z], [1, 4.5, 1], 7, id, supports),
            )
            const slab = this.node(
              '전투 통로',
              'steel',
              'platform',
              [x, y + 4.75, z],
              [8, 0.5, 7],
              12,
              id,
              cols,
            )
            this.node('관측창', 'glass', 'wall', [x, y + 2.25, z + 3], [7, 4.5, 0.4], 6, id, cols)
            supports = [slab]
          }
          this.node('전력 코어', 'alloy', 'generator', [x, 1, z - 2], [1.7, 2, 1.7], 8, id)
        }
      }
    }
    if (this.zone === 2 || this.zone === 3)
      this.node('포탑 받침', 'lightMetal', 'platform', [0, 1.5, 0], [4, 3, 3], 8)
    for (let i = 0; i < 3; i++) {
      const r = mesh(this.group, new T.TorusGeometry(3.8 + i * 0.12, 0.025, 6, 64), this.amber, 0, 0.03, 1)
      r.rotation.x = Math.PI / 2
    }
  }
  private ball(x: number, z: number, mass = 32) {
    const m = this.metal.clone()
    m.scale.setScalar(1.28)
    m.position.set(x, 0.68, z)
    this.scene.add(m)
    this.physics.dynamic(m, new C.Sphere(0.64), mass)
  }
  private robot(x: number, z: number, type: UnitType = 'A', height = 0) {
    const unit = new TrainingDummy(type),
      [, mass, , h] = unit.specs
    unit.model.position.set(x, height + h / 2 + 0.015, z)
    this.scene.add(unit.model)
    this.units.set(
      this.physics.dynamic(unit.model, new C.Box(new C.Vec3(h * 0.28, h / 2, h * 0.16)), mass),
      unit,
    )
  }
  private lab() {
    const order: Material[] = [
      'reinforced',
      'concrete',
      'wood',
      'lightMetal',
      'glass',
      'plastic',
      'steel',
      'alloy',
    ]
    order.forEach((m, i) => {
      const x = (i - 3) * 3.6
      this.node(labels[m] + ' 시험벽', m, 'wall', [x, 1.8, 3], [3.32, 3.6, 0.55], m === 'glass' ? 5 : 8)
      this.label(labels[m] + '  /  ' + materials[m].hp, x, 4.2, 2.94, 3.28, '#ffce73')
    })
    this.ball(-2.2, 8)
    this.ball(2.2, 8)
    this.node('숨겨진 발전 코어', 'alloy', 'generator', [0, 1, -7], [2, 2, 2], 12)
    this.label('SECRET  /  06', 0, 2.6, -7, 4)
    const props = [
      '화물 상자',
      '전자 장비',
      '가로등',
      '조명 장치',
      '배관',
      '기계 부품',
      '금속 장벽',
      '산업용 기계',
    ]
    props.forEach((name, i) =>
      this.node(
        name,
        order[(i + 2) % 8],
        i === 7 ? 'machine' : 'prop',
        [(i - 3.5) * 3, i === 2 ? 2 : 0.8, -13],
        [i === 2 ? 0.5 : 1.5, i === 2 ? 4 : 1.6, 1.5],
        i === 7 ? 12 : 4,
      ),
    )
  }
  private structure() {
    const a = this.node('서측 기둥', 'concrete', 'column', [-3, 2.5, 2], [1, 5, 1], 8, 'hall')
    const b = this.node('동측 기둥', 'concrete', 'column', [3, 2.5, 2], [1, 5, 1], 8, 'hall')
    const beam = this.node('지지 보', 'steel', 'beam', [0, 5.35, 2], [8, 0.7, 0.94], 8, 'hall', [a, b])
    const deck = this.node('상층 통로', 'lightMetal', 'platform', [0, 6, 2], [8, 0.6, 4], 14, 'hall', [beam])
    this.node('상층 외벽', 'glass', 'wall', [0, 7.8, 0.3], [8, 3, 0.42], 6, 'hall', [deck])
    this.node('연결 교량', 'steel', 'bridge', [7, 6, 2], [6, 0.6, 2.8], 12, 'hall', [deck])
    this.node('난간', 'lightMetal', 'connector', [7, 6.7, 3.2], [6, 0.8, 0.23], 5, 'hall', [deck])
    this.node('하부 제어실', 'glass', 'wall', [0, 1, 2], [3.8, 2, 0.55], 5, 'annex')
    this.node('천장 패널', 'lightMetal', 'ceiling', [-9, 7, 3], [5, 0.7, 6], 10)
    this.node('바닥 패널', 'concrete', 'floor', [-9, 3, 3], [5, 0.65, 6], 10)
    for (let i = 0; i < 5; i++)
      this.node('계단 ' + (i + 1), 'steel', 'platform', [-9, 0.3 + i * 0.6, 10 - i * 0.88], [3, 0.6, 0.85], 4)
    // Suspend the beam from above, leaving a clear fall path to the glass relay.
    const pin = this.node('도미노 연결부', 'lightMetal', 'connector', [0, 7.8, -7], [1, 1.2, 1], 5, 'domino')
    this.node('낙하 철골', 'steel', 'beam', [2, 6.6, -7], [6, 1.2, 1.4], 10, 'domino', [pin])
    const pin2 = this.node('보조 연결부', 'glass', 'connector', [4, 1.25, -7], [1.4, 2.5, 1.4], 5, 'relay')
    this.node('보조 교량', 'steel', 'bridge', [7.5, 2, -7], [5.6, 0.6, 2], 12, 'relay', [pin2])
    this.robot(0, 2, 'D', 12)
    this.ball(1.6, 8)
  }
  private debris() {
    this.node('금속 격벽', 'lightMetal', 'wall', [0.8, 1.7, 5], [5.8, 3.4, 0.52], 10)
    for (const s of [-1, 1]) {
      this.node('유리문', 'glass', 'wall', [s * 5, 1.5, 5], [2, 3, 0.48], 5)
      this.node('경금속 상자', 'lightMetal', 'prop', [s * 3.4, 0.72, 8], [1.44, 1.44, 1.44], 4)
      this.node('제어 장치', 'plastic', 'machine', [s * 8, 1.2, 0], [2.5, 2.4, 2.5], 12)
      this.robot(s * 2, -1, s === 1 ? 'C' : 'A')
      this.robot(s * 5, -4, 'B')
    }
    this.ball(0.82, 8.7, 42)
    this.stations(this.scene, this.physics)
  }
  private tower() {
    for (const s of [-1, 1]) {
      const x = s * 5,
        id = 'tower' + s
      let parents: Node[] = []
      for (let i = 0; i < 7; i++) {
        const y = i * 6
        const pillars = [-1, 1].map((k) =>
          this.node(
            '철골 ' + (i + 1) + '층',
            i ? 'steel' : 'concrete',
            'column',
            [x + k * 3, y + 2.6, 0],
            [1, 5.2, 1],
            8,
            id,
            parents,
          ),
        )
        const slab = this.node(
          '통제실 ' + (i + 1) + '층',
          'concrete',
          'floor',
          [x, y + 5.6, 0],
          [8, 0.8, 8],
          16,
          id,
          pillars,
        )
        this.node(
          '외벽 ' + (i + 1) + '층',
          i % 2 ? 'glass' : 'lightMetal',
          'wall',
          [x, y + 2.6, -3.7],
          [7.8, 5.2, 0.5],
          i % 2 ? 6 : 10,
          id,
          pillars,
        )
        if (i % 2 === 0)
          this.node('공중 회랑', 'steel', 'bridge', [x + s * 7, y + 5.6, 0], [6, 0.7, 3], 14, id, [slab])
        parents = [slab]
      }
      this.node('지붕', 'reinforced', 'ceiling', [x, 42.5, 0], [8, 1, 8], 18, id, parents)
    }
    this.node('중력 고정 장치', 'alloy', 'generator', [0, 1, 4], [1.7, 2, 1.7], 10)
    this.label('TOWER    /    43 M', 0, 45, 0, 16)
  }
  private escape() {
    this.node('탈출문', 'glass', 'wall', [0, 1.75, 8], [6, 3.5, 0.4], 4)
    this.fixed([0, 1.9, -3], [8, 3.8, 1], dark)
    box(this.group, this.amber, 0, 3.68, -3, 8.02, 0.09, 1.02)
    this.fixed([0, 10, -15], [8, 10, 1], steel)
    this.label('SHIFT   /   2', 0, 2.9, -2.45, 6)
    this.label('RETURN   /   1', 0, 6.3, -14.42, 6)
    for (let i = 0; i < 3; i++) {
      const z = [5, -7, -20][i],
        y = [1.8, 7, 2][i]
      const gate = new T.Mesh(new T.TorusGeometry(2, 0.078, 7, 56), light(i === 0 ? 0x68ffe5 : 0x8f98ff))
      gate.position.set(0, y, z)
      this.gates.push(gate)
      this.scene.add(gate)
      this.node('보호 체크포인트', 'alloy', 'anchor', [4.8, 1, z], [0.56, 2, 0.56], 0)
      for (const s of [-1, 1]) {
        const id = 'escape' + i + s
        const n = this.node(
          '비상 연결부',
          'lightMetal',
          'connector',
          [s * 6, 3, z],
          [0.6, 6, 0.65],
          5,
          id,
          [],
          10,
        )
        this.node('붕괴 회랑', 'concrete', 'platform', [s * 5.6, 6.4, z], [6, 0.8, 6], 12, id, [n])
        this.node('천장 덕트', 'steel', 'ceiling', [s * 4, 12, z], [5, 1, 2], 9, id, [n])
      }
    }
  }
  private challenge() {
    for (const [i, [x, z]] of [
      [-11, 4],
      [0, 1],
      [11, 4],
      [-6, -10],
      [6, -10],
    ].entries()) {
      const id = 'block-' + i
      const base = this.node('기초', 'reinforced', 'foundation', [x, 0.2, z], [8, 0.4, 7], 0, id)
      const columns = [-1, 1].map((s) =>
        this.node('주 지지대', 'concrete', 'column', [x + s * 2.8, 2.7, z], [0.92, 4.6, 1], 7, id, [base]),
      )
      const slab = this.node('통제층', 'steel', 'floor', [x, 5.35, z], [8, 0.7, 7], 14, id, columns)
      this.node('관제창', 'glass', 'wall', [x, 2.7, z + 3], [7.8, 4.6, 0.36], 6, id, [base])
      this.node('기계실', 'lightMetal', 'machine', [x, 7, z], [4, 2.6, 4], 14, id, [slab])
      this.node('옥상', 'concrete', 'ceiling', [x, 8.65, z], [6, 0.7, 6], 16, id, [slab])
      this.node('발전기', 'alloy', 'generator', [x, 1.4, z - 2.3], [2, 2, 1.8], 12, id, [base])
      this.robot(x, z, i % 2 ? 'C' : 'A', 0.4)
    }
    for (let i = 0; i < 6; i++) {
      this.node('외부 장비', i % 2 ? 'wood' : 'plastic', 'prop', [-10 + i * 4, 0.7, 8], [1.4, 1.4, 1.4], 5)
      this.ball(-10 + i * 4, 10)
    }
  }
}
