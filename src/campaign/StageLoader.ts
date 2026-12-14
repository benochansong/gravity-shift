import type { Trial } from '../progression/Modes'
import { LateSector } from './LateSector'
import * as T from 'three'
import { earth, architecture } from './Architecture'
import * as C from 'cannon-es'
import type { DestructionCity } from '../levels/DestructionCity'
import { tiles } from '../levels/Materials'
import { batch, box, light, metal, steel, dark, mesh, glow } from '../utils/mesh'
import type { CampaignProgress } from './CampaignSaveSystem'
import type { Point, Goal } from './StageConfig'
import { stages } from './StageRegistry'
import type { PhysicsObject } from '../objects/PhysicsObject'
import { GravityField } from '../fields/GravityField'
import type { DestructibleObject } from '../destruction/DestructibleObject'

const palettes = [
  [0x031923, 0x36ffdf, 0xff3a4b],
  [0x180f36, 0xc771ff, 0x30ccff],
  [0x190f16, 0xff8538, 0xc581ff],
  [0x88c8fa, 0xffb333, 0x5741ef],
  [0x02051b, 0x599aff, 0xc684ff],
]
export class StageLoader {
  late?: LateSector
  readonly cp
  readonly stage
  readonly zone
  readonly ambient: GravityField[] = []
  readonly cores = new Map<Goal, PhysicsObject>()
  readonly points: Partial<Record<Goal | 'exit', Point>> = {
    train: [0, 1, 16],
    wall: [-29, 6, 14],
    roof: [0, 26, -13],
    rise: [0, 24, 6],
    drop: [0, 1, -9],
    cross: [0, 2, -4],
    tower: [-15, 17, -7],
    drift: [0, 9, -16],
    zero: [0, 5, -12],
    switch: [10, 1, -17],
    data: [0, 2, -14],
    uplink: [-22, 4, -12],
    glass: [0, 2, -6],
    carry: [7, 1, -8],
    field: [-4, 1, 7],
    press: [10, 1, 0],
    exit: [0, 1.5, -24],
  }
  glass?: DestructibleObject
  rig = new T.Group()
  marker = new T.Group()
  capsule = new T.Group()
  logs: T.Group[] = []
  machine = new T.Group()
  shuttle?: { body: C.Body; box: T.Box3; model: T.Mesh; size: T.Vector3 }
  update(time: number) {
    const m = this.shuttle
    if (!m) return
    const p = m.model.position
    p.y = 6 + 4 * Math.sin(time * 0.65)
    m.body.position.set(p.x, p.y, p.z)
    m.body.velocity.y = 2.6 * Math.cos(time * 0.65)
    m.body.aabbNeedsUpdate = true
  }
  supports: DestructibleObject[] = []
  constructor(
    public data: CampaignProgress,
    public trial?: Trial | null,
    public cycle = 0,
  ) {
    this.cp = data.cp
    this.stage = stages[this.cp.stage - 1]
    this.zone = { ...this.stage.zones[this.cp.zone] }
    if (trial)
      Object.assign(this.zone, {
        goals: ['fight'],
        foes: this.zone.elite ? undefined : 'S',
        learn: undefined,
        hazard: undefined,
        timer: undefined,
        vacuum: false,
        storm: false,
      })
    if (this.cp.stage === 1 && this.cp.zone === 0) this.points.exit = [0, 25.5, -24]
    if (this.zone.goals.includes('tower')) this.points.switch = [-15, 17, -13]
    if (this.zone.vacuum) this.points.exit = [0, 6, -24]
  }
  elite(kind: string) {
    if (
      this.cycle ||
      (this.trial?.kind === 'master' && this.trial.index === 9) ||
      (this.trial?.kind === 'endless' && this.trial.round >= 21)
    )
      return !['Soldier', 'Drone'].includes(kind)
    if (this.stage.id >= 6) return !!this.zone.elite && ['Guardian', 'Nullifier', 'Controller'].includes(kind)
    return this.zone.elite === 'IRON WARDEN'
      ? kind === 'Guardian'
      : this.zone.elite === 'SKY DEVOURER' && ['Drone', 'Assassin'].includes(kind)
  }
  build(c: DestructionCity) {
    const { scene } = c,
      { id } = this.stage,
      z = this.zone,
      r = this.rig
    const [bg, a, b] = palettes[id - 1] ?? [0x080922, 0x77fff3, 0xffb335],
      neon = light(a),
      accent = light(b),
      deck = id === 4 ? metal(0xe3f4ff) : steel
    if (id > 5) this.late = new LateSector(this, c)
    else {
      const air = id === 4 || id === 5,
        walk = id === 4 && !z.elite && !z.foes && !z.goals.includes('field')
      scene.background = new T.Color(bg)
      scene.fog = new T.FogExp2(bg, air ? 0.008 : 0.014)
      const tile = tiles(60, 60, true)
      if (walk) {
        for (const [x, y, z] of [
          [0, 0, 19],
          [3, 2, 7],
          [-3, 0, -6],
          [0, 0, -20],
          [-13, 2, 12],
          [12, 2, -6],
        ]) {
          c.fixed([x, y - 0.5, z], [12, 1, 11], deck)
          box(r, neon, x, y - 0.3, z, 12.1, 0.09, 11.1)
        }
        c.fixed([-26, 0, 13], [8, 1, 10], deck)
      } else c.fixed([0, -0.5, 0], [60, 1, 60], tile)
      const pane = new T.MeshPhysicalMaterial({
        color: a,
        transparent: true,
        opacity: air ? 0.07 : 0.16,
        roughness: 0.2,
        depthWrite: false,
      })
      c.fixed([0, 27.5, 0], [60, 1, 60], air ? pane : tiles(60, 60))
      for (const s of [-1, 1]) {
        c.fixed([30.5 * s, 13.5, 0], [1, 27, 60], pane)
        c.fixed([0, 13.5, s * 30.5], [60, 27, 1], pane)
        for (let k = -28; k <= 28; k += 7) {
          box(r, neon, k, 26.96, 0, 0.07, 0.05, 59)
          box(r, deck, 29.88 * s, 13.5, k, 0.23, 27, 0.27)
          box(r, neon, 29.72 * s, 13.5, k, 0.055, 27, 0.09)
          if (!walk) box(r, neon, s * 4, 0.013, k, 0.14, 0.02, 4)
        }
        const spot = new T.PointLight(s > 0 ? a : b, id === 4 ? 500 : 370, 34)
        spot.position.set(s * 9, 6, 1)
        scene.add(spot)
        for (let k = 0; k < 4; k++) {
          const x = s * (14 + (k % 2) * 6),
            zz = 15 - 10 * k
          if (id === 1) {
            const tube = mesh(r, new T.CylinderGeometry(2.4, 2.4, 12, 16, 1, true), pane, s * 34, 6, zz)
            for (const y of [1, 11])
              mesh(r, new T.CylinderGeometry(2.6, 2.6, 0.3, 16), neon, tube.position.x, y, zz)
            box(r, steel, s * 12, 26.4, zz, 1, 1, 7)
            box(r, accent, s * 12, 25.8, zz, 0.3, 0.2, 3)
          } else if (id === 2) {
            const h = 25 + (((k + this.cp.zone) * 19) % 44)
            for (const [u, v] of [
              [s * 39, zz],
              [x, -42 - k * 2],
            ]) {
              box(r, dark, u, h / 2 - 6, v, 9, h, 9)
              for (let y = 1; y < h - 6; y += 2)
                box(r, y % 5 === 0 ? accent : neon, u, y, v, 9.03, 0.09, 9.03)
            }
            if (k < 3) {
              const car = c.node('운송차', 'lightMetal', 'prop', [s * 9, 0.8, zz], [4, 1.6, 2], 6)
              c.node('운전석', 'glass', 'wall', [s * 9, 2, zz], [2.4, 0.8, 1.8], 4, 'cab' + x + k, [car])
            }
          } else if (id === 3) {
            mesh(r, new T.CylinderGeometry(1.5, 1.5, 59, 12), deck, s * (24 + k), 22 + k, 0).rotation.x =
              Math.PI / 2
            box(r, neon, s * (24 + k), 20.4 + k, 0, 0.5, 0.1, 59)
            mesh(r, new T.TorusGeometry(8 + k, 0.34, 8, 48), k % 2 ? neon : deck, 0, 12, -31 - k)
          } else if (id === 4) {
            for (const [u, v] of [
              [s * 43, zz],
              [x, -53 - k * 2],
            ]) {
              const y = 7 * Math.sin(k * 3 + s + this.cp.zone)
              mesh(r, new T.ConeGeometry(9, 18, 6), deck, u, y - 9, v).rotation.z = Math.PI
              mesh(r, new T.CylinderGeometry(9, 9, 0.7, 16), neon, u, y, v)
              mesh(r, new T.CylinderGeometry(0.4, 4, 28, 6), deck, u, y + 14, v)
              for (let i = 0; i < 4; i++)
                mesh(r, new T.SphereGeometry(9, 10, 6), light(0xeafaff), u + i * 6, -19 - k * 4, v).scale.y =
                  0.34
            }
          } else {
            const ring = mesh(r, new T.TorusGeometry(21, 0.35, 8, 12), k % 2 ? deck : accent, 0, 13, zz)
            ring.scale.y = 0.7
            for (let j = 0; j < 36; j++)
              mesh(
                r,
                new T.OctahedronGeometry(0.08 + (j % 4) * 0.04),
                j % 3 ? neon : accent,
                Math.sin(j * 52 + k) * 98,
                Math.cos(j * 8 + s * k) * 79,
                -66 - k * 12,
              )
          }
        }
        for (let i = 0; i < 4; i++) {
          const pos: Point = [s * (4 + i * 2), z.vacuum ? 3 + i : 0.74, 14 - (i % 2) * 2]
          if ((i + id) % 3 === 0) this.ball(c, pos, 32, a)
          else {
            const cargo = new T.Group()
            const w = id === 3 ? 1.9 : 1.2
            box(cargo, deck, 0, 0, 0, w, 1.2, 1.2, 0.12)
            for (const u of [-0.35, 0.35]) box(cargo, neon, w * u, 0, 0, 0.08, 1.23, 1.23)
            box(cargo, dark, 0, 0, 0.61, 0.46, 0.31, 0.04)
            cargo.position.set(...pos)
            scene.add(cargo)
            c.physics.dynamic(cargo, new C.Box(new C.Vec3(w / 2, 0.6, 0.6)), id === 3 ? 65 : 35)
          }
        }
        if (!walk) {
          const x = s * (z.elite ? 16 : 20),
            zz = this.cp.zone % 2 ? 0 : -10
          let parents: DestructibleObject[] = []
          for (let f = 0; f < (id === 2 ? 3 : z.elite ? 2 : 1); f++) {
            const group = 'arc' + s,
              y = f * 5
            const posts = [-1, 1].map((t) =>
              c.node(
                '지지 기둥',
                'concrete',
                'column',
                [x + 3 * t, y + 2.25, zz],
                [1, 4.5, 1],
                6,
                group,
                parents,
              ),
            )
            this.supports.push(...posts)
            const slab = c.node(
              '연결 회랑',
              'steel',
              id === 4 ? 'bridge' : 'platform',
              [x, y + 4.75, zz],
              [9, 0.5, 7],
              9,
              group,
              posts,
            )
            c.node('창문', 'glass', 'wall', [x, y + 2.2, zz + 3], [7, 4.4, 0.3], 5, group, posts)
            parents = [slab]
          }
          c.fixed([s * 23, 9, 9], [6, 0.6, 6], deck)
          box(r, neon, s * 23, 9.1, 9, 6.1, 0.1, 6.1)
        }
      }
      if (id === 5) earth(scene)
      architecture(this, c, neon)
      if (id === 1 && this.cp.zone === 0) {
        mesh(this.capsule, new T.CylinderGeometry(1.8, 1.8, 4, 16, 1, true), pane, 0, 2, 20)
        for (const y of [0.1, 3.9])
          mesh(this.capsule, new T.TorusGeometry(1.8, 0.07, 6, 32), accent, 0, y, 20).rotation.x = Math.PI / 2
        scene.add(this.capsule)
      }
      if (z.goals.includes('tower')) c.fixed([-15, 15.5, -10], [8, 1, 14], deck)
      if (z.goals.includes('glass'))
        this.glass = c.node('보안 격벽', 'glass', 'wall', [0, 2, -6], [9, 4, 0.35], 6)
      if (z.timer || z.hazard === 'fall') {
        for (const [i, h] of [8, -3, -15].entries()) {
          const n = c.node('탈락 핀', 'lightMetal', 'connector', [6, 18, h], [1, 2, 1], 4, 'fall' + i)
          this.supports.unshift(n)
          c.node('낙하 회랑', 'steel', 'bridge', [2, 16.5, h], [10, 1, 4], 10, 'fall' + i, [n])
        }
      }
      if (z.hazard === 'spin' || z.hazard === 'press') {
        this.machine.position.set(0, 4, 3)
        if (z.hazard === 'spin') {
          for (let i = 0; i < 4; i++)
            box(this.machine, i % 2 ? neon : deck, 0, 0, 0, 0.6, 13, 0.7).rotation.z = (i * Math.PI) / 4
          mesh(this.machine, new T.TorusGeometry(6.5, 0.18, 8, 48), neon)
        } else {
          box(this.machine, deck, 0, 0, 0, 7, 3, 5)
          box(this.machine, neon, 0, -1.4, 0, 7.1, 0.1, 5.1)
        }
        scene.add(this.machine)
      }
      if (z.vacuum)
        this.ambient.push(
          new GravityField(-1, 'zero', new T.Vector3(), new T.Vector3(), -1, 1, true, 80, Infinity),
        )
      if (
        z.hazard === 'pulse' ||
        (id === 4 && (this.cp.zone === 3 || z.elite)) ||
        (id === 3 && this.cp.zone === 1)
      ) {
        const size = new T.Vector3(5, 0.5, 5)
        const model = box(scene, deck, -8, 6, -2, 5, 0.5, 5)
        box(model, neon, 0, 0, 0, 5.05, 0.1, 5.05)
        const platform = c.physics.fixed(model.position, size)
        platform.body.type = C.Body.KINEMATIC
        this.shuttle = { ...platform, model, size }
      }
      if (z.hazard === 'pulse') {
        for (const s of [-1, 1]) {
          this.ambient.push(
            new GravityField(
              -3 + s,
              'local',
              new T.Vector3(21 * s, 5, 0),
              new T.Vector3(s, 0, 0),
              -1,
              1,
              true,
              7,
              Infinity,
            ),
          )
          mesh(r, new T.TorusGeometry(6, 0.14, 6, 40), accent, 21 * s, 5, 0)
        }
      }
    }
    for (const goal of z.goals) {
      if (['carry', 'press', 'field'].includes(goal)) {
        const p: Point = goal === 'carry' ? [-3, 0.7, -8] : goal === 'press' ? [10, 3, 0] : [-10, 0.7, 7]
        const o = this.ball(c, p, 18, goal === 'press' ? 0xff8939 : 0x38ff9f)
        this.cores.set(goal, o)
        if (goal !== 'carry') {
          o.body.linearFactor.set(goal === 'field' ? 1 : 0, goal === 'press' ? 1 : 0, 0)
          o.body.allowSleep = false
        }
      }
      if (['field', 'press', 'carry', 'switch', 'uplink', 'data'].includes(goal)) {
        const [x, y, h] = this.points[goal]!
        mesh(r, new T.CylinderGeometry(1.75, 1.75, 0.08, 12), accent, x, y - 0.94, h)
        mesh(r, new T.TorusGeometry(1.8, 0.08, 8, 32), neon, x, y - 0.87, h).rotation.x = Math.PI / 2
      }
    }
    if ([0, 2].includes(this.cp.zone)) {
      const log = new T.Group()
      mesh(log, new T.OctahedronGeometry(0.64), light(0xffcd66))
      mesh(log, new T.TorusGeometry(0.96, 0.05, 8, 24), light(0xffcd66))
      log.position.set(this.cp.zone ? -21 : 18, 2, 18)
      scene.add(log)
      this.logs.push(log)
    }
    const p = this.points.exit!
    for (const radius of [2.1, 2.4, 2.7]) mesh(r, new T.TorusGeometry(radius, 0.065, 6, 36), neon, ...p)
    c.label(z.name, 0, id >= 5 ? 22 : 12, z.elite === 'GRAVITY CORE' ? -39.3 : -29.3, 20)
    mesh(this.marker, new T.TorusGeometry(1.5, 0.065, 6, 4), light(0x78ffbd))
    glow(this.marker, 0x44ffac, 0, 0, 0, 2, 0.48)
    scene.add(this.marker, batch(r))
  }
  ball(c: DestructionCity, p: Point, mass: number, color: number) {
    const g = new T.Group()
    mesh(g, new T.IcosahedronGeometry(0.62, 1), metal(0x25415c))
    for (const x of [0, Math.PI / 2])
      mesh(g, new T.TorusGeometry(0.6, 0.05, 6, 24), light(color)).rotation.x = x
    g.position.set(...p)
    c.scene.add(g)
    return c.physics.dynamic(g, new C.Sphere(0.65), mass)
  }
}
